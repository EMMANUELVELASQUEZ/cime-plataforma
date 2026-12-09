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
  const { nombre, descripcion, categoria } = await req.json()
  try {
    const doc = await prisma.documentoAdmin.update({
      where: { id: params.id },
      data: { nombre: nombre?.trim(), descripcion: descripcion?.trim() || null, categoria: categoria || "General" }
    })
    return NextResponse.json(doc)
  } catch (e) {
    return respuestaDeError(e, "admin/documentos/[id]", "Error al actualizar")
  }
}

async function _DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.documentoAdmin.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/documentos/[id]", "Error al eliminar")
  }
}

export const PATCH = seguro(_PATCH, "admin/documentos/[id]")
export const DELETE = seguro(_DELETE, "admin/documentos/[id]")
