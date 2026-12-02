"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  Megaphone, Video, AlertTriangle, Send, Pin, PinOff, Trash2, Link2, CalendarClock, Eye, Users, CheckCircle2, X, ExternalLink,
} from "lucide-react"
import { PLATAFORMAS, TIPOS_AVISO, detectarPlataforma, type Plataforma, type TipoAviso } from "@/lib/avisosCurso"

export interface AvisoAdmin {
  id: string; tipo: string; titulo: string; mensaje: string; plataforma: string | null; enlace: string | null
  fechaReunion: string | null; duracionMin: number | null; idReunion: string | null; codigoAcceso: string | null
  fijado: boolean; autor: string | null; createdAt: string; lecturas: number
}

const ICONO: Record<TipoAviso, React.ReactNode> = {
  AVISO: <Megaphone size={15} />, IMPORTANTE: <AlertTriangle size={15} />, REUNION: <Video size={15} />,
}
const fmt = (s: string) => new Date(s).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })

export default function AvisosCursoAdmin({ cursoId, inscritos, avisos }: { cursoId: string; inscritos: number; avisos: AvisoAdmin[] }) {
  const router = useRouter()
  const vacio = { tipo: "REUNION" as TipoAviso, titulo: "", mensaje: "", enlace: "", fecha: "", hora: "", duracionMin: "60", idReunion: "", codigoAcceso: "", fijado: false, notificar: true }
  const [f, setF] = useState(vacio)
  const [abierto, setAbierto] = useState(avisos.length === 0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const plataforma: Plataforma | null = f.enlace.trim() ? detectarPlataforma(f.enlace.trim()) : null
  const esReunion = f.tipo === "REUNION"

  function elegirTipo(t: TipoAviso) {
    setF(p => ({
      ...p, tipo: t,
      titulo: p.titulo || (t === "REUNION" ? "Sesión en vivo" : ""),
    }))
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null); setOk(null)
    try {
      const fechaReunion = f.fecha ? `${f.fecha}T${f.hora || "00:00"}:00-06:00` : null
      const r = await fetch(`/api/admin/cursos/${cursoId}/avisos`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: f.tipo, titulo: f.titulo, mensaje: f.mensaje, enlace: f.enlace.trim() || null, fechaReunion,
          duracionMin: esReunion && f.duracionMin ? Number(f.duracionMin) : null,
          idReunion: f.idReunion, codigoAcceso: f.codigoAcceso, fijado: f.fijado, notificar: f.notificar,
        }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo publicar.")
      setOk(`Aviso publicado${j.notificados ? ` y enviado a ${j.notificados} inscrito${j.notificados !== 1 ? "s" : ""} por Mensajes` : ""}.`)
      setF(vacio); setAbierto(false)
      router.refresh()
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  async function accion(id: string, method: "PATCH" | "DELETE", body?: unknown) {
    if (method === "DELETE" && !confirm("¿Eliminar este aviso? Los inscritos ya no lo verán en el curso.")) return
    const r = await fetch(`/api/admin/cursos/${cursoId}/avisos/${id}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    if (r.ok) router.refresh()
    else setErr((await r.json().catch(() => ({}))).error ?? "No se pudo completar la acción.")
  }

  return (
    <section className="card acv" aria-labelledby="acv-t">
      <header className="acv-head">
        <span className="acv-head__ico"><Megaphone size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 id="acv-t">Avisos del curso</h2>
          <p>Publica reuniones de Zoom o Meet, cambios de horario o avisos importantes. Los ven los inscritos en la página del curso y les llegan a su bandeja de Mensajes.</p>
        </div>
        <span className="chip nodot info"><Users size={12} /> {inscritos} inscrito{inscritos !== 1 ? "s" : ""}</span>
        {!abierto && <button className="btn sm navy" onClick={() => setAbierto(true)}><Send size={13} /> Nuevo aviso</button>}
      </header>

      {ok && <div className="acv-ok" role="status"><CheckCircle2 size={16} /> {ok}<button className="xp-icon" onClick={() => setOk(null)} aria-label="Cerrar"><X size={13} /></button></div>}

      {abierto && (
        <form className="acv-form" onSubmit={publicar}>
          <div className="acv-tipos" role="radiogroup" aria-label="Tipo de aviso">
            {(Object.keys(TIPOS_AVISO) as TipoAviso[]).map(t => (
              <button key={t} type="button" role="radio" aria-checked={f.tipo === t} className={`acv-tipo ${TIPOS_AVISO[t].tono}`} onClick={() => elegirTipo(t)}>
                {ICONO[t]}<b>{TIPOS_AVISO[t].label}</b>
                <small>{t === "REUNION" ? "Zoom, Meet o Teams" : t === "IMPORTANTE" ? "Se destaca en rojo" : "Información general"}</small>
              </button>
            ))}
          </div>

          <div className="acv-grid">
            <label className="wide">Título
              <input className="input" value={f.titulo} onChange={e => setF({ ...f, titulo: e.target.value })} maxLength={160} placeholder={esReunion ? "Sesión en vivo · Módulo 2" : "Cambio de horario"} required />
            </label>
            <label className="wide">Mensaje para los inscritos
              <textarea className="input acv-ta" value={f.mensaje} onChange={e => setF({ ...f, mensaje: e.target.value })} maxLength={3000} rows={4}
                placeholder={esReunion ? "Revisaremos los ejercicios del módulo 2. Conéctate 5 minutos antes con cámara y micrófono." : "Escribe el aviso…"} required />
            </label>

            <label className="wide">Enlace {esReunion ? "de la reunión" : "(opcional)"}
              <div className="acv-link">
                <Link2 size={14} />
                <input className="input" type="url" inputMode="url" value={f.enlace} onChange={e => setF({ ...f, enlace: e.target.value })}
                  placeholder="https://zoom.us/j/… o https://meet.google.com/…" required={esReunion} />
                {plataforma && <span className="acv-plat" style={{ ["--p" as any]: PLATAFORMAS[plataforma].color }}>{PLATAFORMAS[plataforma].label}</span>}
              </div>
            </label>

            {(esReunion || f.fecha) && <>
              <label>Fecha<input className="input" type="date" value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} required={esReunion} /></label>
              <label>Hora (centro de México)<input className="input" type="time" value={f.hora} onChange={e => setF({ ...f, hora: e.target.value })} required={esReunion} /></label>
            </>}
            {esReunion && <>
              <label>Duración (min)<input className="input" type="number" min={5} max={600} step={5} value={f.duracionMin} onChange={e => setF({ ...f, duracionMin: e.target.value })} /></label>
              <label>ID de reunión<input className="input" value={f.idReunion} onChange={e => setF({ ...f, idReunion: e.target.value })} placeholder="Opcional · 812 3456 7890" /></label>
              <label>Código de acceso<input className="input" value={f.codigoAcceso} onChange={e => setF({ ...f, codigoAcceso: e.target.value })} placeholder="Opcional" /></label>
            </>}
          </div>

          <div className="acv-opts">
            <label><input type="checkbox" checked={f.notificar} onChange={e => setF({ ...f, notificar: e.target.checked })} /> Enviar a la bandeja de Mensajes de {inscritos === 1 ? "el inscrito" : `los ${inscritos} inscritos`}</label>
            <label><input type="checkbox" checked={f.fijado} onChange={e => setF({ ...f, fijado: e.target.checked })} /> Fijar arriba en el curso</label>
          </div>

          {err && <div className="xp-alert bad" role="alert">{err}</div>}

          <div className="acv-acts">
            {avisos.length > 0 && <button type="button" className="btn ghost" onClick={() => { setAbierto(false); setErr(null) }}>Cancelar</button>}
            <button className="btn navy" disabled={busy}><Send size={14} /> {busy ? "Publicando…" : "Publicar aviso"}</button>
          </div>
        </form>
      )}

      <ul className="acv-list">
        {avisos.map(a => {
          const tipo = (a.tipo in TIPOS_AVISO ? a.tipo : "AVISO") as TipoAviso
          const plat = a.plataforma ? PLATAFORMAS[a.plataforma as Plataforma] : null
          const pasada = a.fechaReunion && new Date(a.fechaReunion).getTime() + (a.duracionMin ?? 60) * 60000 < Date.now()
          return (
            <li key={a.id} className={`acv-item ${TIPOS_AVISO[tipo].tono}${pasada ? " is-past" : ""}`}>
              <span className="acv-item__ico">{ICONO[tipo]}</span>
              <div className="acv-item__body">
                <div className="acv-item__top">
                  <b>{a.titulo}</b>
                  {a.fijado && <span className="chip nodot gold-chip"><Pin size={10} /> Fijado</span>}
                  {pasada && <span className="chip nodot">Finalizada</span>}
                </div>
                <p>{a.mensaje}</p>
                <div className="acv-item__meta">
                  {a.fechaReunion && <span><CalendarClock size={12} /> {fmt(a.fechaReunion)}{a.duracionMin ? ` · ${a.duracionMin} min` : ""}</span>}
                  {a.enlace && <a href={a.enlace} target="_blank" rel="noopener noreferrer" style={{ color: plat?.color }}><ExternalLink size={12} /> {plat?.label ?? "Enlace"}</a>}
                  <span><Eye size={12} /> {a.lecturas} de {inscritos} lo vieron</span>
                  <span>Publicado {fmt(a.createdAt)}{a.autor ? ` · ${a.autor}` : ""}</span>
                </div>
              </div>
              <div className="xp-actions">
                <button className="xp-icon" title={a.fijado ? "Desfijar" : "Fijar arriba"} onClick={() => accion(a.id, "PATCH", { fijado: !a.fijado })}>{a.fijado ? <PinOff size={13} /> : <Pin size={13} />}</button>
                <button className="xp-icon bad" title="Eliminar aviso" onClick={() => accion(a.id, "DELETE")}><Trash2 size={13} /></button>
              </div>
            </li>
          )
        })}
        {!avisos.length && !abierto && <li className="acv-empty">Aún no hay avisos en este curso.</li>}
      </ul>
    </section>
  )
}
