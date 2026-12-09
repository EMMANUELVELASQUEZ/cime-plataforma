import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { adminAula, errAula, leerPublicacion, recalificarExamen } from "@/lib/aulaAdmin"
import { MAX_ARCHIVOS, actualizarAvanceAula } from "@/lib/aula"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** PATCH multipart → edita la publicación (el tipo no cambia). Campo «quitarArchivos»: JSON con ids. */
async function _PATCH(req: Request, { params }: { params: { pubId: string } }) {
  if (!await adminAula()) return errAula("No autorizado", 401)
  const pub = await prisma.publicacionAula.findUnique({ where: { id: params.pubId }, include: { archivos: { select: { id: true } } } })
  if (!pub) return errAula("La publicación ya no existe.", 404)
  const fd = await req.formData().catch(() => null)
  if (!fd) return errAula("Solicitud inválida.")
  const r = await leerPublicacion(fd, pub.tipo)
  if ("error" in r) return errAula(r.error!)
  let quitar: string[] = []
  try { quitar = JSON.parse(String(fd.get("quitarArchivos") ?? "[]")) } catch {}
  const quedan = pub.archivos.filter(a => !quitar.includes(a.id)).length
  if (quedan + r.archivos.length > MAX_ARCHIVOS * 2) return errAula("Demasiados archivos en esta publicación.")
  await prisma.$transaction([
    prisma.archivoAula.deleteMany({ where: { publicacionId: pub.id, id: { in: quitar } } }),
    prisma.publicacionAula.update({
      where: { id: pub.id },
      data: {
        ...r.datos,
        archivos: { create: r.archivos.map(a => ({ nombre: a.nombre, tipo: a.tipo, bytes: a.bytes, datos: a.datos })) },
      },
    }),
  ])
  if (pub.tipo === "EXAMEN") await recalificarExamen(pub.id)
  return NextResponse.json({ ok: true })
}

async function _DELETE(_: Request, { params }: { params: { pubId: string } }) {
  if (!await adminAula()) return errAula("No autorizado", 401)
  const pub = await prisma.publicacionAula.findUnique({ where: { id: params.pubId }, select: { id: true, cursoId: true, entregas: { select: { usuarioId: true } } } })
  if (!pub) return errAula("La publicación ya no existe.", 404)
  await prisma.publicacionAula.delete({ where: { id: pub.id } })
  // El avance de los participantes cambia al haber una actividad menos
  const inscritos = await prisma.inscripcionCurso.findMany({ where: { cursoId: pub.cursoId }, select: { usuarioId: true } })
  for (const i of inscritos) await actualizarAvanceAula(pub.cursoId, i.usuarioId)
  return NextResponse.json({ ok: true })
}

export const PATCH = seguro(_PATCH, "admin/aula/publicaciones/[pubId]")
export const DELETE = seguro(_DELETE, "admin/aula/publicaciones/[pubId]")
