import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { interpretar } from "@/lib/hojaPeritos"
import { COLS_TARIFAS, ETQ_TIPO_PLAN } from "@/lib/libros"
import { registrarCambio, legible } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero } from "@/lib/librosServer"
import { SELECT_TARIFA, filaTarifa, validarTarifa } from "@/lib/tarifasServer"

export const dynamic = "force-dynamic"

/**
 * Tarifas (planes de pago) tipo Excel — ADMIN y CONTADOR_TESORERO.
 *  POST   { accion: "tarifa", ...datos } | { accion: "restaurar", fila }
 *  PATCH  { id, campo, valor }
 *  DELETE { id }  → solo si nadie lo ha solicitado (si no, se marca «Vigente: No»)
 */
const devolver = async (id: string) => {
  const p = await prisma.planPago.findUnique({ where: { id }, select: SELECT_TARIFA })
  return p ? filaTarifa(p) : null
}

export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  const restaurar = b.accion === "restaurar"
  if (!restaurar && b.accion !== "tarifa") return err("Acción no válida.")
  const src = restaurar ? b.fila : b
  if (restaurar && !src?.id) return err("No hay nada que restaurar.")
  const v = validarTarifa(src)
  if ("error" in v) return err(v.error)
  try {
    const p = await prisma.planPago.create({ data: { ...v.data, ...(restaurar ? { id: String(src.id) } : {}) }, select: { id: true } })
    await registrarCambio(yo, { entidad: "tarifas", entidadId: p.id, accion: "CREAR", campo: "Precio sin IVA", despues: v.data.monto, resumen: `${restaurar ? "Restauró" : "Creó"} el plan «${v.data.nombre}» (${ETQ_TIPO_PLAN[v.data.tipo]}) de ${dinero(v.data.monto)}${v.data.iva ? " + IVA" : ""}` })
    return NextResponse.json({ fila: await devolver(p.id) }, { status: 201 })
  } catch (e: any) {
    if (e?.code === "P2002") return err("Ese plan ya existe.", 409)
    console.error("[tarifas] alta", e)
    return err("No se pudo guardar el plan.", 500)
  }
}

export async function PATCH(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.planPago.findUnique({ where: { id: b.id }, select: SELECT_TARIFA })
  if (!actual) return err("El plan ya no existe; recarga la página.", 404)
  const col = COLS_TARIFAS.find(c => c.key === b.campo)
  if (!col || col.tipo === "calculado") return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)
  let valor: unknown = v.valor
  if (col.key === "monto" && !(Number(valor) > 0)) return err("El precio debe ser mayor a cero.")
  if (col.key === "nombre") { valor = String(valor).replace(/\s+/g, " ").slice(0, 160); if (String(valor).length < 3) return err("Escribe el nombre del plan.") }
  await prisma.planPago.update({ where: { id: b.id }, data: { [col.key]: valor } })
  const antes = filaTarifa(actual) as Record<string, any>, fila = (await devolver(b.id)) as Record<string, any>
  if (legible(antes[col.key]) !== legible(fila[col.key]))
    await registrarCambio(yo, { entidad: "tarifas", entidadId: b.id, accion: "EDITAR", campo: col.label, antes: antes[col.key], despues: fila[col.key], resumen: `Plan «${actual.nombre}»: ${col.label} ${legible(antes[col.key]) ?? "—"} → ${legible(fila[col.key]) ?? "—"}` })
  return NextResponse.json({ fila })
}

export async function DELETE(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.planPago.findUnique({ where: { id: b.id }, select: SELECT_TARIFA })
  if (!actual) return err("El plan ya no existe.", 404)
  if (actual._count.solicitudes > 0) return err(`Este plan tiene ${actual._count.solicitudes} solicitud${actual._count.solicitudes !== 1 ? "es" : ""} de miembros: cámbialo a «Vigente: No» para ocultarlo sin perder ese historial.`)
  await prisma.planPago.delete({ where: { id: b.id } })
  const copia = filaTarifa(actual)
  await registrarCambio(yo, { entidad: "tarifas", entidadId: b.id, accion: "BORRAR", antes: copia, resumen: `Eliminó el plan «${actual.nombre}» de ${dinero(actual.monto)}` })
  return NextResponse.json({ ok: true, copia })
}
