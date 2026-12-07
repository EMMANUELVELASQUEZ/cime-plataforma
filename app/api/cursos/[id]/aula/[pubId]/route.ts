import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  MAX_ARCHIVOS, actualizarAvanceAula, calificarExamen, leerArchivos, limpiarEnlaces, preguntasDe,
} from "@/lib/aula"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const err = (error: string, status = 400) => NextResponse.json({ error }, { status })

/**
 * Trabajo del participante en una tarea o examen (multipart):
 *  accion = "guardar"  → guarda archivos / enlaces / texto sin entregar
 *  accion = "entregar" → guarda y marca como entregado (examen: respuestas → calificación automática)
 *  accion = "anular"   → retira la entrega para modificarla (solo tareas sin calificar)
 *  quitarArchivos = JSON con ids de archivos propios a eliminar
 */
export async function POST(req: Request, { params }: { params: { id: string; pubId: string } }) {
  const s = await auth()
  const userId = (s?.user as any)?.id as string | undefined
  if (!userId) return err("No autorizado", 401)

  const pub = await prisma.publicacionAula.findFirst({ where: { id: params.pubId, cursoId: params.id } })
  if (!pub || (pub.tipo !== "TAREA" && pub.tipo !== "EXAMEN")) return err("Actividad no encontrada.", 404)
  const insc = await prisma.inscripcionCurso.findUnique({ where: { usuarioId_cursoId: { usuarioId: userId, cursoId: params.id } } })
  if (!insc || insc.estado === "BLOQUEADO") return err("No tienes acceso a este curso.", 403)

  const fd = await req.formData().catch(() => null)
  if (!fd) return err("Solicitud inválida.")
  const accion = String(fd.get("accion") ?? "")
  const previa = await prisma.entregaAula.findUnique({
    where: { publicacionId_usuarioId: { publicacionId: pub.id, usuarioId: userId } },
    include: { archivos: { select: { id: true } } },
  })
  if (pub.tipo === "EXAMEN" && previa?.entregada) return err("Ya enviaste este examen; solo se permite un intento.")
  if (previa?.entregada && previa.calificacion !== null && accion !== "anular") return err("Este trabajo ya fue calificado.")
  const vencida = !!pub.fechaEntrega && Date.now() > pub.fechaEntrega.getTime()

  /* ── Examen ── */
  if (pub.tipo === "EXAMEN") {
    if (accion !== "entregar") return err("Acción no válida.")
    if (previa?.entregada) return err("Ya enviaste este examen.")
    if (vencida && !pub.aceptaTardias) return err("El plazo para presentar este examen terminó.")
    const ps = preguntasDe(pub.preguntas)
    let crudo: Record<string, unknown> = {}
    try { crudo = JSON.parse(String(fd.get("respuestas") ?? "{}")) } catch { return err("Respuestas no válidas.") }
    const respuestas: Record<string, number> = {}
    for (const p of ps) {
      const v = Number(crudo[p.id])
      if (Number.isInteger(v) && v >= 0 && v < p.opciones.length) respuestas[p.id] = v
    }
    const r = calificarExamen(ps, respuestas)
    const ahora = new Date()
    await prisma.entregaAula.upsert({
      where: { publicacionId_usuarioId: { publicacionId: pub.id, usuarioId: userId } },
      create: { publicacionId: pub.id, usuarioId: userId, respuestas, entregada: true, entregadaAt: ahora, calificacion: r.obtenidos },
      update: { respuestas, entregada: true, entregadaAt: ahora, calificacion: r.obtenidos, calificadaPor: null, calificadaAt: null },
    })
    await actualizarAvanceAula(params.id, userId)
    return NextResponse.json({ ok: true, resultado: r })
  }

  /* ── Tarea ── */
  if (accion === "anular") {
    if (!previa?.entregada) return err("Este trabajo no está entregado.")
    if (previa.calificacion !== null) return err("Ya fue calificado; pide a la coordinación que te lo devuelva.")
    await prisma.entregaAula.update({ where: { id: previa.id }, data: { entregada: false } })
    await actualizarAvanceAula(params.id, userId)
    return NextResponse.json({ ok: true })
  }
  if (accion !== "guardar" && accion !== "entregar") return err("Acción no válida.")
  if (previa?.entregada) return err("Ya entregaste; anula la entrega para modificarla.")
  if (accion === "entregar" && vencida && !pub.aceptaTardias) return err("El plazo de entrega terminó y esta tarea no acepta entregas tardías.")

  const texto = String(fd.get("texto") ?? "").trim().slice(0, 8000) || null
  const enlaces = limpiarEnlaces(fd.get("enlaces"))
  if ("error" in enlaces) return err(enlaces.error)
  const nuevos = await leerArchivos(fd.getAll("archivos") as File[])
  if ("error" in nuevos) return err(nuevos.error as string)
  let quitar: string[] = []
  try { quitar = JSON.parse(String(fd.get("quitarArchivos") ?? "[]")) } catch {}
  const quedan = (previa?.archivos ?? []).filter(a => !quitar.includes(a.id)).length + nuevos.archivos!.length
  if (quedan > MAX_ARCHIVOS) return err(`Puedes adjuntar hasta ${MAX_ARCHIVOS} archivos.`)
  if (accion === "entregar" && !quedan && !enlaces.length && !texto) return err("Adjunta un archivo, un enlace o escribe tu respuesta antes de entregar.")

  const ahora = new Date()
  const ent = await prisma.entregaAula.upsert({
    where: { publicacionId_usuarioId: { publicacionId: pub.id, usuarioId: userId } },
    create: { publicacionId: pub.id, usuarioId: userId, texto, enlaces: enlaces as Prisma.InputJsonValue },
    update: { texto, enlaces: enlaces as Prisma.InputJsonValue },
  })
  await prisma.$transaction([
    prisma.archivoAula.deleteMany({ where: { entregaId: ent.id, id: { in: quitar } } }),
    ...nuevos.archivos!.map(a => prisma.archivoAula.create({ data: { entregaId: ent.id, nombre: a.nombre, tipo: a.tipo, bytes: a.bytes, datos: a.datos } })),
    prisma.entregaAula.update({
      where: { id: ent.id },
      data: accion === "entregar" ? { entregada: true, entregadaAt: ahora } : {},
    }),
  ])
  if (accion === "entregar") await actualizarAvanceAula(params.id, userId)
  return NextResponse.json({ ok: true })
}
