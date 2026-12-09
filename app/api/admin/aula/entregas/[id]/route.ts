import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { adminAula, errAula } from "@/lib/aulaAdmin"
import { actualizarAvanceAula } from "@/lib/aula"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"

/**
 * PATCH { accion: "calificar", calificacion, comentario }  → califica y devuelve el trabajo
 * PATCH { accion: "reabrir", comentario? }                  → lo regresa al participante para que lo corrija y vuelva a entregar
 */
async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  const yo = await adminAula()
  if (!yo) return errAula("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  const e = await prisma.entregaAula.findUnique({ where: { id: params.id }, include: { publicacion: { select: { cursoId: true, puntos: true, tipo: true } } } })
  if (!e) return errAula("La entrega ya no existe.", 404)
  const comentario = String(b.comentario ?? "").trim().slice(0, 2000) || null

  if (b.accion === "calificar") {
    if (!e.entregada) return errAula("El participante aún no entrega este trabajo.")
    const c = Number(String(b.calificacion ?? "").replace(",", "."))
    const max = e.publicacion.puntos ?? 100
    if (!Number.isFinite(c) || c < 0 || c > max) return errAula(`La calificación debe estar entre 0 y ${max}.`)
    const r = await prisma.entregaAula.update({
      where: { id: e.id },
      data: { calificacion: Math.round(c * 100) / 100, comentario, calificadaPor: yo.nombre, calificadaAt: new Date() },
      select: { id: true, calificacion: true, comentario: true, calificadaPor: true, calificadaAt: true },
    })
    return NextResponse.json(r)
  }

  if (b.accion === "reabrir") {
    if (e.publicacion.tipo === "EXAMEN") {
      // Permite un nuevo intento: se borran las respuestas
      await prisma.entregaAula.update({ where: { id: e.id }, data: { entregada: false, entregadaAt: null, respuestas: Prisma.DbNull, calificacion: null, calificadaPor: null, calificadaAt: null, comentario } })
    } else {
      await prisma.entregaAula.update({ where: { id: e.id }, data: { entregada: false, calificacion: null, calificadaPor: null, calificadaAt: null, comentario } })
    }
    await actualizarAvanceAula(e.publicacion.cursoId, e.usuarioId)
    return NextResponse.json({ ok: true })
  }

  return errAula("Acción no válida.")
}

export const PATCH = seguro(_PATCH, "admin/aula/entregas/[id]")
