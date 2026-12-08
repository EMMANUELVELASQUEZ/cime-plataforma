import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { registrarCambios, type Cambio } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero, leerArchivoFactura, datosDeCfdi, avisosCfdi, validarNueva, SELECT_FACTURA, filaFactura, type ArchivoFacturaLeido } from "@/lib/librosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MAX = 40

/**
 * POST (multipart: archivos[]) → da de alta facturas a partir de sus XML timbrados.
 * Si viene un PDF con el mismo nombre que un XML, se adjunta a esa factura.
 * El miembro se identifica por el RFC de facturas anteriores. Los UUID ya registrados se omiten.
 */
export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const fd = await req.formData().catch(() => null)
  const files = (fd?.getAll("archivos") ?? []).filter((f): f is File => f instanceof File && f.size > 0)
  if (!files.length) return err("Selecciona uno o varios XML de facturas.")
  if (files.length > MAX) return err(`Máximo ${MAX} archivos por importación.`)

  const xmls: ArchivoFacturaLeido[] = [], pdfs = new Map<string, ArchivoFacturaLeido>(), resultado: { archivo: string; estado: "creada" | "omitida" | "error"; detalle: string }[] = []
  const base = (n: string) => n.replace(/\.(xml|pdf)$/i, "").toLowerCase()
  for (const f of files) {
    const a = await leerArchivoFactura(f)
    if ("error" in a) { resultado.push({ archivo: f.name, estado: "error", detalle: a.error }); continue }
    if (a.tipo === "XML") xmls.push(a); else pdfs.set(base(a.nombre), a)
  }
  if (!xmls.length) return err(resultado[0]?.detalle ?? "No se encontró ningún XML de CFDI entre los archivos.")

  // Desde «Nueva factura» se sube un solo XML y se puede indicar el pago y el miembro
  const pagoForm = xmls.length === 1 ? String(fd?.get("pagoId") ?? "") || null : null
  const usuarioForm = xmls.length === 1 ? String(fd?.get("usuarioId") ?? "") || null : null
  const cambios: Cambio[] = []
  const ids: string[] = []
  for (const x of xmls) {
    const c = x.cfdi!
    if (c.uuid && await prisma.factura.findUnique({ where: { uuid: c.uuid }, select: { id: true } })) {
      resultado.push({ archivo: x.nombre, estado: "omitida", detalle: `Ya estaba registrada (UUID ${c.uuid.slice(0, 8)}…).` }); continue
    }
    const previa = await prisma.factura.findFirst({ where: { rfc: c.rfc, usuarioId: { not: null } }, orderBy: { createdAt: "desc" }, select: { usuarioId: true } })
    const d = datosDeCfdi(c)
    const v = await validarNueva({ ...d, fechaEmision: c.fechaEmision, usuarioId: usuarioForm ?? previa?.usuarioId ?? null, pagoId: pagoForm, concepto: c.concepto })
    if ("error" in v) { resultado.push({ archivo: x.nombre, estado: "error", detalle: v.error }); continue }
    try {
      const pdf = pdfs.get(base(x.nombre))
      const f = await prisma.factura.create({
        data: {
          ...v.data,
          archivos: { create: [x, ...(pdf ? [pdf] : [])].map(a => ({ tipo: a.tipo, nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos })) },
        },
        select: { id: true, serie: true, folio: true },
      })
      ids.push(f.id)
      const avisos = avisosCfdi(c)
      resultado.push({ archivo: x.nombre, estado: "creada", detalle: `${f.serie ? f.serie + "-" : ""}${f.folio} · ${v.data.razonSocial} · ${dinero(v.data.total)}${pdf ? " · con PDF" : ""}${avisos.length ? " · " + avisos.join(" ") : ""}` })
      cambios.push({ peritoId: v.data.usuarioId, entidad: "facturas", entidadId: f.id, accion: "CREAR", campo: "Total", despues: v.data.total, resumen: `Importó la factura ${f.serie ? f.serie + "-" : ""}${f.folio} desde XML · ${v.data.razonSocial} · ${dinero(v.data.total)}` })
    } catch (e: any) {
      resultado.push({ archivo: x.nombre, estado: "error", detalle: e?.code === "P2002" ? "La serie y folio ya existen en otra factura." : "No se pudo guardar." })
    }
  }
  await registrarCambios(yo, cambios)
  const filas = ids.length ? (await prisma.factura.findMany({ where: { id: { in: ids } }, select: SELECT_FACTURA })).map(filaFactura) : []
  return NextResponse.json({ resultado, creadas: filas.length, filas })
}
