import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

/** PATCH { fijado } — fija o desfija el aviso. */
async function _PATCH(req: Request, { params }: { params: { id: string; avisoId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const r = await prisma.avisoCurso.updateMany({ where: { id: params.avisoId, cursoId: params.id }, data: { fijado: !!b.fijado } })
  if (!r.count) return NextResponse.json({ error: "Aviso no encontrado" }, { status: 404 })
  return NextResponse.json({ ok: true })
}

async function _DELETE(_: Request, { params }: { params: { id: string; avisoId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const r = await prisma.avisoCurso.deleteMany({ where: { id: params.avisoId, cursoId: params.id } })
  if (!r.count) return NextResponse.json({ error: "Aviso no encontrado" }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export const PATCH = seguro(_PATCH, "admin/cursos/[id]/avisos/[avisoId]")
export const DELETE = seguro(_DELETE, "admin/cursos/[id]/avisos/[avisoId]")
