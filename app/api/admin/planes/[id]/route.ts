import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const body = await req.json()
    const { nombre, descripcion, monto, iva, tipo, activo } = body
    const plan = await prisma.planPago.update({
      where: { id: params.id },
      data: {
        ...(nombre    !== undefined && { nombre }),
        ...(descripcion !== undefined && { descripcion }),
        ...(monto     !== undefined && { monto: Number(monto) }),
        ...(iva       !== undefined && { iva: Boolean(iva) }),
        ...(tipo      !== undefined && { tipo }),
        ...(activo    !== undefined && { activo: Boolean(activo) }),
      },
    })
    return NextResponse.json(plan)
  } catch (e) {
    return respuestaDeError(e, "admin/planes/[id]", "Error al actualizar plan")
  }
}

async function _DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.planPago.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/planes/[id]", "Error al eliminar plan")
  }
}

export const PATCH = seguro(_PATCH, "admin/planes/[id]")
export const DELETE = seguro(_DELETE, "admin/planes/[id]")
