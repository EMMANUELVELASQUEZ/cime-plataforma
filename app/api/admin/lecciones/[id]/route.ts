import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const { titulo, descripcion } = await req.json()
    const leccion = await prisma.leccion.update({
      where: { id: params.id },
      data: {
        ...(titulo?.trim() && { titulo: titulo.trim() }),
        ...(descripcion !== undefined && { descripcion: descripcion?.trim() || null }),
      },
    })
    return NextResponse.json(leccion)
  } catch (e) {
    return respuestaDeError(e, "admin/lecciones/[id]", "Error al actualizar lección")
  }
}

async function _DELETE(_: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.leccion.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/lecciones/[id]", "Error al eliminar lección")
  }
}

export const PATCH = seguro(_PATCH, "admin/lecciones/[id]")
export const DELETE = seguro(_DELETE, "admin/lecciones/[id]")
