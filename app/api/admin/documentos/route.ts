import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const docs = await prisma.documentoAdmin.findMany({ orderBy: [{ categoria: "asc" }, { createdAt: "desc" }] })
    return NextResponse.json(docs)
  } catch (e) {
    return respuestaDeError(e, "admin/documentos", "Error")
  }
}

async function _POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const { nombre, descripcion, categoria, url, nombreArchivo, tipoMime, bytes } = await req.json()
  if (!nombre?.trim() || !url) return NextResponse.json({ error: "Faltan campos" }, { status: 400 })
  try {
    const doc = await prisma.documentoAdmin.create({
      data: { nombre: nombre.trim(), descripcion: descripcion?.trim() || null, categoria: categoria || "General", url, nombreArchivo, tipoMime, bytes: parseInt(bytes) || 0 }
    })
    return NextResponse.json(doc, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/documentos", "Error al crear")
  }
}

export const GET = seguro(_GET, "admin/documentos")
export const POST = seguro(_POST, "admin/documentos")
