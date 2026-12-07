import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  TIPOS_PUBLICACION, esTipoPublicacion, fechaLocal, leerArchivos, limpiarEnlaces, limpiarPreguntas, puntosExamen,
  calificarExamen, preguntasDe, type TipoPublicacion,
} from "@/lib/aula"

export const errAula = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function adminAula() {
  const s = await auth()
  const u = s?.user as any
  if (u?.role !== "ADMIN") return null
  const dbu = await prisma.usuario.findUnique({ where: { id: u.id }, select: { nombre: true } })
  return { id: u.id as string, nombre: dbu?.nombre ?? "Administración" }
}

/** Lee el formulario de una publicación (alta o edición). */
export async function leerPublicacion(fd: FormData, tipoFijo?: TipoPublicacion) {
  const tipo = tipoFijo ?? fd.get("tipo")
  if (!esTipoPublicacion(tipo)) return { error: "Tipo de publicación no válido." }
  const titulo = String(fd.get("titulo") ?? "").trim().slice(0, 200)
  if (titulo.length < 3) return { error: "Escribe un título." }
  const instrucciones = String(fd.get("instrucciones") ?? "").trim().slice(0, 8000) || null
  const tema = String(fd.get("tema") ?? "").trim().slice(0, 80) || null
  const enlaces = limpiarEnlaces(fd.get("enlaces"))
  if ("error" in enlaces) return { error: enlaces.error }
  if (tipo === "GRABACION" && !enlaces.length) return { error: "Agrega el enlace de la grabación (Drive, YouTube…)." }
  const fecha = TIPOS_PUBLICACION[tipo].evaluable ? fechaLocal(fd.get("fechaEntrega")) : null
  if (fecha === "invalida") return { error: "La fecha de entrega no es válida." }
  const aceptaTardias = fd.get("aceptaTardias") !== "0"
  let preguntas: ReturnType<typeof preguntasDe> | null = null
  let puntos: number | null = null
  if (tipo === "EXAMEN") {
    const p = limpiarPreguntas(fd.get("preguntas"))
    if ("error" in p) return { error: p.error }
    preguntas = p
    puntos = Math.round(puntosExamen(p))
  } else if (tipo === "TAREA") {
    const v = String(fd.get("puntos") ?? "").trim()
    if (v) {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 1 || n > 1000) return { error: "Los puntos deben ser un entero entre 1 y 1000." }
      puntos = n
    }
  }
  const nuevos = await leerArchivos(fd.getAll("archivos") as File[])
  if ("error" in nuevos) return { error: nuevos.error as string }
  return {
    datos: {
      tipo, titulo, instrucciones, tema, enlaces: enlaces as Prisma.InputJsonValue, preguntas: preguntas ? (preguntas as unknown as Prisma.InputJsonValue) : Prisma.DbNull, puntos,
      fechaEntrega: fecha, aceptaTardias,
    },
    archivos: nuevos.archivos!,
  }
}

/** Recalifica las entregas de un examen tras cambiar sus preguntas (respeta calificaciones manuales). */
export async function recalificarExamen(pubId: string) {
  const pub = await prisma.publicacionAula.findUnique({ where: { id: pubId }, include: { entregas: true } })
  if (!pub || pub.tipo !== "EXAMEN") return
  const ps = preguntasDe(pub.preguntas)
  for (const e of pub.entregas) {
    if (!e.entregada || !e.respuestas || e.calificadaPor) continue
    const r = calificarExamen(ps, e.respuestas as Record<string, number>)
    await prisma.entregaAula.update({ where: { id: e.id }, data: { calificacion: r.obtenidos } })
  }
}
