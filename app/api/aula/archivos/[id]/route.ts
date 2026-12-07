import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { responderArchivo } from "@/lib/aula"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Descarga un archivo del aula: la administración, los inscritos (materiales) o el autor de la entrega. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const s = await auth()
  const u = s?.user as any
  if (!u?.id) return new Response("No autorizado", { status: 401 })
  const a = await prisma.archivoAula.findUnique({
    where: { id: params.id },
    include: { publicacion: { select: { cursoId: true } }, entrega: { select: { usuarioId: true } } },
  })
  if (!a) return new Response("No encontrado", { status: 404 })
  let ok = u.role === "ADMIN"
  if (!ok && a.entrega) ok = a.entrega.usuarioId === u.id
  if (!ok && a.publicacion) {
    const i = await prisma.inscripcionCurso.findUnique({ where: { usuarioId_cursoId: { usuarioId: u.id, cursoId: a.publicacion.cursoId } }, select: { estado: true } })
    ok = !!i && i.estado !== "BLOQUEADO"
  }
  if (!ok) return new Response("No autorizado", { status: 403 })
  return responderArchivo(a, new URL(req.url).searchParams.has("descargar"))
}
