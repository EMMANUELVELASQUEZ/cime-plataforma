import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _GET(_: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const exp = await prisma.expediente.findUnique({
      where: { id: params.id },
      include: {
        usuario: { select: { nombre: true, numeroColegiado: true, especialidad: true, estado: true, horas: true, vigencia: true } },
        entradas: { orderBy: { createdAt: "desc" } },
      },
    })
    if (!exp) return NextResponse.json({ error: "No encontrado" }, { status: 404 })
    return NextResponse.json(exp)
  } catch (e) {
    return respuestaDeError(e, "admin/expedientes/[id]", "Error al obtener expediente")
  }
}

async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const body = await req.json()
    const data: Record<string, unknown> = {}
    if (body.nombre        !== undefined) data.nombre        = body.nombre.trim()
    if (body.instrucciones !== undefined) data.instrucciones = body.instrucciones?.trim() || null
    if (body.estado        !== undefined) data.estado        = body.estado

    const exp = await prisma.expediente.update({
      where: { id: params.id },
      data,
      include: { entradas: { orderBy: { createdAt: "desc" } }, usuario: { select: { nombre: true, numeroColegiado: true, especialidad: true, estado: true } } },
    })
    return NextResponse.json(exp)
  } catch (e) {
    return respuestaDeError(e, "admin/expedientes/[id]", "Error al actualizar expediente")
  }
}

async function _DELETE(_: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.expediente.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/expedientes/[id]", "Error al eliminar expediente")
  }
}

export const GET = seguro(_GET, "admin/expedientes/[id]")
export const PATCH = seguro(_PATCH, "admin/expedientes/[id]")
export const DELETE = seguro(_DELETE, "admin/expedientes/[id]")
