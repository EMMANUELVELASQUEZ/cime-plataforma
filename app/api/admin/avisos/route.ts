import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const { titulo, contenido, categoria, tipo, fijado, imagen, audiencia, expiresAt } = await req.json()
  if (!titulo || !contenido) return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 })
  try {
    const aviso = await prisma.aviso.create({
      data: {
        titulo,
        contenido,
        categoria: categoria ?? "Evento",
        tipo: tipo ?? "conferencia",
        fijado: !!fijado,
        imagen: imagen ?? null,
        audiencia: audiencia ?? "todos",
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    })
    return NextResponse.json(aviso, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/avisos", "Error al crear aviso")
  }
}

export const POST = seguro(_POST, "admin/avisos")
