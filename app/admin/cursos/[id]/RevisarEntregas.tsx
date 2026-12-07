"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronLeft, Download, Eye, Link2, ExternalLink, Loader2, Check, Undo2, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react"

type Archivo = { id: string; nombre: string; bytes: number; tipo: string }
type Entrega = {
  id: string; entregada: boolean; entregadaAt: string | null; texto: string | null; enlaces: { titulo: string; url: string }[]
  archivos: Archivo[]; calificacion: number | null; comentario: string | null; calificadaPor: string | null; aciertos: number | null
}
type Fila = { usuarioId: string; nombre: string; correo: string; entrega: Entrega | null }

const fecha = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })
const peso = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const ext = (n: string) => (n.split(".").pop() ?? "").toUpperCase()

function estado(f: Fila, limite: string | null) {
  const e = f.entrega
  if (e?.entregada && e.calificacion !== null) return { k: "cal", label: "Calificado", tone: "teal" }
  if (e?.entregada) return { k: "ent", label: limite && e.entregadaAt && e.entregadaAt > limite ? "Entregado con retraso" : "Entregado", tone: limite && e.entregadaAt && e.entregadaAt > limite ? "warn" : "ok" }
  if (limite && Date.now() > new Date(limite).getTime()) return { k: "fal", label: "Faltante", tone: "bad" }
  return { k: "asi", label: "Asignado", tone: "info" }
}

export default function RevisarEntregas({ cursoId, pub, filas }: {
  cursoId: string
  pub: { id: string; tipo: "TAREA" | "EXAMEN" | "MATERIAL" | "GRABACION"; titulo: string; puntos: number | null; fechaEntrega: string | null; nPreguntas: number }
  filas: Fila[]
}) {
  const [filtro, setFiltro] = useState<"todos" | "pend" | "cal" | "sin">("todos")
  const ent = filas.filter(f => f.entrega?.entregada)
  const pend = ent.filter(f => f.entrega!.calificacion === null)
  const cal = ent.filter(f => f.entrega!.calificacion !== null)
  const sin = filas.filter(f => !f.entrega?.entregada)
  const lista = { todos: filas, pend, cal, sin }[filtro]
    .slice().sort((a, b) => Number(!!b.entrega?.entregada) - Number(!!a.entrega?.entregada) || a.nombre.localeCompare(b.nombre))
  const prom = cal.length && pub.puntos ? cal.reduce((s, f) => s + f.entrega!.calificacion!, 0) / cal.length : null

  return (
    <section className="au-admin">
      <Link href={`/admin/cursos/${cursoId}?vista=trabajo`} className="au-back"><ChevronLeft size={14} /> Trabajo de clase</Link>
      <div className="au-admin__bar">
        <div>
          <h2>{pub.titulo}</h2>
          <p>{pub.tipo === "EXAMEN" ? `Examen · ${pub.nPreguntas} preguntas · calificación automática` : "Tarea"} · {pub.puntos ?? 100} puntos{pub.fechaEntrega ? ` · Entrega ${fecha(pub.fechaEntrega)}` : ""}</p>
        </div>
        <div className="au-stats">
          <span><b>{ent.length}</b>Entregados</span>
          <span><b>{sin.length}</b>Sin entregar</span>
          <span className={pend.length ? "warn" : ""}><b>{pend.length}</b>Por calificar</span>
          {prom !== null && <span><b>{prom.toFixed(1)}</b>Promedio</span>}
        </div>
      </div>

      <div className="xp-seg" role="group" aria-label="Filtrar">
        {([["todos", `Todos (${filas.length})`], ["pend", `Por calificar (${pend.length})`], ["cal", `Calificados (${cal.length})`], ["sin", `Sin entregar (${sin.length})`]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
        ))}
      </div>

      <ul className="au-rev">
        {lista.map(f => <FilaEntrega key={f.usuarioId} f={f} pub={pub} />)}
        {!lista.length && <li className="au-muted" style={{ padding: 20, textAlign: "center" }}>No hay participantes en este filtro.</li>}
      </ul>
    </section>
  )
}

function FilaEntrega({ f, pub }: { f: Fila; pub: { tipo: string; puntos: number | null; fechaEntrega: string | null; nPreguntas: number } }) {
  const router = useRouter()
  const e = f.entrega
  const est = estado(f, pub.fechaEntrega)
  const [abierta, setAbierta] = useState(est.k === "ent")
  const [cal, setCal] = useState(e?.calificacion !== null && e?.calificacion !== undefined ? String(e.calificacion) : "")
  const [com, setCom] = useState(e?.comentario ?? "")
  const [ocupado, setOcupado] = useState<null | "cal" | "reabrir">(null)
  const [error, setError] = useState<string | null>(null)
  const max = pub.puntos ?? 100

  async function enviar(accion: "calificar" | "reabrir") {
    if (!e) return
    if (accion === "reabrir" && !confirm(pub.tipo === "EXAMEN"
      ? `¿Permitir a ${f.nombre} presentar de nuevo el examen? Se borrarán sus respuestas y su calificación.`
      : `¿Devolver el trabajo a ${f.nombre} para que lo corrija y lo vuelva a entregar?`)) return
    setOcupado(accion === "calificar" ? "cal" : "reabrir"); setError(null)
    try {
      const r = await fetch(`/api/admin/aula/entregas/${e.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion, calificacion: cal, comentario: com }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      router.refresh()
    } catch (err: any) { setError(err.message) } finally { setOcupado(null) }
  }

  return (
    <li className={`au-rev__row${abierta ? " open" : ""}`}>
      <button type="button" className="au-rev__head" onClick={() => setAbierta(a => !a)} aria-expanded={abierta}>
        <span className="au-avatar">{f.nombre.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("")}</span>
        <span className="au-rev__who"><b>{f.nombre}</b><small>{e?.entregadaAt && e.entregada ? `Entregado ${fecha(e.entregadaAt)}` : f.correo}</small></span>
        <span className={`chip nodot ${est.tone}`}>{est.label}</span>
        <span className="au-rev__cal mono">{e?.entregada && e.calificacion !== null ? `${e.calificacion}/${max}` : `—/${max}`}</span>
        {abierta ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {abierta && (
        <div className="au-rev__body">
          {!e?.entregada && <p className="au-muted">Aún no entrega este trabajo.{e && (e.archivos.length || e.texto) ? " Tiene un borrador guardado." : ""}</p>}
          {e?.entregada && (
            <>
              {pub.tipo === "EXAMEN" && e.aciertos !== null && <p className="au-muted">{e.aciertos} de {pub.nPreguntas} respuestas correctas · calificado automáticamente{e.calificadaPor ? `, ajustado por ${e.calificadaPor}` : ""}.</p>}
              {e.texto && <div className="au-pub__txt sm">{e.texto}</div>}
              {(e.archivos.length > 0 || e.enlaces.length > 0) && (
                <div className="au-adj">
                  {e.archivos.map(a => (
                    <div key={a.id} className="au-file">
                      <span className="au-file__ext">{ext(a.nombre)}</span>
                      <span><b>{a.nombre}</b><small>{peso(a.bytes)}</small></span>
                      <span className="au-file__acts">
                        {(a.tipo === "application/pdf" || a.tipo.startsWith("image/")) && <a className="btn sm ghost" href={`/api/aula/archivos/${a.id}`} target="_blank" rel="noopener noreferrer"><Eye size={13} /> Ver</a>}
                        <a className="btn sm ghost" href={`/api/aula/archivos/${a.id}?descargar=1`}><Download size={13} /> Descargar</a>
                      </span>
                    </div>
                  ))}
                  {e.enlaces.map((l, i) => (
                    <a key={i} className="au-file is-link" href={l.url} target="_blank" rel="noopener noreferrer">
                      <span className="au-file__ext"><Link2 size={14} /></span><span><b>{l.titulo}</b><small>{l.url}</small></span><ExternalLink size={14} className="au-file__go" />
                    </a>
                  ))}
                </div>
              )}
              <div className="au-grade">
                <label className="rp-field">
                  <span className="rp-label">Calificación</span>
                  <span className="au-grade__in"><input className="input mono" inputMode="decimal" value={cal} onChange={ev => setCal(ev.target.value)} placeholder="0" /><small>/ {max}</small></span>
                </label>
                <label className="rp-field au-grade__com">
                  <span className="rp-label">Comentario privado <i>opcional</i></span>
                  <textarea className="input" rows={2} value={com} onChange={ev => setCom(ev.target.value)} maxLength={2000} placeholder="Retroalimentación para el participante…" />
                </label>
              </div>
              {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
              <div className="au-grade__acts">
                <button type="button" className="btn ghost" onClick={() => enviar("reabrir")} disabled={!!ocupado}>
                  {ocupado === "reabrir" ? <Loader2 size={14} className="rp-spin" /> : <Undo2 size={14} />} {pub.tipo === "EXAMEN" ? "Permitir nuevo intento" : "Devolver para corrección"}
                </button>
                <button type="button" className="btn gold" onClick={() => enviar("calificar")} disabled={!!ocupado || cal.trim() === ""}>
                  {ocupado === "cal" ? <Loader2 size={14} className="rp-spin" /> : <Check size={14} />} {e.calificacion !== null ? "Actualizar calificación" : "Calificar y devolver"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  )
}
