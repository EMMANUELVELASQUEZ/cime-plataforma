import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { responderArchivo } from "@/lib/aula"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Certificado subido por la administración: lo descarga el participante o la administración. */
export async function GET(req: Request, { params }: { params: { inscripcionId: string } }) {
  const s = await auth()
  const u = s?.user as any
  if (!u?.id) return new Response("No autorizado", { status: 401 })
  const c = await prisma.certificadoCurso.findUnique({ where: { inscripcionId: params.inscripcionId }, include: { inscripcion: { select: { usuarioId: true } } } })
  if (!c) return new Response("No encontrado", { status: 404 })
  if (u.role !== "ADMIN" && c.inscripcion.usuarioId !== u.id) return new Response("No autorizado", { status: 403 })
  return responderArchivo(c, new URL(req.url).searchParams.has("descargar"))
}
