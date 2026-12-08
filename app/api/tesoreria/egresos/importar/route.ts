import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { registrarCambios, type Cambio } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero, leerArchivoFactura, type ArchivoFacturaLeido } from "@/lib/librosServer"
import { SELECT_EGRESO, filaEgreso, validarEgreso, egresoDeCfdi, avisosEgresoCfdi } from "@/lib/egresosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MAX = 40

/**
 * POST (multipart: archivos[]) → registra gastos a partir de los XML de las facturas de proveedores.
 * Un PDF con el mismo nombre que un XML se adjunta a ese gasto. Los UUID ya registrados se omiten.
 * La categoría se toma del último gasto con ese proveedor o se deduce del concepto.
 */
export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const fd = await req.formData().catch(() => null)
  const files = (fd?.getAll("archivos") ?? []).filter((f): f is File => f instanceof File && f.size > 0)
  if (!files.length) return err("Selecciona uno o varios XML de facturas de proveedores.")
  if (files.length > MAX) return err(`Máximo ${MAX} archivos por importación.`)

  const xmls: ArchivoFacturaLeido[] = [], pdfs = new Map<string, ArchivoFacturaLeido>(), resultado: { archivo: string; estado: "creada" | "omitida" | "error"; detalle: string }[] = []
  const base = (n: string) => n.replace(/\.(xml|pdf)$/i, "").toLowerCase()
  for (const f of files) {
    const a = await leerArchivoFactura(f)
    if ("error" in a) { resultado.push({ archivo: f.name, estado: "error", detalle: a.error }); continue }
    if (a.tipo === "XML") xmls.push(a); else pdfs.set(base(a.nombre), a)
  }
  if (!xmls.length) return err(resultado[0]?.detalle ?? "No se encontró ningún XML de CFDI entre los archivos.")

  const categoriaForm = xmls.length === 1 ? String(fd?.get("categoria") ?? "") || undefined : undefined
  const cambios: Cambio[] = [], ids: string[] = []
  for (const x of xmls) {
    const c = x.cfdi!
    if (c.uuid && await prisma.egreso.findUnique({ where: { uuid: c.uuid }, select: { id: true } })) {
      resultado.push({ archivo: x.nombre, estado: "omitida", detalle: `Ya estaba registrado (UUID ${c.uuid.slice(0, 8)}…).` }); continue
    }
    const d = egresoDeCfdi(c)
    const v = await validarEgreso({ ...d, fecha: c.fechaEmision, proveedor: c.emisorNombre || c.emisorRfc || "", concepto: c.concepto, categoria: categoriaForm, estado: "PAGADO" })
    if ("error" in v) { resultado.push({ archivo: x.nombre, estado: "error", detalle: v.error }); continue }
    try {
      const pdf = pdfs.get(base(x.nombre))
      const e = await prisma.egreso.create({
        data: { ...v.data, archivos: { create: [x, ...(pdf ? [pdf] : [])].map(a => ({ tipo: a.tipo, nombre: a.nombre, mime: a.mime, bytes: a.bytes, datos: a.datos })) } },
        select: { id: true },
      })
      ids.push(e.id)
      const avisos = avisosEgresoCfdi(c)
      resultado.push({ archivo: x.nombre, estado: "creada", detalle: `${v.data.proveedor} · ${v.data.categoria} · ${dinero(v.data.total)}${pdf ? " · con PDF" : ""}${avisos.length ? " · " + avisos.join(" ") : ""}` })
      cambios.push({ entidad: "egresos", entidadId: e.id, accion: "CREAR", campo: "Total", despues: v.data.total, resumen: `Importó el gasto de ${v.data.proveedor} desde XML · ${v.data.categoria} · ${dinero(v.data.total)}` })
    } catch {
      resultado.push({ archivo: x.nombre, estado: "error", detalle: "No se pudo guardar." })
    }
  }
  await registrarCambios(yo, cambios)
  const filas = ids.length ? (await prisma.egreso.findMany({ where: { id: { in: ids } }, select: SELECT_EGRESO })).map(filaEgreso) : []
  return NextResponse.json({ resultado, creadas: filas.length, filas })
}
