import Link from "next/link"
import { BookOpen, ClipboardList, FileCheck2, FileText, PlayCircle, ChevronRight, Award, Download, Hourglass, Eye, ListChecks } from "lucide-react"
import { ESTADO_TRABAJO, TIPOS_PUBLICACION, estadoTrabajo, fechaCorta, pesoLegible, type TipoPublicacion } from "@/lib/aula"

export type PubAlumno = {
  id: string; tipo: TipoPublicacion; titulo: string; tema: string | null; puntos: number | null
  fechaEntrega: Date | null; createdAt: Date; nArchivos: number; nEnlaces: number
  entrega: { entregada: boolean; entregadaAt: Date | null; calificacion: number | null; comentario: string | null } | null
}

export const ICONO_PUB: Record<TipoPublicacion, React.ElementType> = {
  MATERIAL: BookOpen, GRABACION: PlayCircle, TAREA: ClipboardList, EXAMEN: ListChecks,
}

/** «Trabajo de clase» del participante, agrupado por tema como en Classroom. */
export function TrabajoClase({ cursoId, pubs }: { cursoId: string; pubs: PubAlumno[] }) {
  if (!pubs.length) return (
    <div className="card cu-empty"><ClipboardList size={30} /><p>La coordinación aún no publica materiales ni actividades. Aquí aparecerán las grabaciones de las clases, las tareas y los exámenes.</p></div>
  )
  const temas = new Map<string, PubAlumno[]>()
  for (const p of pubs) { const k = p.tema || ""; temas.set(k, [...(temas.get(k) ?? []), p]) }
  const orden = Array.from(temas.keys()).sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0))
  const pendientes = pubs.filter(p => TIPOS_PUBLICACION[p.tipo].evaluable && !p.entrega?.entregada)
    .sort((a, b) => (a.fechaEntrega?.getTime() ?? Infinity) - (b.fechaEntrega?.getTime() ?? Infinity))

  return (
    <div className="au-cols">
      <aside className="card au-side">
        <h3><Hourglass size={15} /> Pendientes</h3>
        {pendientes.length ? (
          <ul>
            {pendientes.slice(0, 6).map(p => {
              const est = estadoTrabajo(p, p.entrega)
              return (
                <li key={p.id}>
                  <Link href={`/dashboard/cursos/${cursoId}/clase/${p.id}`}>
                    <b>{p.titulo}</b>
                    <small className={est === "FALTANTE" ? "bad" : ""}>{p.fechaEntrega ? `${est === "FALTANTE" ? "Venció" : "Vence"} ${fechaCorta(p.fechaEntrega)}` : "Sin fecha de entrega"}</small>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : <p>¡Estás al día! No tienes trabajos pendientes.</p>}
      </aside>

      <div className="au-stack">
        {orden.map(tema => (
          <section key={tema || "_"} className="au-tema">
            {tema && <h2 className="au-tema__h">{tema}</h2>}
            <ul className="au-list">
              {temas.get(tema)!.map(p => <FilaPub key={p.id} cursoId={cursoId} p={p} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

function FilaPub({ cursoId, p }: { cursoId: string; p: PubAlumno }) {
  const T = TIPOS_PUBLICACION[p.tipo], I = ICONO_PUB[p.tipo]
  const est = T.evaluable ? estadoTrabajo(p, p.entrega) : null
  return (
    <li>
      <Link href={`/dashboard/cursos/${cursoId}/clase/${p.id}`} className="au-item" style={{ ["--t" as any]: T.color }}>
        <span className="au-item__ico"><I size={18} /></span>
        <span className="au-item__txt">
          <b>{p.titulo}</b>
          <small>
            {T.label} · {p.fechaEntrega ? `Fecha de entrega: ${fechaCorta(p.fechaEntrega)}` : `Publicado ${fechaCorta(p.createdAt)}`}
            {p.nArchivos ? ` · ${p.nArchivos} archivo${p.nArchivos > 1 ? "s" : ""}` : ""}
          </small>
        </span>
        {est && (
          <span className={`chip nodot ${ESTADO_TRABAJO[est].tone}`}>
            {est === "CALIFICADO" ? `${fmtCal(p.entrega!.calificacion!)}${p.puntos ? `/${p.puntos}` : ""}` : ESTADO_TRABAJO[est].label}
          </span>
        )}
        <ChevronRight size={16} className="au-item__go" />
      </Link>
    </li>
  )
}

export const fmtCal = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** Calificaciones del participante en tareas y exámenes. */
export function MisCalificaciones({ cursoId, pubs }: { cursoId: string; pubs: PubAlumno[] }) {
  const ev = pubs.filter(p => TIPOS_PUBLICACION[p.tipo].evaluable)
  if (!ev.length) return <div className="card cu-empty"><FileCheck2 size={30} /><p>Todavía no hay tareas ni exámenes que calificar.</p></div>
  const cal = ev.filter(p => p.entrega?.entregada && p.entrega.calificacion !== null && p.puntos)
  const promedio = cal.length ? (cal.reduce((s, p) => s + (p.entrega!.calificacion! / p.puntos!) * 100, 0) / cal.length) : null
  return (
    <section className="card au-grades">
      <header>
        <div><h2>Mis calificaciones</h2><p>{cal.length} de {ev.length} actividades calificadas</p></div>
        {promedio !== null && <div className="au-grades__avg"><b>{promedio.toFixed(1)}</b><span>Promedio sobre 100</span></div>}
      </header>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Actividad</th><th>Entrega</th><th>Estado</th><th style={{ textAlign: "right" }}>Calificación</th></tr></thead>
          <tbody>
            {ev.map(p => {
              const est = estadoTrabajo(p, p.entrega)
              return (
                <tr key={p.id}>
                  <td><Link href={`/dashboard/cursos/${cursoId}/clase/${p.id}`} className="au-link"><b>{p.titulo}</b></Link><div className="muted" style={{ fontSize: ".74rem" }}>{TIPOS_PUBLICACION[p.tipo].label}{p.tema ? ` · ${p.tema}` : ""}</div></td>
                  <td className="mono" style={{ fontSize: ".78rem" }}>{p.entrega?.entregadaAt ? fechaCorta(p.entrega.entregadaAt) : p.fechaEntrega ? `Vence ${fechaCorta(p.fechaEntrega)}` : "—"}</td>
                  <td><span className={`chip nodot ${ESTADO_TRABAJO[est].tone}`}>{ESTADO_TRABAJO[est].label}</span></td>
                  <td className="mono" style={{ textAlign: "right", fontWeight: 700 }}>{est === "CALIFICADO" ? `${fmtCal(p.entrega!.calificacion!)}${p.puntos ? ` / ${p.puntos}` : ""}` : "—"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Certificado oficial (Word o PDF) subido por la coordinación. */
export function CertificadoOficial({ inscripcionId, cert }: { inscripcionId: string; cert: { nombre: string; bytes: number; tipo: string; nota: string | null; createdAt: Date } }) {
  const pdf = cert.tipo === "application/pdf"
  return (
    <section className="card au-cert">
      <span className="au-cert__ico"><Award size={26} /></span>
      <div className="au-cert__body">
        <span className="au-eyebrow">Certificado oficial</span>
        <h2>Tu certificado ya está disponible</h2>
        <p>La coordinación del CIME publicó tu certificado del curso{cert.nota ? ` · ${cert.nota}` : ""}.</p>
        <div className="au-file">
          <FileText size={18} />
          <span><b>{cert.nombre}</b><small>{pdf ? "PDF" : "Word"} · {pesoLegible(cert.bytes)} · {cert.createdAt.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })}</small></span>
        </div>
        <div className="au-cert__acts">
          <a className="btn lg navy" href={`/api/certificados/${inscripcionId}?descargar=1`}><Download size={16} /> Descargar certificado</a>
          {pdf && <a className="btn lg ghost" href={`/api/certificados/${inscripcionId}`} target="_blank" rel="noopener noreferrer"><Eye size={16} /> Ver</a>}
        </div>
      </div>
    </section>
  )
}
