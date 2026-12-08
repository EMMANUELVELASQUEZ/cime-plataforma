import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { interpretar } from "@/lib/hojaPeritos"
import { COLS_PAGOS, ESTADOS_PAGO, redondear } from "@/lib/libros"
import { mediodia, ymd } from "@/lib/tesoreria"
import { registrarCambio, legible } from "@/lib/bitacora"
import { sesionTesoreria, err, dinero, folioPago, SELECT_PAGO, filaPago, infoComprobantes } from "@/lib/librosServer"

export const dynamic = "force-dynamic"

/**
 * Libro de Pagos (tipo Excel) — ADMIN y CONTADOR_TESORERO.
 *  POST   { accion: "pago", usuarioId, concepto, monto, estado?, fecha?, vencimiento? }  → nuevo pago (folio automático)
 *  POST   { accion: "restaurar", fila }                                                → deshace un borrado
 *  PATCH  { id, campo, valor }                                                         → guarda una celda
 *  DELETE { id }                                                                       → elimina (solo sin comprobante ni factura)
 */

async function devolver(id: string) {
  const p = await prisma.pago.findUnique({ where: { id }, select: SELECT_PAGO })
  if (!p) return null
  return filaPago(p, (await infoComprobantes([id])).get(id))
}

export async function POST(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))

  if (b.accion === "restaurar") {
    const f = b.fila
    if (!f?.id || !f?.folio || !f?.usuarioId) return err("No hay nada que restaurar.")
    const u = await prisma.usuario.findUnique({ where: { id: String(f.usuarioId) }, select: { id: true, nombre: true } })
    if (!u) return err("El miembro ya no existe.", 404)
    try {
      await prisma.pago.create({
        data: {
          id: String(f.id), usuarioId: u.id, folio: String(f.folio), concepto: String(f.concepto ?? "Pago"), monto: Number(f.monto) || 0,
          estado: (ESTADOS_PAGO as readonly string[]).includes(f.estado) ? f.estado : "PENDIENTE",
          createdAt: mediodia(String(f.fecha ?? ymd(new Date()))), vencimiento: f.vencimiento ? mediodia(String(f.vencimiento)) : null,
        },
      })
    } catch (e: any) { return err(e?.code === "P2002" ? "Ese folio ya se volvió a usar; no se puede restaurar." : "No se pudo restaurar.", 409) }
    await registrarCambio(yo, { peritoId: u.id, entidad: "pagos", entidadId: f.id, accion: "CREAR", resumen: `Restauró el pago ${f.folio} (deshacer) · ${u.nombre}` })
    return NextResponse.json({ fila: await devolver(String(f.id)) }, { status: 201 })
  }

  if (b.accion !== "pago") return err("Acción no válida.")
  const u = await prisma.usuario.findFirst({ where: { id: String(b.usuarioId ?? ""), rol: { in: ["COLEGIADO", "PERITO"] } }, select: { id: true, nombre: true } })
  if (!u) return err("Selecciona un colegiado o perito.")
  const concepto = String(b.concepto ?? "").trim().slice(0, 300)
  if (concepto.length < 3) return err("Escribe el concepto del pago.")
  const monto = Number(b.monto)
  if (!Number.isFinite(monto) || monto <= 0) return err("El importe debe ser mayor a cero.")
  const fecha = interpretar(COLS_PAGOS.find(c => c.key === "fecha")!, b.fecha || ymd(new Date()))
  if (!fecha.ok) return err(fecha.error)
  const venc = b.vencimiento ? interpretar(COLS_PAGOS.find(c => c.key === "vencimiento")!, b.vencimiento) : { ok: true as const, valor: null }
  if (!venc.ok) return err(venc.error)
  const estado = (ESTADOS_PAGO as readonly string[]).includes(b.estado) ? b.estado : "PENDIENTE"

  let p = null
  for (let i = 0; i < 3 && !p; i++) {
    try {
      p = await prisma.pago.create({
        data: {
          usuarioId: u.id, folio: folioPago(String(fecha.valor)), concepto, monto: redondear(monto), estado,
          createdAt: mediodia(String(fecha.valor)), vencimiento: venc.valor ? mediodia(String(venc.valor)) : null,
        },
        select: { id: true, folio: true },
      })
    } catch (e: any) { if (e?.code !== "P2002") throw e }
  }
  if (!p) return err("No se pudo generar un folio único; intenta de nuevo.", 409)
  await registrarCambio(yo, { peritoId: u.id, entidad: "pagos", entidadId: p.id, accion: "CREAR", campo: "Importe", despues: monto, resumen: `Registró el pago ${p.folio} de ${dinero(monto)} (${estado.toLowerCase()}) · ${concepto} · ${u.nombre}` })
  return NextResponse.json({ fila: await devolver(p.id) }, { status: 201 })
}

export async function PATCH(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  const col = COLS_PAGOS.find(c => c.key === b.campo)
  if (typeof b.id !== "string" || !col) return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)
  if (col.key === "monto" && !(Number(v.valor) > 0)) return err("El importe debe ser mayor a cero.")

  const actual = await prisma.pago.findUnique({ where: { id: b.id }, select: { ...SELECT_PAGO } })
  if (!actual) return err("El pago ya no existe; recarga la página.", 404)
  const antes = filaPago(actual) as Record<string, unknown>

  const data: Record<string, unknown> =
    col.key === "fecha" ? { createdAt: mediodia(String(v.valor)) }
    : col.key === "vencimiento" ? { vencimiento: v.valor ? mediodia(String(v.valor)) : null }
    : col.key === "folio" ? { folio: String(v.valor).trim().toUpperCase().slice(0, 60) }
    : { [col.key]: v.valor }
  try {
    await prisma.pago.update({ where: { id: b.id }, data })
  } catch (e: any) {
    if (e?.code === "P2002") return err("Ese folio ya pertenece a otro pago.", 409)
    console.error("[pagos/hoja] patch", e)
    return err("No se pudo guardar el cambio.", 500)
  }
  const fila = await devolver(b.id)
  const despues = (fila as Record<string, unknown>)[col.key]
  if (legible(antes[col.key]) !== legible(despues)) {
    await registrarCambio(yo, {
      peritoId: actual.usuarioId, entidad: "pagos", entidadId: b.id, accion: "EDITAR", campo: col.label, antes: antes[col.key], despues,
      resumen: `Pago ${fila?.folio ?? actual.folio} · ${actual.usuario.nombre}: ${col.label} ${legible(antes[col.key]) ?? "—"} → ${legible(despues) ?? "—"}`,
    })
  }
  return NextResponse.json({ fila })
}

export async function DELETE(req: Request) {
  const yo = await sesionTesoreria()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")
  const actual = await prisma.pago.findUnique({ where: { id: b.id }, select: SELECT_PAGO })
  if (!actual) return err("El pago ya no existe.", 404)
  const comp = (await infoComprobantes([b.id])).get(b.id)
  if (comp) return err("Este pago tiene un comprobante del miembro: cámbialo a CANCELADO en lugar de eliminarlo, para conservar el archivo.")
  if (actual.facturas.length) return err("Este pago tiene una factura ligada: cámbialo a CANCELADO o desliga la factura primero.")
  await prisma.pago.delete({ where: { id: b.id } })
  const copia = filaPago(actual)
  await registrarCambio(yo, { peritoId: actual.usuarioId, entidad: "pagos", entidadId: b.id, accion: "BORRAR", antes: copia, resumen: `Eliminó el pago ${actual.folio} de ${dinero(actual.monto)} · ${actual.concepto} · ${actual.usuario.nombre}` })
  return NextResponse.json({ ok: true, copia })
}
