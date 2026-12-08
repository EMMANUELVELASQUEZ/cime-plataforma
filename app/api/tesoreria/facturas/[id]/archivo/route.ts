import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { COLS_FACTURAS } from "@/lib/libros"
import { registrarCambio, registrarCambios, diferencias } from "@/lib/bitacora"
import { sesionTesoreria, err, SELECT_FACTURA, filaFactura, leerArchivoFactura, datosDeCfdi, avisosCfdi, duplicadoFactura } from "@/lib/librosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ETQ = Object.fromEntries(COLS_FACTURAS.filter(c => c.tipo !== "calculado").map(c => [c.key, c.label]))

/** POST (multipart: archivo) → adjunta el PDF o el XML. El XML llena la fila con los datos del CFDI. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const fd = await req.formData().catch(() => null)
  const file = fd?.get("archivo")
  if (!(file instanceof File)) return err("Selecciona el PDF o el XML de la factura.")
  const a = await leerArchivoFactura(file)
  if ("error" in a) return err(a.error)

  const actual = await prisma.factura.findUnique({ where: { id: params.id }, select: SELECT_FACTURA })
  if (!actual) return err("La factura ya no existe; recarga la página.", 404)
  const titulo = `Factura ${actual.serie ? actual.serie + "-" : ""}${actual.folio} · ${actual.razonSocial}`
  let avisos: string[] = []

  try {
    await prisma.$transaction(async tx => {
      if (a.cfdi) {
        const data = datosDeCfdi(a.cfdi, actual)
        avisos = avisosCfdi(a.cfdi)
        await tx.factura.update({ where: { id: actual.id }, data: data as any })
      }
      await tx.archivoFactura.upsert({
        where: { facturaId_tipo: { facturaId: actual.id, tipo: a.tipo } },
        create: { facturaId: actual.id, tipo: a.tipo, nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos },
        update: { nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos, createdAt: new Date() },
      })
    })
  } catch (e) {
    const d = duplicadoFactura(e)
    if (d) return err(d.replace("Ese folio fiscal (UUID) ya está registrado en otra factura.", "El folio fiscal (UUID) de este XML ya está registrado en otra factura."), 409)
    console.error("[facturas] archivo", e)
    return err("No se pudo guardar el archivo.", 500)
  }
  const nueva = await prisma.factura.findUnique({ where: { id: actual.id }, select: SELECT_FACTURA })
  await registrarCambio(yo, { peritoId: actual.usuarioId, entidad: "facturas", entidadId: actual.id, accion: "EDITAR", campo: a.tipo, despues: a.nombre, resumen: `${titulo}: adjuntó el ${a.tipo} «${a.nombre}»` })
  if (a.cfdi && nueva) {
    const f0 = filaFactura(actual) as any, f1 = filaFactura(nueva) as any
    await registrarCambios(yo, diferencias({ peritoId: actual.usuarioId, entidad: "facturas", entidadId: actual.id, titulo: `${titulo} (datos del XML)` }, f0, f1, ETQ))
  }
  return NextResponse.json({ fila: nueva ? filaFactura(nueva) : null, avisos })
}

/** DELETE ?tipo=PDF|XML → quita un archivo. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const tipo = new URL(req.url).searchParams.get("tipo")
  if (tipo !== "PDF" && tipo !== "XML") return err("Tipo no válido.")
  const a = await prisma.archivoFactura.findUnique({ where: { facturaId_tipo: { facturaId: params.id, tipo } }, select: { id: true, nombre: true, factura: { select: { serie: true, folio: true, razonSocial: true, usuarioId: true } } } })
  if (!a) return err("Ese archivo ya no existe.", 404)
  await prisma.archivoFactura.delete({ where: { id: a.id } })
  await registrarCambio(yo, { peritoId: a.factura.usuarioId, entidad: "facturas", entidadId: params.id, accion: "BORRAR", campo: tipo, antes: a.nombre, resumen: `Factura ${a.factura.serie ? a.factura.serie + "-" : ""}${a.factura.folio} · ${a.factura.razonSocial}: quitó el ${tipo} «${a.nombre}»` })
  const f = await prisma.factura.findUnique({ where: { id: params.id }, select: SELECT_FACTURA })
  return NextResponse.json({ fila: f ? filaFactura(f) : null })
}
