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
  const { leccionId, tipo, titulo, url, contenido, tamano } = await req.json()
  if (!leccionId || !tipo || !titulo?.trim()) return NextResponse.json({ error: "Faltan campos" }, { status: 400 })

  try {
    const count = await prisma.recursoLeccion.count({ where: { leccionId } })
    const recurso = await prisma.recursoLeccion.create({
      data: {
        leccionId,
        tipo,
        titulo: titulo.trim(),
        url: url || null,
        contenido: contenido || null,
        tamano: tamano ? Number(tamano) : null,
        orden: count + 1,
      },
    })
    return NextResponse.json(recurso, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/recursos", "Error al crear recurso")
  }
}

export const POST = seguro(_POST, "admin/recursos")
