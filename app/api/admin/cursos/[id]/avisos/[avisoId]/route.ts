import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

/** PATCH { fijado } — fija o desfija el aviso. */
export async function PATCH(req: Request, { params }: { params: { id: string; avisoId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const r = await prisma.avisoCurso.updateMany({ where: { id: params.avisoId, cursoId: params.id }, data: { fijado: !!b.fijado } })
  if (!r.count) return NextResponse.json({ error: "Aviso no encontrado" }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_: Request, { params }: { params: { id: string; avisoId: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const r = await prisma.avisoCurso.deleteMany({ where: { id: params.avisoId, cursoId: params.id } })
  if (!r.count) return NextResponse.json({ error: "Aviso no encontrado" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
