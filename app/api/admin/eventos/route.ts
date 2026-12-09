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
  const { titulo, fecha, hora, lugar, tipo, audiencia } = await req.json()
  if (!titulo || !fecha) return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 })
  try {
    const evento = await prisma.evento.create({
      data: { titulo, fecha: new Date(fecha), hora: hora ?? "18:00", lugar: lugar ?? "", tipo, audiencia: audiencia ?? "todos" },
    })
    return NextResponse.json(evento, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/eventos", "Error al crear evento")
  }
}

export const POST = seguro(_POST, "admin/eventos")
