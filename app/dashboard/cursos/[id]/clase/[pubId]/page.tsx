import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ChevronRight, CalendarClock, ExternalLink, FileText, Download, Eye, Link2, MessageSquareText, User } from "lucide-react"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  ESTADO_TRABAJO, TIPOS_PUBLICACION, calificarExamen, enlacesDe, estadoTrabajo, etiquetaArchivo, fechaCorta,
  pesoLegible, preguntasDe, preguntasPublicas, videoEmbed,
} from "@/lib/aula"
import { ICONO_PUB, fmtCal } from "../../AulaAlumno"
import TrabajoForm from "./TrabajoForm"
import ExamenForm from "./ExamenForm"

export const dynamic = "force-dynamic"

export default async function PublicacionPage({ params }: { params: { id: string; pubId: string } }) {
  const s = await auth()
  const userId = (s?.user as any)?.id as string | undefined
  if (!userId) redirect("/login")

  const pub = await prisma.publicacionAula.findFirst({
    where: { id: params.pubId, cursoId: params.id },
    include: { curso: { select: { id: true, titulo: true, tipo: true } }, archivos: { select: { id: true, nombre: true, tipo: true, bytes: true }, orderBy: { createdAt: "asc" } } },
  })
  if (!pub) notFound()
  const insc = await prisma.inscripcionCurso.findUnique({ where: { usuarioId_cursoId: { usuarioId: userId, cursoId: params.id } }, select: { estado: true } })
  if (!insc || insc.estado === "BLOQUEADO") redirect(`/dashboard/cursos/${params.id}`)

  const entrega = await prisma.entregaAula.findUnique({
    where: { publicacionId_usuarioId: { publicacionId: pub.id, usuarioId: userId } },
    include: { archivos: { select: { id: true, nombre: true, tipo: true, bytes: true }, orderBy: { createdAt: "asc" } } },
  })

  const T = TIPOS_PUBLICACION[pub.tipo], I = ICONO_PUB[pub.tipo]
  const enlaces = enlacesDe(pub.enlaces)
  const est = T.evaluable ? estadoTrabajo(pub, entrega) : null
  const vencida = !!pub.fechaEntrega && Date.now() > pub.fechaEntrega.getTime()
  const cerrada = vencida && !pub.aceptaTardias
  const preguntas = preguntasDe(pub.preguntas)
  const resultado = pub.tipo === "EXAMEN" && entrega?.entregada && entrega.respuestas
    ? calificarExamen(preguntas, entrega.respuestas as Record<string, number>) : null

  return (
    <div className="cu au-pub">
      <nav className="cu-crumbs" aria-label="Ruta">
        <Link href="/dashboard/cursos">Mis cursos</Link><ChevronRight size={13} />
        <Link href={`/dashboard/cursos/${params.id}?tab=trabajo`}>{pub.curso.titulo}</Link><ChevronRight size={13} />
        <span>{pub.titulo}</span>
      </nav>

      <div className="au-pub__cols">
        <article className="card au-pub__main" style={{ ["--t" as any]: T.color }}>
          <header className="au-pub__head">
            <span className="au-item__ico lg"><I size={22} /></span>
            <div>
              <span className="au-eyebrow">{T.label}{pub.tema ? ` · ${pub.tema}` : ""}</span>
              <h1>{pub.titulo}</h1>
              <p className="au-pub__meta">
                <span><User size={13} /> {pub.autor ?? "Coordinación CIME"} · {fechaCorta(pub.createdAt)}</span>
                {pub.puntos !== null && <span>{pub.puntos} puntos</span>}
                {pub.fechaEntrega && <span className={est === "FALTANTE" ? "bad" : ""}><CalendarClock size={13} /> Fecha de entrega: {fechaCorta(pub.fechaEntrega)}</span>}
              </p>
            </div>
          </header>

          {pub.instrucciones && <div className="au-pub__txt">{pub.instrucciones}</div>}

          {enlaces.map((e, i) => {
            const emb = videoEmbed(e.url)
            return emb && (pub.tipo === "GRABACION" || pub.tipo === "MATERIAL") ? (
              <figure key={i} className="au-video">
                <iframe src={emb} title={e.titulo} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
                <figcaption><span>{e.titulo}</span><a href={e.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Abrir en otra pestaña</a></figcaption>
              </figure>
            ) : null
          })}

          {(pub.archivos.length > 0 || enlaces.length > 0) && (
            <div className="au-adj">
              {pub.archivos.map(a => (
                <div key={a.id} className="au-file">
                  <span className="au-file__ext">{etiquetaArchivo(a.nombre)}</span>
                  <span><b>{a.nombre}</b><small>{pesoLegible(a.bytes)}</small></span>
                  <span className="au-file__acts">
                    {(a.tipo === "application/pdf" || a.tipo.startsWith("image/")) && <a className="btn sm ghost" href={`/api/aula/archivos/${a.id}`} target="_blank" rel="noopener noreferrer"><Eye size={13} /> Ver</a>}
                    <a className="btn sm ghost" href={`/api/aula/archivos/${a.id}?descargar=1`}><Download size={13} /> Descargar</a>
                  </span>
                </div>
              ))}
              {enlaces.map((e, i) => (
                <a key={i} className="au-file is-link" href={e.url} target="_blank" rel="noopener noreferrer">
                  <span className="au-file__ext"><Link2 size={15} /></span>
                  <span><b>{e.titulo}</b><small>{new URL(e.url).hostname.replace(/^www\./, "")}</small></span>
                  <ExternalLink size={15} className="au-file__go" />
                </a>
              ))}
            </div>
          )}

          {pub.tipo === "EXAMEN" && !entrega?.entregada && (
            cerrada
              ? <div className="rp-note bad"><span>El plazo para presentar este examen terminó.</span></div>
              : <ExamenForm cursoId={params.id} pubId={pub.id} preguntas={preguntasPublicas(preguntas)} puntos={pub.puntos ?? 0} tarde={vencida} />
          )}
          {pub.tipo === "EXAMEN" && entrega?.entregada && (
            <ol className="au-quiz is-done">
              {preguntas.map((p, i) => {
                const r = (entrega.respuestas as Record<string, number> | null)?.[p.id]
                const ok = r === p.correcta
                return (
                  <li key={p.id} className={ok ? "ok" : "bad"}>
                    <div className="au-quiz__q"><span>{i + 1}</span><p>{p.texto}</p><em>{ok ? `+${p.puntos}` : "0"} / {p.puntos}</em></div>
                    <p className="au-quiz__r">Tu respuesta: <b>{r === undefined ? "Sin responder" : p.opciones[r]}</b> · {ok ? "Correcta" : "Incorrecta"}</p>
                  </li>
                )
              })}
            </ol>
          )}
        </article>

        {T.evaluable && (
          <aside className="au-pub__side">
            <section className="card au-work">
              <header>
                <h2>Tu trabajo</h2>
                {est && <span className={`chip nodot ${ESTADO_TRABAJO[est].tone}`}>{ESTADO_TRABAJO[est].label}</span>}
              </header>
              {entrega?.entregada && entrega.calificacion !== null && (
                <div className="au-score">
                  <b>{fmtCal(entrega.calificacion)}<small>/{pub.puntos ?? 100}</small></b>
                  <span>{entrega.calificadaPor ? `Calificado por ${entrega.calificadaPor}` : resultado ? `${resultado.aciertos} de ${resultado.total} respuestas correctas` : "Calificación"}</span>
                </div>
              )}
              {pub.tipo === "TAREA" && (
                <TrabajoForm
                  cursoId={params.id}
                  pubId={pub.id}
                  entregada={!!entrega?.entregada}
                  calificada={entrega?.calificacion !== null && entrega?.calificacion !== undefined && !!entrega?.entregada}
                  cerrada={cerrada}
                  vencida={vencida}
                  inicial={{
                    texto: entrega?.texto ?? "",
                    enlaces: enlacesDe(entrega?.enlaces),
                    archivos: entrega?.archivos ?? [],
                    entregadaAt: entrega?.entregadaAt?.toISOString() ?? null,
                  }}
                />
              )}
              {pub.tipo === "EXAMEN" && !entrega?.entregada && <p className="au-muted">Responde las preguntas y presiona «Enviar examen». Tienes un solo intento y la calificación es inmediata.</p>}
            </section>

            {entrega?.comentario && (
              <section className="card au-work">
                <header><h2><MessageSquareText size={16} /> Comentario de la coordinación</h2></header>
                <p className="au-comment">{entrega.comentario}</p>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
