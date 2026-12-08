import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { COLS_EGRESOS } from "@/lib/libros"
import { registrarCambio, registrarCambios, diferencias } from "@/lib/bitacora"
import { sesionTesoreria, err, leerArchivoFactura } from "@/lib/librosServer"
import { SELECT_EGRESO, filaEgreso, egresoDeCfdi, avisosEgresoCfdi, duplicadoEgreso } from "@/lib/egresosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ETQ = Object.fromEntries(COLS_EGRESOS.filter(c => c.tipo !== "calculado").map(c => [c.key, c.label]))

/** POST (multipart: archivo) → adjunta el PDF o el XML del gasto. El XML llena la fila con los datos del CFDI del proveedor. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const fd = await req.formData().catch(() => null)
  const file = fd?.get("archivo")
  if (!(file instanceof File)) return err("Selecciona el PDF o el XML del gasto.")
  const a = await leerArchivoFactura(file)
  if ("error" in a) return err(a.error)

  const actual = await prisma.egreso.findUnique({ where: { id: params.id }, select: SELECT_EGRESO })
  if (!actual) return err("El gasto ya no existe; recarga la página.", 404)
  const titulo = `Gasto «${actual.concepto.slice(0, 60)}» · ${actual.proveedor}`
  let avisos: string[] = []
  try {
    await prisma.$transaction(async tx => {
      if (a.cfdi) {
        avisos = avisosEgresoCfdi(a.cfdi)
        await tx.egreso.update({ where: { id: actual.id }, data: egresoDeCfdi(a.cfdi, actual) as any })
      }
      await tx.archivoEgreso.upsert({
        where: { egresoId_tipo: { egresoId: actual.id, tipo: a.tipo } },
        create: { egresoId: actual.id, tipo: a.tipo, nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos },
        update: { nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos, createdAt: new Date() },
      })
    })
  } catch (e) {
    const d = duplicadoEgreso(e)
    if (d) return err("El folio fiscal (UUID) de este XML ya está registrado en otro gasto.", 409)
    console.error("[egresos] archivo", e)
    return err("No se pudo guardar el archivo.", 500)
  }
  const nueva = await prisma.egreso.findUnique({ where: { id: actual.id }, select: SELECT_EGRESO })
  await registrarCambio(yo, { entidad: "egresos", entidadId: actual.id, accion: "EDITAR", campo: a.tipo, despues: a.nombre, resumen: `${titulo}: adjuntó el ${a.tipo} «${a.nombre}»` })
  if (a.cfdi && nueva) await registrarCambios(yo, diferencias({ entidad: "egresos", entidadId: actual.id, titulo: `${titulo} (datos del XML)` }, filaEgreso(actual) as any, filaEgreso(nueva) as any, ETQ))
  return NextResponse.json({ fila: nueva ? filaEgreso(nueva) : null, avisos })
}

/** DELETE ?tipo=PDF|XML → quita un archivo. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const tipo = new URL(req.url).searchParams.get("tipo")
  if (tipo !== "PDF" && tipo !== "XML") return err("Tipo no válido.")
  const a = await prisma.archivoEgreso.findUnique({ where: { egresoId_tipo: { egresoId: params.id, tipo } }, select: { id: true, nombre: true, egreso: { select: { concepto: true, proveedor: true } } } })
  if (!a) return err("Ese archivo ya no existe.", 404)
  await prisma.archivoEgreso.delete({ where: { id: a.id } })
  await registrarCambio(yo, { entidad: "egresos", entidadId: params.id, accion: "BORRAR", campo: tipo, antes: a.nombre, resumen: `Gasto «${a.egreso.concepto.slice(0, 60)}» · ${a.egreso.proveedor}: quitó el ${tipo} «${a.nombre}»` })
  const e = await prisma.egreso.findUnique({ where: { id: params.id }, select: SELECT_EGRESO })
  return NextResponse.json({ fila: e ? filaEgreso(e) : null })
}
