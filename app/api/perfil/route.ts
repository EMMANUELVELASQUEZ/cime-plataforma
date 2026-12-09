import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { seguro } from "@/lib/apiSeguro"

async function _PATCH(req: Request) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const userId = (session.user as any)?.id

  try {
    const { telefono, password } = await req.json()

    const data: Record<string, unknown> = {}
    if (telefono !== undefined) data.telefono = telefono || null
    if (password && password.length >= 8) data.password = await bcrypt.hash(password, 12)

    await prisma.usuario.update({ where: { id: userId }, data })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Error al actualizar perfil" }, { status: 500 })
  }
}

export const PATCH = seguro(_PATCH, "perfil")
