import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation"
import Link from "next/link"
import { ChevronLeft, Layers, Megaphone, ClipboardList, FileCheck2, Users } from "lucide-react"
import CursoEditorClient from "./CursoEditorClient"
import AvisosCursoAdmin from "./AvisosCursoAdmin"
import TipoCursoSelector from "./TipoCursoSelector"
import TrabajoClaseAdmin, { type PubAdmin } from "./TrabajoClaseAdmin"
import RevisarEntregas from "./RevisarEntregas"
import ParticipantesCertificados from "./ParticipantesCertificados"
import CalificacionesAdmin from "./CalificacionesAdmin"
import { TIPOS_PUBLICACION, enlacesDe, preguntasDe } from "@/lib/aula"

export const dynamic = "force-dynamic"

const VISTAS = {
  AUTOGESTIONADO: [
    { id: "contenido", label: "Contenido y avisos", icon: Layers },
    { id: "participantes", label: "Participantes y certificados", icon: Users },
  ],
  AULA: [
    { id: "tablon", label: "Tablón", icon: Megaphone },
    { id: "trabajo", label: "Trabajo de clase", icon: ClipboardList },
    { id: "calificaciones", label: "Calificaciones", icon: FileCheck2 },
    { id: "participantes", label: "Participantes y certificados", icon: Users },
  ],
} as const

export default async function AdminCursoEditorPage({ params, searchParams }: { params: { id: string }; searchParams: { vista?: string; pub?: string } }) {
  const curso = await prisma.curso.findUnique({
    where: { id: params.id },
    include: {
      modulos: {
        orderBy: { orden: "asc" },
        include: {
          lecciones: {
            orderBy: { orden: "asc" },
            include: { recursos: { orderBy: { orden: "asc" } } },
          },
        },
      },
      inscritos: { include: { usuario: { select: { id: true, nombre: true, correo: true, numeroColegiado: true } } }, orderBy: { createdAt: "asc" } },
      avisos: { orderBy: [{ fijado: "desc" }, { createdAt: "desc" }], include: { _count: { select: { lecturas: true } } } },
    },
  })

  if (!curso) notFound()
  const inscritosActivos = curso.inscritos.filter(i => i.estado !== "BLOQUEADO").length
  const vistas = VISTAS[curso.tipo]
  const vista = vistas.find(v => v.id === searchParams.vista)?.id ?? vistas[0].id
  const href = (v: string) => `/admin/cursos/${curso.id}?vista=${v}`

  const avisosUI = (
    <AvisosCursoAdmin
      cursoId={params.id}
      inscritos={inscritosActivos}
      avisos={curso.avisos.map(a => ({
        id: a.id, tipo: a.tipo, titulo: a.titulo, mensaje: a.mensaje, plataforma: a.plataforma, enlace: a.enlace,
        fechaReunion: a.fechaReunion?.toISOString() ?? null, duracionMin: a.duracionMin, idReunion: a.idReunion,
        codigoAcceso: a.codigoAcceso, fijado: a.fijado, autor: a.autor, createdAt: a.createdAt.toISOString(), lecturas: a._count.lecturas,
      }))}
    />
  )

  const necesitaPubs = vista === "trabajo" || vista === "calificaciones"
  const pubs = necesitaPubs
    ? await prisma.publicacionAula.findMany({
        where: { cursoId: curso.id },
        orderBy: { createdAt: "desc" },
        include: {
          archivos: { select: { id: true, nombre: true, bytes: true, tipo: true }, orderBy: { createdAt: "asc" } },
          entregas: { select: { usuarioId: true, entregada: true, entregadaAt: true, calificacion: true } },
        },
      })
    : []

  const participantes = curso.inscritos.map(i => ({
    inscripcionId: i.id, usuarioId: i.usuario.id, nombre: i.usuario.nombre, correo: i.usuario.correo,
    numero: i.usuario.numeroColegiado, estado: i.estado, progreso: i.progreso,
  }))

  return (
    <>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Link href="/admin/cursos" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: ".8rem", color: "var(--muted)" }}>
              <ChevronLeft size={14} strokeWidth={2} /> Cursos
            </Link>
          </div>
          <h1>{curso.titulo}</h1>
          <p style={{ marginTop: 4 }}>{curso.tipo === "AULA" ? "Aula virtual" : "Editor de contenido"} · {curso.inscritos.length} inscritos</p>
        </div>
        <div className="actions" style={{ alignItems: "center" }}>
          <TipoCursoSelector cursoId={curso.id} tipo={curso.tipo} />
          <span className={`chip nodot ${curso.estado === "ABIERTO" ? "ok" : curso.estado === "EN_CURSO" ? "info" : "teal"}`}>
            {curso.estado.replace("_", " ")}
          </span>
        </div>
      </div>

      <nav className="au-tabs" aria-label="Secciones del curso">
        {vistas.map(v => (
          <Link key={v.id} href={href(v.id)} scroll={false} aria-current={v.id === vista ? "page" : undefined}>
            <v.icon size={15} /> {v.label}
          </Link>
        ))}
      </nav>

      {vista === "contenido" && <>{avisosUI}<CursoEditorClient curso={curso as any} cursoId={params.id} /></>}
      {vista === "tablon" && avisosUI}

      {vista === "trabajo" && (() => {
        const sel = searchParams.pub ? pubs.find(p => p.id === searchParams.pub) : null
        if (sel && TIPOS_PUBLICACION[sel.tipo].evaluable) return <RevisarEntregasLoader cursoId={curso.id} pubId={sel.id} />
        const lista: PubAdmin[] = pubs.map(p => ({
          id: p.id, tipo: p.tipo, titulo: p.titulo, instrucciones: p.instrucciones, tema: p.tema, puntos: p.puntos,
          fechaEntrega: p.fechaEntrega?.toISOString() ?? null, aceptaTardias: p.aceptaTardias, createdAt: p.createdAt.toISOString(),
          enlaces: enlacesDe(p.enlaces), preguntas: preguntasDe(p.preguntas), archivos: p.archivos,
          entregadas: p.entregas.filter(e => e.entregada).length,
          porCalificar: p.entregas.filter(e => e.entregada && e.calificacion === null).length,
        }))
        return <TrabajoClaseAdmin cursoId={curso.id} pubs={lista} inscritos={inscritosActivos} />
      })()}

      {vista === "calificaciones" && (
        <CalificacionesAdmin
          cursoId={curso.id}
          participantes={participantes.filter(p => p.estado !== "BLOQUEADO")}
          pubs={pubs.filter(p => TIPOS_PUBLICACION[p.tipo].evaluable).reverse().map(p => ({
            id: p.id, titulo: p.titulo, tipo: p.tipo, puntos: p.puntos, fechaEntrega: p.fechaEntrega,
            entregas: p.entregas,
          }))}
        />
      )}

      {vista === "participantes" && <ParticipantesLoader cursoId={curso.id} participantes={participantes} tipo={curso.tipo} />}
    </>
  )
}

async function RevisarEntregasLoader({ cursoId, pubId }: { cursoId: string; pubId: string }) {
  const pub = await prisma.publicacionAula.findUnique({
    where: { id: pubId },
    include: {
      entregas: { include: { archivos: { select: { id: true, nombre: true, bytes: true, tipo: true } } } },
      curso: { select: { inscritos: { where: { estado: { not: "BLOQUEADO" } }, include: { usuario: { select: { id: true, nombre: true, correo: true } } } } } },
    },
  })
  if (!pub) notFound()
  const ps = preguntasDe(pub.preguntas)
  const filas = pub.curso.inscritos.map(i => {
    const e = pub.entregas.find(x => x.usuarioId === i.usuarioId) ?? null
    return {
      usuarioId: i.usuarioId, nombre: i.usuario.nombre, correo: i.usuario.correo,
      entrega: e && {
        id: e.id, entregada: e.entregada, entregadaAt: e.entregadaAt?.toISOString() ?? null, texto: e.texto,
        enlaces: enlacesDe(e.enlaces), archivos: e.archivos, calificacion: e.calificacion, comentario: e.comentario,
        calificadaPor: e.calificadaPor,
        aciertos: pub.tipo === "EXAMEN" && e.respuestas ? ps.filter(p => (e.respuestas as Record<string, number>)[p.id] === p.correcta).length : null,
      },
    }
  })
  return (
    <RevisarEntregas
      cursoId={cursoId}
      pub={{ id: pub.id, tipo: pub.tipo, titulo: pub.titulo, puntos: pub.puntos, fechaEntrega: pub.fechaEntrega?.toISOString() ?? null, nPreguntas: ps.length }}
      filas={filas}
    />
  )
}

async function ParticipantesLoader({ cursoId, participantes, tipo }: {
  cursoId: string; tipo: "AULA" | "AUTOGESTIONADO"
  participantes: { inscripcionId: string; usuarioId: string; nombre: string; correo: string; numero: string | null; estado: string; progreso: number }[]
}) {
  const certs = await prisma.certificadoCurso.findMany({
    where: { inscripcionId: { in: participantes.map(p => p.inscripcionId) } },
    select: { inscripcionId: true, nombre: true, bytes: true, tipo: true, nota: true, subidoPor: true, createdAt: true },
  })
  return (
    <ParticipantesCertificados
      cursoId={cursoId}
      tipo={tipo}
      filas={participantes.map(p => {
        const c = certs.find(x => x.inscripcionId === p.inscripcionId)
        return { ...p, certificado: c ? { nombre: c.nombre, bytes: c.bytes, tipo: c.tipo, nota: c.nota, subidoPor: c.subidoPor, fecha: c.createdAt.toISOString() } : null }
      })}
    />
  )
}
