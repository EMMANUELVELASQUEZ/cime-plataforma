import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { TIPOS_AVISO, detectarPlataforma, enlaceValido, textoMensaje, type TipoAviso } from "@/lib/avisosCurso"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

const txt = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "")

/** GET → avisos del curso con conteo de lecturas. */
async function _GET(_: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const avisos = await prisma.avisoCurso.findMany({
    where: { cursoId: params.id },
    orderBy: [{ fijado: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { lecturas: true } } },
  })
  return NextResponse.json(avisos)
}

/**
 * POST { tipo, titulo, mensaje, enlace?, fechaReunion? (ISO con zona), duracionMin?, idReunion?, codigoAcceso?, fijado?, notificar? }
 * Publica el aviso y, si notificar ≠ false, lo envía a la bandeja de Mensajes de cada inscrito.
 */
async function _POST(req: Request, { params }: { params: { id: string } }) {
  const session = await requireAdmin()
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))

  const tipo = (Object.keys(TIPOS_AVISO).includes(b.tipo) ? b.tipo : "AVISO") as TipoAviso
  const titulo = txt(b.titulo, 160), mensaje = txt(b.mensaje, 3000)
  const enlace = txt(b.enlace, 600) || null
  const errores: string[] = []
  if (!titulo) errores.push("Escribe un título.")
  if (!mensaje) errores.push("Escribe el mensaje.")
  if (enlace && !enlaceValido(enlace)) errores.push("El enlace debe empezar con https:// (cópialo completo desde Zoom o Meet).")
  if (tipo === "REUNION" && !enlace) errores.push("Una reunión en línea necesita el enlace de Zoom, Meet o Teams.")
  let fechaReunion: Date | null = null
  if (b.fechaReunion) {
    fechaReunion = new Date(b.fechaReunion)
    if (Number.isNaN(fechaReunion.getTime())) errores.push("La fecha de la reunión no es válida.")
  } else if (tipo === "REUNION") errores.push("Indica la fecha y hora de la reunión.")
  const duracion = b.duracionMin ? Math.round(Number(b.duracionMin)) : null
  if (duracion !== null && (!Number.isFinite(duracion) || duracion < 5 || duracion > 600)) errores.push("La duración debe estar entre 5 y 600 minutos.")
  if (errores.length) return NextResponse.json({ error: errores.join(" ") }, { status: 400 })

  const curso = await prisma.curso.findUnique({ where: { id: params.id }, select: { id: true, titulo: true } })
  if (!curso) return NextResponse.json({ error: "Curso no encontrado" }, { status: 404 })

  const aviso = await prisma.avisoCurso.create({
    data: {
      cursoId: curso.id, tipo, titulo, mensaje, enlace,
      plataforma: enlace ? detectarPlataforma(enlace) : null,
      fechaReunion: fechaReunion && !Number.isNaN(fechaReunion.getTime()) ? fechaReunion : null,
      duracionMin: duracion, idReunion: txt(b.idReunion, 60) || null, codigoAcceso: txt(b.codigoAcceso, 60) || null,
      fijado: !!b.fijado, autor: session.user?.name ?? "Administración",
    },
  })

  let notificados = 0
  if (b.notificar !== false) {
    const inscritos = await prisma.inscripcionCurso.findMany({
      where: { cursoId: curso.id, estado: { not: "BLOQUEADO" } },
      select: { usuarioId: true },
    })
    if (inscritos.length) {
      const contenido = textoMensaje(aviso, curso.titulo)
      const r = await prisma.mensaje.createMany({
        data: inscritos.map(i => ({ usuarioId: i.usuarioId, contenido, deAdmin: true })),
      })
      notificados = r.count
    }
  }
  return NextResponse.json({ aviso, notificados }, { status: 201 })
}

export const GET = seguro(_GET, "admin/cursos/[id]/avisos")
export const POST = seguro(_POST, "admin/cursos/[id]/avisos")
