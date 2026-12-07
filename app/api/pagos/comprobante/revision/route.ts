import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { parseComprobante, dinero } from "@/lib/comprobantes"

export const dynamic = "force-dynamic"

/**
 * POST /api/pagos/comprobante/revision  { pagoIds: string[], accion: "confirmar" | "rechazar", motivo? }
 * Administración o Tesorería confirma (el pago pasa a PAGADO) o rechaza el comprobante.
 * El colegiado recibe el resultado en sus Mensajes.
 */
export async function POST(req: Request) {
  const session = await auth()
  const user = session?.user as any
  if (user?.role !== "ADMIN" && user?.role !== "CONTADOR_TESORERO")
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const pagoIds: string[] = Array.isArray(body.pagoIds) ? body.pagoIds.filter((x: unknown) => typeof x === "string").slice(0, 20) : []
  const accion = body.accion
  const motivo = String(body.motivo ?? "").trim().slice(0, 400)
  if (!pagoIds.length || (accion !== "confirmar" && accion !== "rechazar"))
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  if (accion === "rechazar" && motivo.length < 5)
    return NextResponse.json({ error: "Escribe el motivo del rechazo para el colegiado." }, { status: 400 })

  const pagos = await prisma.pago.findMany({
    where: { id: { in: pagoIds } },
    select: { id: true, usuarioId: true, folio: true, concepto: true, monto: true, estado: true, comprobante: true },
  })
  if (pagos.length !== pagoIds.length) return NextResponse.json({ error: "Alguno de los pagos ya no existe." }, { status: 404 })
  const usuarios = new Set(pagos.map(p => p.usuarioId))
  if (usuarios.size !== 1) return NextResponse.json({ error: "Los pagos deben ser del mismo colegiado." }, { status: 400 })
  const sinComp = pagos.find(p => !parseComprobante(p.comprobante))
  if (sinComp) return NextResponse.json({ error: `El pago ${sinComp.folio} no tiene comprobante.` }, { status: 409 })
  const yaPagado = pagos.find(p => p.estado === "PAGADO")
  if (yaPagado) return NextResponse.json({ error: `El pago ${yaPagado.folio} ya estaba confirmado.` }, { status: 409 })
  const cancelado = pagos.find(p => p.estado !== "PENDIENTE" && p.estado !== "VENCIDO")
  if (cancelado) return NextResponse.json({ error: `El pago ${cancelado.folio} está ${cancelado.estado.toLowerCase()}.` }, { status: 409 })

  const revisor = await prisma.usuario.findUnique({ where: { id: user.id }, select: { nombre: true } })
  const fecha = new Date().toISOString()
  const estado = accion === "confirmar" ? "CONFIRMADO" : "RECHAZADO"
  const total = pagos.reduce((s, p) => s + p.monto, 0)
  const lista = pagos.map(p => `• ${p.folio} · ${p.concepto} · ${dinero(p.monto)}`)

  const contenido = accion === "confirmar"
    ? ["✅ PAGO CONFIRMADO", ...lista, pagos.length > 1 ? `Total: ${dinero(total)}` : null,
       "Tesorería validó tu comprobante. ¡Gracias por tu pago!"].filter(Boolean).join("\n")
    : ["⚠️ COMPROBANTE NO VALIDADO", ...lista, `Motivo: ${motivo}`,
       "Por favor envía de nuevo tu comprobante desde Pagos → Generar referencia → Enviar comprobante."].join("\n")

  await prisma.$transaction([
    ...pagos.map(p => {
      const c = parseComprobante(p.comprobante)!
      const actualizado = JSON.stringify({ ...c, revision: { estado, motivo: accion === "rechazar" ? motivo : null, por: revisor?.nombre ?? null, fecha } })
      return prisma.pago.update({
        where: { id: p.id },
        data: accion === "confirmar" ? { estado: "PAGADO", comprobante: actualizado } : { comprobante: actualizado },
      })
    }),
    prisma.mensaje.create({ data: { usuarioId: pagos[0].usuarioId, deAdmin: true, contenido } }),
  ])

  return NextResponse.json({ ok: true, estado })
}
