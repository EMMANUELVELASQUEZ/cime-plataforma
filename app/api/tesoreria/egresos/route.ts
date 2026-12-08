import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { interpretar } from "@/lib/hojaPeritos"
import { COLS_EGRESOS, validarFiscal, redondear } from "@/lib/libros"
import { mediodia } from "@/lib/tesoreria"
import { registrarCambio, registrarCambios, legible, type Cambio } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero } from "@/lib/librosServer"
import { SELECT_EGRESO, filaEgreso, validarEgreso, duplicadoEgreso } from "@/lib/egresosServer"

export const dynamic = "force-dynamic"

/**
 * Libro de Egresos (tipo Excel) — ADMIN y CONTADOR_TESORERO.
 *  POST   { accion: "egreso", ...datos } → nuevo gasto
 *  POST   { accion: "restaurar", fila }  → deshace un borrado (sin archivos)
 *  PATCH  { id, campo, valor }           → guarda una celda
 *  DELETE { id }                         → elimina el gasto y sus archivos
 */

const ETQ: Record<string, string> = Object.fromEntries(COLS_EGRESOS.map(c => [c.key, c.label]))
const devolver = async (id: string) => {
  const e = await prisma.egreso.findUnique({ where: { id }, select: SELECT_EGRESO })
  return e ? filaEgreso(e) : null
}

export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))

  if (b.accion === "restaurar") {
    const f = b.fila
    if (!f?.id) return err("No hay nada que restaurar.")
    const v = await validarEgreso(f)
    if ("error" in v) return err(v.error)
    try { await prisma.egreso.create({ data: { ...v.data, id: String(f.id) } }) }
    catch (e) { return err(duplicadoEgreso(e) ?? "No se pudo restaurar.", 409) }
    await registrarCambio(yo, { entidad: "egresos", entidadId: f.id, accion: "CREAR", resumen: `Restauró el gasto «${v.data.concepto}» de ${v.data.proveedor} (deshacer; los archivos PDF/XML deben volver a subirse)` })
    return NextResponse.json({ fila: await devolver(String(f.id)) }, { status: 201 })
  }

  if (b.accion !== "egreso") return err("Acción no válida.")
  const v = await validarEgreso(b)
  if ("error" in v) return err(v.error)
  try {
    const e = await prisma.egreso.create({ data: v.data, select: { id: true } })
    await registrarCambio(yo, { entidad: "egresos", entidadId: e.id, accion: "CREAR", campo: "Total", despues: v.data.total, resumen: `Registró el gasto «${v.data.concepto}» de ${dinero(v.data.total)} · ${v.data.proveedor} (${v.data.categoria})` })
    return NextResponse.json({ fila: await devolver(e.id) }, { status: 201 })
  } catch (e) {
    const d = duplicadoEgreso(e)
    if (d) return err(d, 409)
    console.error("[egresos] alta", e)
    return err("No se pudo registrar el gasto.", 500)
  }
}

export async function PATCH(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.egreso.findUnique({ where: { id: b.id }, select: SELECT_EGRESO })
  if (!actual) return err("El gasto ya no existe; recarga la página.", 404)
  const col = COLS_EGRESOS.find(c => c.key === b.campo)
  if (!col || col.tipo === "calculado") return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)
  const f = validarFiscal(col.key, v.valor)
  if (!f.ok) return err(f.error)
  let valor: unknown = f.valor
  if (col.key === "fecha") valor = mediodia(String(valor))
  if (col.key === "proveedor") valor = String(valor).replace(/\s+/g, " ").slice(0, 300)
  if (col.key === "referencia" && valor) valor = String(valor).slice(0, 80)
  const data: Record<string, unknown> = { [col.key]: valor }
  if (col.key === "subtotal" || col.key === "iva") {
    const sub = col.key === "subtotal" ? Number(valor ?? 0) : actual.subtotal
    const iva = col.key === "iva" ? Number(valor ?? 0) : actual.iva
    data[col.key] = Number(valor ?? 0)
    data.total = redondear(sub + iva)
  }
  if (col.key === "total") {
    if (!(Number(valor) > 0)) return err("El total del gasto debe ser mayor a cero.")
    data.total = Number(valor)
  }
  if (data.total !== undefined && !(Number(data.total) > 0)) return err("El total del gasto debe ser mayor a cero.")

  try { await prisma.egreso.update({ where: { id: b.id }, data }) }
  catch (e) {
    const d = duplicadoEgreso(e)
    if (d) return err(d, 409)
    console.error("[egresos] patch", e)
    return err("No se pudo guardar el cambio.", 500)
  }
  const antes = filaEgreso(actual) as Record<string, any>
  const fila = (await devolver(b.id)) as Record<string, any>
  const titulo = `Gasto «${actual.concepto.slice(0, 60)}» · ${actual.proveedor}`
  const cambios: Cambio[] = []
  for (const k of Object.keys(data)) {
    if (legible(antes[k]) !== legible(fila[k])) cambios.push({
      entidad: "egresos", entidadId: b.id, accion: "EDITAR", campo: ETQ[k] ?? k, antes: antes[k], despues: fila[k],
      resumen: `${titulo}: ${ETQ[k] ?? k} ${legible(antes[k]) ?? "—"} → ${legible(fila[k]) ?? "—"}`,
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
  const actual = await prisma.egreso.findUnique({ where: { id: b.id }, select: SELECT_EGRESO })
  if (!actual) return err("El gasto ya no existe.", 404)
  if (actual.uuid) return err("Este gasto tiene factura timbrada (UUID): cámbialo a CANCELADO en lugar de eliminarlo, para conservar el respaldo fiscal.")
  await prisma.egreso.delete({ where: { id: b.id } })
  const copia = filaEgreso(actual)
  await registrarCambio(yo, { entidad: "egresos", entidadId: b.id, accion: "BORRAR", antes: { ...copia, archivos: undefined }, resumen: `Eliminó el gasto «${actual.concepto}» de ${dinero(actual.total)} · ${actual.proveedor}` })
  return NextResponse.json({ ok: true, copia })
}
