import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { interpretar } from "@/lib/hojaPeritos"
import { COLS_FACTURAS, validarFiscal, redondear } from "@/lib/libros"
import { mediodia } from "@/lib/tesoreria"
import { registrarCambio, registrarCambios, legible, type Cambio } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero, SELECT_FACTURA, filaFactura, duplicadoFactura, validarNueva } from "@/lib/librosServer"

export const dynamic = "force-dynamic"

/**
 * Libro de Facturas (tipo Excel) — ADMIN y CONTADOR_TESORERO.
 *  POST   { accion: "factura", ...datos }   → nueva factura (folio consecutivo si no se indica)
 *  POST   { accion: "restaurar", fila }     → deshace un borrado (sin archivos)
 *  PATCH  { id, campo, valor }              → guarda una celda (campo «pago» = ligar/desligar un pago)
 *  DELETE { id }                            → elimina la factura y sus archivos
 */

const nombre = (f: { serie: string; folio: string }) => `${f.serie ? f.serie + "-" : ""}${f.folio}`
const devolver = async (id: string) => {
  const f = await prisma.factura.findUnique({ where: { id }, select: SELECT_FACTURA })
  return f ? filaFactura(f) : null
}
export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))

  if (b.accion === "restaurar") {
    const f = b.fila
    if (!f?.id) return err("No hay nada que restaurar.")
    const v = await validarNueva({ ...f, estado: f.estado })
    if ("error" in v) return err(v.error)
    try { await prisma.factura.create({ data: { ...v.data, id: String(f.id) } }) }
    catch (e) { return err(duplicadoFactura(e) ?? "No se pudo restaurar.", 409) }
    await registrarCambio(yo, { peritoId: v.data.usuarioId, entidad: "facturas", entidadId: f.id, accion: "CREAR", resumen: `Restauró la factura ${nombre(v.data)} (deshacer; los archivos PDF/XML deben volver a subirse)` })
    return NextResponse.json({ fila: await devolver(String(f.id)) }, { status: 201 })
  }

  if (b.accion !== "factura") return err("Acción no válida.")
  const v = await validarNueva(b)
  if ("error" in v) return err(v.error)
  try {
    const f = await prisma.factura.create({ data: v.data, select: { id: true } })
    await registrarCambio(yo, { peritoId: v.data.usuarioId, entidad: "facturas", entidadId: f.id, accion: "CREAR", campo: "Total", despues: v.data.total, resumen: `Registró la factura ${nombre(v.data)} de ${dinero(v.data.total)} a ${v.data.razonSocial} (${v.data.rfc})` })
    return NextResponse.json({ fila: await devolver(f.id) }, { status: 201 })
  } catch (e) {
    const d = duplicadoFactura(e)
    if (d) return err(d, 409)
    console.error("[facturas] alta", e)
    return err("No se pudo registrar la factura.", 500)
  }
}

export async function PATCH(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.factura.findUnique({ where: { id: b.id }, select: SELECT_FACTURA })
  if (!actual) return err("La factura ya no existe; recarga la página.", 404)
  const antes = filaFactura(actual) as Record<string, any>
  const cambios: Cambio[] = []
  const titulo = `Factura ${nombre(actual)} · ${actual.razonSocial}`
  let data: Record<string, unknown>

  if (b.campo === "pago") {
    const pagoId = b.valor ? String(b.valor) : null
    if (pagoId) {
      const p = await prisma.pago.findUnique({ where: { id: pagoId }, select: { usuarioId: true } })
      if (!p) return err("Ese pago ya no existe.", 404)
      data = { pagoId, ...(actual.usuarioId ? {} : { usuarioId: p.usuarioId }) }
    } else data = { pagoId: null }
  } else {
    const col = COLS_FACTURAS.find(c => c.key === b.campo)
    if (!col || col.tipo === "calculado") return err("Columna no editable.")
    const v = interpretar(col, b.valor)
    if (!v.ok) return err(v.error)
    const f = validarFiscal(col.key, v.valor)
    if (!f.ok) return err(f.error)
    let valor: unknown = f.valor
    if (col.key === "fechaEmision") valor = mediodia(String(valor))
    if (col.key === "folio") valor = String(valor).toUpperCase().slice(0, 40)
    data = { [col.key]: valor }
    if (col.key === "subtotal" || col.key === "iva") {
      const sub = col.key === "subtotal" ? Number(valor ?? 0) : actual.subtotal
      const iva = col.key === "iva" ? Number(valor ?? 0) : actual.iva
      data[col.key] = Number(valor ?? 0)
      data.total = redondear(sub + iva)
    }
    if (col.key === "total") data.total = Number(valor ?? 0)
    // Al capturar el folio fiscal, la factura pasa a «Emitida»
    if (col.key === "uuid" && valor && actual.estado === "PENDIENTE") data.estado = "EMITIDA"
  }

  try { await prisma.factura.update({ where: { id: b.id }, data }) }
  catch (e) {
    const d = duplicadoFactura(e)
    if (d) return err(d, 409)
    console.error("[facturas] patch", e)
    return err("No se pudo guardar el cambio.", 500)
  }
  const fila = (await devolver(b.id)) as Record<string, any>
  const etiquetas: Record<string, string> = Object.fromEntries(COLS_FACTURAS.map(c => [c.key, c.label]))
  for (const k of [...Object.keys(data).map(k => (k === "pagoId" ? "pago" : k === "usuarioId" ? "miembro" : k))]) {
    if (legible(antes[k]) !== legible(fila[k])) cambios.push({
      peritoId: fila.usuarioId, entidad: "facturas", entidadId: b.id, accion: "EDITAR", campo: etiquetas[k] ?? k, antes: antes[k], despues: fila[k],
      resumen: `${titulo}: ${etiquetas[k] ?? k} ${legible(antes[k]) ?? "—"} → ${legible(fila[k]) ?? "—"}`,
    })
  }
  await registrarCambios(yo, cambios)
  return NextResponse.json({ fila })
}

export async function DELETE(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.factura.findUnique({ where: { id: b.id }, select: SELECT_FACTURA })
  if (!actual) return err("La factura ya no existe.", 404)
  if (actual.uuid && actual.estado === "EMITIDA") return err("Esta factura ya está timbrada (tiene UUID): cámbiala a CANCELADA en lugar de eliminarla, para conservar el registro fiscal.")
  await prisma.factura.delete({ where: { id: b.id } })
  const copia = filaFactura(actual)
  await registrarCambio(yo, { peritoId: actual.usuarioId, entidad: "facturas", entidadId: b.id, accion: "BORRAR", antes: { ...copia, archivos: undefined }, resumen: `Eliminó la factura ${nombre(actual)} de ${dinero(actual.total)} · ${actual.razonSocial}` })
  return NextResponse.json({ ok: true, copia })
}
