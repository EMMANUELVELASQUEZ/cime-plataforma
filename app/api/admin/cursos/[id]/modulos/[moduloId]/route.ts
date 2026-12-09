import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _PATCH(req: Request, { params }: { params: { id: string; moduloId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const { titulo } = await req.json()
    const modulo = await prisma.moduloCurso.update({
      where: { id: params.moduloId },
      data: { ...(titulo?.trim() && { titulo: titulo.trim() }) },
    })
    return NextResponse.json(modulo)
  } catch (e) {
    return respuestaDeError(e, "admin/cursos/[id]/modulos/[moduloId]", "Error al actualizar módulo")
  }
}

async function _DELETE(_: Request, { params }: { params: { id: string; moduloId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.moduloCurso.delete({ where: { id: params.moduloId } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/cursos/[id]/modulos/[moduloId]", "Error al eliminar módulo")
  }
}

export const PATCH = seguro(_PATCH, "admin/cursos/[id]/modulos/[moduloId]")
export const DELETE = seguro(_DELETE, "admin/cursos/[id]/modulos/[moduloId]")
