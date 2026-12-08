import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { PREFIJO_RECORDATORIO, ESPERA_RECORDATORIO_H, textoRecordatorio } from "@/lib/recordatorio"

export const dynamic = "force-dynamic"

/**
 * Envía un recordatorio de pago al miembro por la mensajería del portal.
 * Solo Administración y Tesorería. El contenido se arma en el servidor con
 * los pagos pendientes/vencidos reales del miembro.
 */
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const rol = (session.user as any)?.role
  if (rol !== "ADMIN" && rol !== "CONTADOR_TESORERO")
    return NextResponse.json({ error: "Prohibido" }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const usuarioId = typeof body?.usuarioId === "string" ? body.usuarioId : ""
  if (!usuarioId) return NextResponse.json({ error: "Falta el miembro" }, { status: 400 })

  const miembro = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      nombre: true, rol: true,
      pagos: {
        where: { estado: { in: ["PENDIENTE", "VENCIDO"] } },
        select: { folio: true, concepto: true, monto: true, estado: true, vencimiento: true },
        orderBy: { createdAt: "asc" },
      },
    },
  })
  if (!miembro || (miembro.rol !== "COLEGIADO" && miembro.rol !== "PERITO"))
    return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 })
  if (miembro.pagos.length === 0)
    return NextResponse.json({ error: "Este miembro ya no tiene pagos pendientes" }, { status: 409 })

  const desde = new Date(Date.now() - ESPERA_RECORDATORIO_H * 3600_000)
  const reciente = await prisma.mensaje.findFirst({
    where: { usuarioId, deAdmin: true, contenido: { startsWith: PREFIJO_RECORDATORIO }, createdAt: { gte: desde } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  })
  if (reciente)
    return NextResponse.json(
      { error: `Ya se le envió un recordatorio en las últimas ${ESPERA_RECORDATORIO_H} horas`, enviadoEn: reciente.createdAt },
      { status: 409 },
    )

  const mensaje = await prisma.mensaje.create({
    data: { usuarioId, deAdmin: true, contenido: textoRecordatorio(miembro.nombre, miembro.pagos) },
    select: { createdAt: true },
  })
  return NextResponse.json({ ok: true, enviadoEn: mensaje.createdAt }, { status: 201 })
}
