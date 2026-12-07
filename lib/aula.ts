/**
 * Aula virtual (cursos tipo Classroom) y certificados de curso.
 *
 * Un curso puede ser:
 *  - AUTOGESTIONADO (estilo Cisco): módulos y lecciones a su ritmo, constancia automática.
 *  - AULA (estilo Classroom): «Trabajo de clase» con materiales, grabaciones de las sesiones
 *    de Meet, tareas con entrega de archivos y exámenes de opción múltiple calificados al instante.
 *
 * En ambos la administración puede subir el certificado (Word o PDF) de cada participante.
 * Los archivos se guardan en la base de datos (no hay almacenamiento externo en producción).
 */
import { prisma } from "@/lib/prisma"

export const TZ = "America/Mexico_City"

export type TipoCurso = "AUTOGESTIONADO" | "AULA"
export const TIPOS_CURSO: Record<TipoCurso, { label: string; corto: string; descripcion: string }> = {
  AUTOGESTIONADO: {
    label: "Autogestionado · estilo Cisco",
    corto: "Autogestionado",
    descripcion: "Módulos y lecciones que el participante avanza a su ritmo; la constancia se emite al completar todas las lecciones.",
  },
  AULA: {
    label: "Aula virtual · estilo Classroom",
    corto: "Aula virtual",
    descripcion: "Clases en vivo (Meet) con grabaciones, materiales, tareas con entrega de archivos y exámenes calificados.",
  },
}

export type TipoPublicacion = "MATERIAL" | "GRABACION" | "TAREA" | "EXAMEN"
export const TIPOS_PUBLICACION: Record<TipoPublicacion, { label: string; plural: string; color: string; ayuda: string; evaluable: boolean }> = {
  MATERIAL:  { label: "Material",            plural: "Materiales",   color: "#1549B8", evaluable: false, ayuda: "Presentaciones, lecturas, normas o enlaces de consulta." },
  GRABACION: { label: "Grabación de clase",  plural: "Grabaciones",  color: "#C2410C", evaluable: false, ayuda: "Video de la sesión de Meet (Drive o YouTube) para verla cuando quieran." },
  TAREA:     { label: "Tarea",               plural: "Tareas",       color: "#0F766E", evaluable: true,  ayuda: "El participante entrega archivos (Word, PDF, imágenes…), enlaces o texto y tú la calificas." },
  EXAMEN:    { label: "Examen",              plural: "Exámenes",     color: "#7C3AED", evaluable: true,  ayuda: "Preguntas de opción múltiple que se califican solas en cuanto se envían. Un solo intento." },
}
export const esTipoPublicacion = (t: unknown): t is TipoPublicacion => typeof t === "string" && t in TIPOS_PUBLICACION

/* ── Archivos ─────────────────────────────────────────────────────────── */

export const MAX_ARCHIVO = 10 * 1024 * 1024
export const MAX_ARCHIVOS = 6

const EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  txt: "text/plain",
  zip: "application/zip",
  dwg: "application/acad",
}
export const EXT_AULA = Object.keys(EXT)
export const EXT_CERTIFICADO = ["pdf", "doc", "docx"]
export const ACCEPT_AULA = EXT_AULA.map(e => `.${e}`).join(",")
export const ACCEPT_CERTIFICADO = EXT_CERTIFICADO.map(e => `.${e}`).join(",")

const extension = (nombre: string) => (nombre.split(".").pop() ?? "").toLowerCase()

/** Primeros bytes esperados por formato (evita archivos renombrados). */
function firmaValida(ext: string, b: Buffer) {
  const hex = b.subarray(0, 8).toString("hex")
  if (ext === "pdf") return b.subarray(0, 5).toString() === "%PDF-"
  if (["docx", "xlsx", "pptx", "zip"].includes(ext)) return hex.startsWith("504b0304") || hex.startsWith("504b0506")
  if (["doc", "xls", "ppt"].includes(ext)) return hex.startsWith("d0cf11e0a1b11ae1")
  if (ext === "png") return hex.startsWith("89504e47")
  if (ext === "jpg" || ext === "jpeg") return hex.startsWith("ffd8ff")
  if (ext === "webp") return b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP"
  return true // txt, dwg
}

export type ArchivoLeido = { nombre: string; tipo: string; bytes: number; datos: Buffer }

/** Lee y valida un archivo subido; devuelve un mensaje legible si no se acepta. */
export async function leerArchivo(f: File, permitidas = EXT_AULA): Promise<ArchivoLeido | { error: string }> {
  const nombre = (f.name || "archivo").replace(/[\\/\r\n"]/g, "_").slice(0, 160)
  const ext = extension(nombre)
  if (!permitidas.includes(ext)) return { error: `«${nombre}»: formato no permitido. Se aceptan ${permitidas.map(e => e.toUpperCase()).join(", ")}.` }
  if (f.size <= 0) return { error: `«${nombre}» está vacío.` }
  if (f.size > MAX_ARCHIVO) return { error: `«${nombre}» pesa ${pesoLegible(f.size)}; el máximo es ${pesoLegible(MAX_ARCHIVO)}.` }
  const datos = Buffer.from(await f.arrayBuffer())
  if (!firmaValida(ext, datos)) return { error: `«${nombre}» no parece un archivo ${ext.toUpperCase()} válido.` }
  return { nombre, tipo: EXT[ext], bytes: datos.length, datos }
}

export async function leerArchivos(fs: File[], permitidas = EXT_AULA) {
  const reales = fs.filter(f => f && typeof f === "object" && f.size > 0)
  if (reales.length > MAX_ARCHIVOS) return { error: `Máximo ${MAX_ARCHIVOS} archivos a la vez.` }
  const out: ArchivoLeido[] = []
  for (const f of reales) {
    const r = await leerArchivo(f, permitidas)
    if ("error" in r) return { error: r.error }
    out.push(r)
  }
  return { archivos: out }
}

export const pesoLegible = (b: number) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export const etiquetaArchivo = (nombre: string) => extension(nombre).toUpperCase() || "ARCHIVO"

/* ── Enlaces y videos ─────────────────────────────────────────────────── */

export type Enlace = { titulo: string; url: string }

export function limpiarEnlaces(raw: unknown): Enlace[] | { error: string } {
  let v = raw
  if (typeof v === "string") { try { v = JSON.parse(v || "[]") } catch { return { error: "Enlaces no válidos." } } }
  if (!Array.isArray(v)) return []
  const out: Enlace[] = []
  for (const e of v.slice(0, 10)) {
    const url = String(e?.url ?? "").trim()
    if (!url) continue
    let u: URL
    try { u = new URL(url) } catch { return { error: `El enlace «${url.slice(0, 60)}» no es válido.` } }
    if (u.protocol !== "https:" && u.protocol !== "http:") return { error: "Solo se permiten enlaces http(s)." }
    out.push({ titulo: String(e?.titulo ?? "").trim().slice(0, 120) || u.hostname.replace(/^www\./, ""), url: u.toString() })
  }
  return out
}

export const enlacesDe = (j: unknown): Enlace[] => (Array.isArray(j) ? (j as Enlace[]) : [])

/** URL para incrustar un video (YouTube, Google Drive —donde se guardan las grabaciones de Meet— o Vimeo). */
export function videoEmbed(url: string): string | null {
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`
  const dr = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([a-zA-Z0-9_-]{20,})/)
  if (dr) return `https://drive.google.com/file/d/${dr[1]}/preview`
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`
  return null
}

/* ── Exámenes ─────────────────────────────────────────────────────────── */

export type Pregunta = { id: string; texto: string; opciones: string[]; correcta: number; puntos: number }
export type PreguntaPublica = Omit<Pregunta, "correcta">

export function limpiarPreguntas(raw: unknown): Pregunta[] | { error: string } {
  let v = raw
  if (typeof v === "string") { try { v = JSON.parse(v || "[]") } catch { return { error: "Preguntas no válidas." } } }
  if (!Array.isArray(v)) return { error: "Preguntas no válidas." }
  if (!v.length) return { error: "Agrega al menos una pregunta al examen." }
  if (v.length > 100) return { error: "Máximo 100 preguntas por examen." }
  const out: Pregunta[] = []
  const ids = new Set<string>()
  for (let i = 0; i < v.length; i++) {
    const p = v[i]
    const texto = String(p?.texto ?? "").trim().slice(0, 1000)
    const opciones = (Array.isArray(p?.opciones) ? p.opciones : []).map((o: unknown) => String(o ?? "").trim().slice(0, 400)).filter(Boolean)
    const correcta = Number(p?.correcta)
    const puntos = Number(p?.puntos ?? 1)
    if (!texto) return { error: `La pregunta ${i + 1} no tiene enunciado.` }
    if (opciones.length < 2) return { error: `La pregunta ${i + 1} necesita al menos 2 opciones.` }
    if (!Number.isInteger(correcta) || correcta < 0 || correcta >= opciones.length) return { error: `Marca la respuesta correcta de la pregunta ${i + 1}.` }
    if (!Number.isFinite(puntos) || puntos <= 0 || puntos > 100) return { error: `Los puntos de la pregunta ${i + 1} deben ser entre 1 y 100.` }
    let id = String(p?.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)
    if (!id || ids.has(id)) id = `p${i + 1}${Math.random().toString(36).slice(2, 7)}`
    ids.add(id)
    out.push({ id, texto, opciones: opciones.slice(0, 8), correcta, puntos: Math.round(puntos * 100) / 100 })
  }
  return out
}

export const preguntasDe = (j: unknown): Pregunta[] => (Array.isArray(j) ? (j as Pregunta[]) : [])
export const preguntasPublicas = (ps: Pregunta[]): PreguntaPublica[] => ps.map(({ correcta, ...p }) => p)
export const puntosExamen = (ps: Pregunta[]) => Math.round(ps.reduce((s, p) => s + p.puntos, 0) * 100) / 100

export function calificarExamen(ps: Pregunta[], respuestas: Record<string, number>) {
  let obtenidos = 0, aciertos = 0
  for (const p of ps) if (respuestas[p.id] === p.correcta) { obtenidos += p.puntos; aciertos++ }
  return { obtenidos: Math.round(obtenidos * 100) / 100, aciertos, total: ps.length, maximo: puntosExamen(ps) }
}

/* ── Fechas ───────────────────────────────────────────────────────────── */

/** «2026-12-10T23:59» (hora del centro de México, UTC−6 sin horario de verano) → Date. */
export function fechaLocal(s: unknown): Date | null | "invalida" {
  const v = String(s ?? "").trim()
  if (!v) return null
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return "invalida"
  const d = new Date(`${v}:00-06:00`)
  return isNaN(d.getTime()) ? "invalida" : d
}
/** Date → valor para <input type="datetime-local"> en hora del centro de México. */
export const aInputLocal = (d: Date | string | null | undefined) =>
  d ? new Date(new Date(d).getTime() - 6 * 3600_000).toISOString().slice(0, 16) : ""

export const fechaCorta = (d: Date | string) =>
  new Date(d).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ })

/* ── Estado de un trabajo ─────────────────────────────────────────────── */

export type EstadoTrabajo = "ASIGNADO" | "FALTANTE" | "ENTREGADO" | "ENTREGADO_TARDE" | "CALIFICADO"
export const ESTADO_TRABAJO: Record<EstadoTrabajo, { label: string; tone: "info" | "bad" | "ok" | "warn" | "teal" }> = {
  ASIGNADO:        { label: "Asignado",              tone: "info" },
  FALTANTE:        { label: "Faltante",              tone: "bad" },
  ENTREGADO:       { label: "Entregado",             tone: "ok" },
  ENTREGADO_TARDE: { label: "Entregado con retraso", tone: "warn" },
  CALIFICADO:      { label: "Calificado",            tone: "teal" },
}

export function estadoTrabajo(
  pub: { fechaEntrega: Date | string | null },
  e: { entregada: boolean; entregadaAt: Date | string | null; calificacion: number | null } | null | undefined,
  ahora = Date.now(),
): EstadoTrabajo {
  if (e?.calificacion !== null && e?.calificacion !== undefined && e.entregada) return "CALIFICADO"
  const limite = pub.fechaEntrega ? new Date(pub.fechaEntrega).getTime() : null
  if (e?.entregada) return limite && e.entregadaAt && new Date(e.entregadaAt).getTime() > limite ? "ENTREGADO_TARDE" : "ENTREGADO"
  return limite && ahora > limite ? "FALTANTE" : "ASIGNADO"
}

/* ── Avance y horas ───────────────────────────────────────────────────── */

/**
 * Avance del participante en un curso tipo Aula: proporción de tareas y exámenes entregados.
 * Llega a 100 % solo cuando la administración concluye el curso (estado COMPLETADO).
 */
export async function actualizarAvanceAula(cursoId: string, usuarioId: string) {
  const insc = await prisma.inscripcionCurso.findUnique({ where: { usuarioId_cursoId: { usuarioId, cursoId } } })
  if (!insc || insc.estado === "COMPLETADO" || insc.estado === "BLOQUEADO") return
  const total = await prisma.publicacionAula.count({ where: { cursoId, tipo: { in: ["TAREA", "EXAMEN"] } } })
  const hechas = await prisma.entregaAula.count({ where: { usuarioId, entregada: true, publicacion: { cursoId, tipo: { in: ["TAREA", "EXAMEN"] } } } })
  const progreso = total ? Math.min(99, Math.round((hechas / total) * 100)) : 0
  await prisma.inscripcionCurso.update({ where: { id: insc.id }, data: { progreso, estado: hechas > 0 ? "EN_CURSO" : "INSCRITO" } })
  await recalcularHoras(usuarioId)
}

/** Horas acreditadas = Σ horas del curso × avance (misma regla que los cursos autogestionados). */
export async function recalcularHoras(usuarioId: string) {
  const ins = await prisma.inscripcionCurso.findMany({ where: { usuarioId }, include: { curso: { select: { horas: true } } } })
  const horas = Math.round(ins.reduce((s, i) => s + (i.curso.horas * i.progreso) / 100, 0))
  await prisma.usuario.update({ where: { id: usuarioId }, data: { horas } })
}

/** Respuesta de descarga segura para un archivo guardado en la base de datos. */
export function responderArchivo(a: { nombre: string; tipo: string; bytes: number; datos: Buffer | Uint8Array }, descargar: boolean) {
  const enLinea = !descargar && (a.tipo === "application/pdf" || a.tipo.startsWith("image/"))
  const ascii = a.nombre.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "")
  return new Response(Buffer.from(a.datos), {
    headers: {
      "Content-Type": a.tipo || "application/octet-stream",
      "Content-Length": String(a.bytes),
      "Content-Disposition": `${enLinea ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.nombre)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  })
}
