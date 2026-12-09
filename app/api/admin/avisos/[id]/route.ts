import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _DELETE(_: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    await prisma.aviso.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/avisos/[id]", "Error al eliminar aviso")
  }
}

export const DELETE = seguro(_DELETE, "admin/avisos/[id]")
