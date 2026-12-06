import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

/** POST → marca como leídos todos los avisos del curso para el inscrito en sesión. */
export async function POST(_: Request, { params }: { params: { id: string } }) {
  const session = await auth()
  const userId = (session?.user as any)?.id
  if (!userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const insc = await prisma.inscripcionCurso.findUnique({ where: { usuarioId_cursoId: { usuarioId: userId, cursoId: params.id } }, select: { id: true } })
  if (!insc) return NextResponse.json({ error: "No inscrito" }, { status: 403 })
  const pendientes = await prisma.avisoCurso.findMany({
    where: { cursoId: params.id, lecturas: { none: { usuarioId: userId } } },
    select: { id: true },
  })
  if (pendientes.length)
    await prisma.avisoCursoLectura.createMany({ data: pendientes.map(a => ({ avisoId: a.id, usuarioId: userId })), skipDuplicates: true })
  return NextResponse.json({ ok: true, marcados: pendientes.length })
}
