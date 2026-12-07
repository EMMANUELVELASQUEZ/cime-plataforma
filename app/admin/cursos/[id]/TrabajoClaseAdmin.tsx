"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Plus, BookOpen, PlayCircle, ClipboardList, ListChecks, Pencil, Trash2, X, Loader2, AlertTriangle, ChevronRight,
  CheckCircle2, Circle, GripVertical, CalendarClock, Paperclip, Link2, Users,
} from "lucide-react"
import { SelectorArchivos, EditorEnlaces, type ArchivoExistente, type EnlaceForm } from "@/components/aula/SelectorArchivos"

type Tipo = "MATERIAL" | "GRABACION" | "TAREA" | "EXAMEN"
type Pregunta = { id: string; texto: string; opciones: string[]; correcta: number; puntos: number }

export type PubAdmin = {
  id: string; tipo: Tipo; titulo: string; instrucciones: string | null; tema: string | null; puntos: number | null
  fechaEntrega: string | null; aceptaTardias: boolean; createdAt: string
  enlaces: EnlaceForm[]; preguntas: Pregunta[]; archivos: ArchivoExistente[]
  entregadas: number; porCalificar: number
}

const TIPOS: Record<Tipo, { label: string; color: string; icon: React.ElementType; ayuda: string; evaluable: boolean }> = {
  MATERIAL:  { label: "Material",           color: "#1549B8", icon: BookOpen,      evaluable: false, ayuda: "Presentaciones, lecturas, normas o enlaces de consulta." },
  GRABACION: { label: "Grabación de clase", color: "#C2410C", icon: PlayCircle,    evaluable: false, ayuda: "Pega el enlace de la grabación de Meet (Drive) o de YouTube; se reproduce dentro de la plataforma." },
  TAREA:     { label: "Tarea",              color: "#0F766E", icon: ClipboardList, evaluable: true,  ayuda: "Los participantes entregan archivos (Word, PDF, imágenes…), enlaces o texto y tú la calificas." },
  EXAMEN:    { label: "Examen",             color: "#7C3AED", icon: ListChecks,    evaluable: true,  ayuda: "Opción múltiple con calificación automática al enviarlo. Un solo intento por participante." },
}
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt,.zip,.dwg"
const fecha = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })
const aLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - 6 * 3600_000).toISOString().slice(0, 16) : "")

export default function TrabajoClaseAdmin({ cursoId, pubs, inscritos }: { cursoId: string; pubs: PubAdmin[]; inscritos: number }) {
  const router = useRouter()
  const [editor, setEditor] = useState<{ tipo: Tipo; pub?: PubAdmin } | null>(null)
  const [menu, setMenu] = useState(false)
  const [borrando, setBorrando] = useState<string | null>(null)
  const temas = useMemo(() => Array.from(new Set(pubs.map(p => p.tema).filter(Boolean))) as string[], [pubs])

  const grupos = new Map<string, PubAdmin[]>()
  for (const p of pubs) { const k = p.tema || ""; grupos.set(k, [...(grupos.get(k) ?? []), p]) }
  const orden = Array.from(grupos.keys()).sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0))

  async function borrar(p: PubAdmin) {
    const extra = TIPOS[p.tipo].evaluable && p.entregadas ? `\n\nSe eliminarán también ${p.entregadas} entrega(s) de los participantes y sus calificaciones.` : ""
    if (!confirm(`¿Eliminar «${p.titulo}»?${extra}`)) return
    setBorrando(p.id)
    const r = await fetch(`/api/admin/aula/publicaciones/${p.id}`, { method: "DELETE" })
    setBorrando(null)
    if (!r.ok) { alert("No se pudo eliminar."); return }
    router.refresh()
  }

  return (
    <section className="au-admin">
      <div className="au-admin__bar">
        <div>
          <h2>Trabajo de clase</h2>
          <p>Publica las grabaciones de Meet, materiales, tareas y exámenes. Los {inscritos} participantes los verán al instante en su curso.</p>
        </div>
        <div className="au-create">
          <button type="button" className="btn gold" onClick={() => setMenu(m => !m)} aria-expanded={menu}><Plus size={16} /> Crear</button>
          {menu && (
            <div className="au-create__menu" role="menu">
              {(Object.keys(TIPOS) as Tipo[]).map(t => {
                const T = TIPOS[t]
                return (
                  <button key={t} type="button" role="menuitem" onClick={() => { setMenu(false); setEditor({ tipo: t }) }} style={{ ["--t" as any]: T.color }}>
                    <span className="au-item__ico"><T.icon size={17} /></span>
                    <span><b>{T.label}</b><small>{T.ayuda}</small></span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {!pubs.length && (
        <div className="card cu-empty">
          <ClipboardList size={30} />
          <p>Aún no hay nada publicado. Usa <b>Crear</b> para subir la grabación de la primera clase, un material o asignar una tarea.</p>
        </div>
      )}

      {orden.map(tema => (
        <section key={tema || "_"} className="au-tema">
          {tema && <h3 className="au-tema__h">{tema}</h3>}
          <ul className="au-list">
            {grupos.get(tema)!.map(p => {
              const T = TIPOS[p.tipo]
              return (
                <li key={p.id} className="au-item au-item--admin" style={{ ["--t" as any]: T.color }}>
                  <span className="au-item__ico"><T.icon size={18} /></span>
                  <span className="au-item__txt">
                    <b>{p.titulo}</b>
                    <small>
                      {T.label} · Publicado {fecha(p.createdAt)}
                      {p.fechaEntrega && <> · <CalendarClock size={11} /> Entrega {fecha(p.fechaEntrega)}</>}
                      {p.archivos.length > 0 && <> · <Paperclip size={11} /> {p.archivos.length}</>}
                      {p.enlaces.length > 0 && <> · <Link2 size={11} /> {p.enlaces.length}</>}
                      {p.tipo === "EXAMEN" && <> · {p.preguntas.length} preguntas</>}
                    </small>
                  </span>
                  {T.evaluable && (
                    <Link href={`/admin/cursos/${cursoId}?vista=trabajo&pub=${p.id}`} className="au-counts" title="Revisar entregas">
                      <span><b>{p.entregadas}</b><small>Entregados</small></span>
                      <span><b>{Math.max(0, inscritos - p.entregadas)}</b><small>Asignados</small></span>
                      {p.porCalificar > 0 && <span className="warn"><b>{p.porCalificar}</b><small>Por calificar</small></span>}
                      <ChevronRight size={15} />
                    </Link>
                  )}
                  <span className="au-item__acts">
                    <button type="button" className="hp-ico" title="Editar" onClick={() => setEditor({ tipo: p.tipo, pub: p })}><Pencil size={15} /></button>
                    <button type="button" className="hp-ico bad" title="Eliminar" onClick={() => borrar(p)} disabled={borrando === p.id}>
                      {borrando === p.id ? <Loader2 size={15} className="rp-spin" /> : <Trash2 size={15} />}
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {editor && (
        <EditorPublicacion
          cursoId={cursoId} tipo={editor.tipo} pub={editor.pub} temas={temas}
          onCerrar={() => setEditor(null)}
          onGuardado={() => { setEditor(null); router.refresh() }}
        />
      )}
    </section>
  )
}

/* ── Editor (alta y edición) ─────────────────────────────────────────── */

const nuevaPregunta = (): Pregunta => ({ id: `p${Math.random().toString(36).slice(2, 9)}`, texto: "", opciones: ["", ""], correcta: -1, puntos: 10 })

function EditorPublicacion({ cursoId, tipo, pub, temas, onCerrar, onGuardado }: {
  cursoId: string; tipo: Tipo; pub?: PubAdmin; temas: string[]; onCerrar: () => void; onGuardado: () => void
}) {
  const T = TIPOS[tipo]
  const [titulo, setTitulo] = useState(pub?.titulo ?? "")
  const [instrucciones, setInstrucciones] = useState(pub?.instrucciones ?? "")
  const [tema, setTema] = useState(pub?.tema ?? "")
  const [puntos, setPuntos] = useState(pub?.puntos ? String(pub.puntos) : tipo === "TAREA" ? "100" : "")
  const [fechaEntrega, setFechaEntrega] = useState(aLocal(pub?.fechaEntrega ?? null))
  const [aceptaTardias, setAceptaTardias] = useState(pub?.aceptaTardias ?? true)
  const [enlaces, setEnlaces] = useState<EnlaceForm[]>(pub?.enlaces ?? [])
  const [nuevos, setNuevos] = useState<File[]>([])
  const [quitados, setQuitados] = useState<string[]>([])
  const [preguntas, setPreguntas] = useState<Pregunta[]>(pub?.preguntas?.length ? pub.preguntas : tipo === "EXAMEN" ? [nuevaPregunta()] : [])
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape" && !enviando) onCerrar() }
    document.addEventListener("keydown", h)
    const o = document.body.style.overflow; document.body.style.overflow = "hidden"
    return () => { document.removeEventListener("keydown", h); document.body.style.overflow = o }
  }, [enviando, onCerrar])

  const totalPuntos = preguntas.reduce((s, p) => s + (Number(p.puntos) || 0), 0)
  const setP = (i: number, cambio: Partial<Pregunta>) => setPreguntas(ps => ps.map((p, j) => (j === i ? { ...p, ...cambio } : p)))

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (titulo.trim().length < 3) return setError("Escribe un título.")
    if (tipo === "GRABACION" && !enlaces.length) return setError("Agrega el enlace de la grabación.")
    if (tipo === "EXAMEN") {
      for (let i = 0; i < preguntas.length; i++) { const p = preguntas[i]
        if (!p.texto.trim()) return setError(`La pregunta ${i + 1} no tiene enunciado.`)
        if (p.opciones.filter(o => o.trim()).length < 2) return setError(`La pregunta ${i + 1} necesita al menos 2 opciones.`)
        if (p.correcta < 0 || !p.opciones[p.correcta]?.trim()) return setError(`Marca la respuesta correcta de la pregunta ${i + 1}.`)
      }
    }
    setEnviando(true)
    const fd = new FormData()
    fd.set("tipo", tipo)
    fd.set("titulo", titulo.trim())
    fd.set("instrucciones", instrucciones)
    fd.set("tema", tema.trim())
    fd.set("enlaces", JSON.stringify(enlaces))
    if (T.evaluable) { fd.set("fechaEntrega", fechaEntrega); fd.set("aceptaTardias", aceptaTardias ? "1" : "0") }
    if (tipo === "TAREA") fd.set("puntos", puntos)
    if (tipo === "EXAMEN") {
      // Se descartan opciones vacías conservando cuál es la correcta
      fd.set("preguntas", JSON.stringify(preguntas.map(p => {
        const ops = p.opciones.map((o, j) => ({ o: o.trim(), j })).filter(x => x.o)
        return { id: p.id, texto: p.texto.trim(), opciones: ops.map(x => x.o), correcta: ops.findIndex(x => x.j === p.correcta), puntos: Number(p.puntos) || 1 }
      })))
    }
    fd.set("quitarArchivos", JSON.stringify(quitados))
    nuevos.forEach(f => fd.append("archivos", f))
    try {
      const r = await fetch(pub ? `/api/admin/aula/publicaciones/${pub.id}` : `/api/admin/cursos/${cursoId}/aula`, { method: pub ? "PATCH" : "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      onGuardado()
    } catch (err: any) {
      setError(err?.message === "Failed to fetch" ? "Sin conexión. Inténtalo de nuevo." : err.message)
      setEnviando(false)
    }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal au-editor" role="dialog" aria-modal="true" aria-labelledby="au-ed-t" style={{ ["--t" as any]: T.color }}>
        <header className="rp-head">
          <span className="rp-head__ico"><T.icon size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Trabajo de clase</span>
            <h2 id="au-ed-t" className="rp-ref" style={{ fontFamily: "inherit" }}>{pub ? `Editar ${T.label.toLowerCase()}` : `Nueva ${T.label.toLowerCase()}`.replace("Nueva material", "Nuevo material").replace("Nueva examen", "Nuevo examen")}</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>

        <form className="rp-body" onSubmit={guardar} noValidate>
          <p className="au-muted" style={{ margin: 0 }}>{T.ayuda}</p>
          <label className="rp-field">
            <span className="rp-label">Título</span>
            <input className="input" value={titulo} onChange={e => setTitulo(e.target.value)} maxLength={200} autoFocus disabled={enviando}
              placeholder={{ MATERIAL: "Ej. Presentación · NOM-001-SEDE-2012", GRABACION: "Ej. Clase 3 · Sistemas de puesta a tierra", TAREA: "Ej. Cálculo de conductores de un tablero", EXAMEN: "Ej. Examen del módulo 1" }[tipo]} />
          </label>
          <label className="rp-field">
            <span className="rp-label">{tipo === "EXAMEN" ? "Indicaciones" : "Instrucciones"} <i>opcional</i></span>
            <textarea className="input" rows={4} value={instrucciones} onChange={e => setInstrucciones(e.target.value)} maxLength={8000} disabled={enviando}
              placeholder={tipo === "TAREA" ? "Describe qué deben entregar, el formato y los criterios de evaluación…" : "Texto que verán los participantes…"} />
          </label>

          <div className="rp-grid">
            <label className="rp-field">
              <span className="rp-label">Tema <i>opcional</i></span>
              <input className="input" value={tema} onChange={e => setTema(e.target.value)} maxLength={80} list="au-temas" disabled={enviando} placeholder="Ej. Unidad 1 · Fundamentos" />
              <datalist id="au-temas">{temas.map(t => <option key={t} value={t} />)}</datalist>
            </label>
            {tipo === "TAREA" && (
              <label className="rp-field">
                <span className="rp-label">Puntos</span>
                <input className="input mono" inputMode="numeric" value={puntos} onChange={e => setPuntos(e.target.value.replace(/\D/g, ""))} disabled={enviando} placeholder="100" />
              </label>
            )}
            {tipo === "EXAMEN" && (
              <div className="rp-field">
                <span className="rp-label">Puntos totales</span>
                <div className="input mono au-readonly">{totalPuntos}</div>
              </div>
            )}
            {T.evaluable && (
              <label className="rp-field">
                <span className="rp-label">Fecha de entrega <i>opcional</i></span>
                <input className="input" type="datetime-local" value={fechaEntrega} onChange={e => setFechaEntrega(e.target.value)} disabled={enviando} />
              </label>
            )}
            {T.evaluable && fechaEntrega && (
              <label className="rp-check" style={{ gridTemplateColumns: "auto 1fr", alignSelf: "end" }}>
                <input type="checkbox" checked={aceptaTardias} onChange={e => setAceptaTardias(e.target.checked)} disabled={enviando} />
                <span className="rp-check__txt"><b>Aceptar entregas tardías</b><small>Se marcan «con retraso»</small></span>
              </label>
            )}
          </div>

          {tipo === "EXAMEN" && (
            <fieldset className="rp-field au-qb">
              <legend>Preguntas · {preguntas.length}</legend>
              {preguntas.map((p, i) => (
                <div key={p.id} className="au-qb__q">
                  <div className="au-qb__head">
                    <span className="au-qb__n"><GripVertical size={13} /> {i + 1}</span>
                    <textarea className="input" rows={2} value={p.texto} onChange={e => setP(i, { texto: e.target.value })} placeholder="Escribe la pregunta…" disabled={enviando} />
                    <label className="au-qb__pts"><input className="input mono" inputMode="numeric" value={p.puntos} onChange={e => setP(i, { puntos: Number(e.target.value.replace(/\D/g, "")) || 0 })} disabled={enviando} /><small>pts</small></label>
                    <button type="button" className="hp-ico bad" title="Quitar pregunta" onClick={() => setPreguntas(ps => ps.filter((_, j) => j !== i))} disabled={enviando || preguntas.length === 1}><Trash2 size={14} /></button>
                  </div>
                  <div className="au-qb__ops">
                    {p.opciones.map((o, j) => (
                      <div key={j} className={`au-qb__op${p.correcta === j ? " ok" : ""}`}>
                        <button type="button" className="au-qb__mark" onClick={() => setP(i, { correcta: j })} title="Marcar como respuesta correcta" aria-pressed={p.correcta === j} disabled={enviando}>
                          {p.correcta === j ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                        </button>
                        <input className="input" value={o} onChange={e => setP(i, { opciones: p.opciones.map((x, k) => (k === j ? e.target.value : x)) })} placeholder={`Opción ${String.fromCharCode(65 + j)}`} disabled={enviando} />
                        {p.opciones.length > 2 && (
                          <button type="button" className="au-x" onClick={() => setP(i, { opciones: p.opciones.filter((_, k) => k !== j), correcta: p.correcta === j ? -1 : p.correcta > j ? p.correcta - 1 : p.correcta })} aria-label="Quitar opción" disabled={enviando}><X size={13} /></button>
                        )}
                      </div>
                    ))}
                    {p.opciones.length < 8 && <button type="button" className="btn sm ghost" onClick={() => setP(i, { opciones: [...p.opciones, ""] })} disabled={enviando}><Plus size={13} /> Opción</button>}
                    {p.correcta < 0 && <small className="au-warn">Haz clic en el círculo de la respuesta correcta.</small>}
                  </div>
                </div>
              ))}
              <button type="button" className="btn ghost" onClick={() => setPreguntas(ps => [...ps, nuevaPregunta()])} disabled={enviando || preguntas.length >= 100}><Plus size={14} /> Agregar pregunta</button>
            </fieldset>
          )}

          <fieldset className="rp-field">
            <legend>{tipo === "GRABACION" ? "Enlace de la grabación" : "Enlaces"} {tipo !== "GRABACION" && <i style={{ fontStyle: "normal", fontWeight: 500, textTransform: "none", letterSpacing: 0 }}>· opcional</i>}</legend>
            <EditorEnlaces enlaces={enlaces} onChange={setEnlaces} disabled={enviando}
              placeholder={tipo === "GRABACION" ? "https://drive.google.com/file/d/…  (grabación de Meet)" : "https://…"} />
            {tipo === "GRABACION" && <small className="au-muted">Las grabaciones de Meet se guardan en Google Drive. Compártela como «Cualquier persona con el enlace» para que los participantes puedan verla.</small>}
          </fieldset>

          <fieldset className="rp-field">
            <legend>Archivos <i style={{ fontStyle: "normal", fontWeight: 500, textTransform: "none", letterSpacing: 0 }}>· opcional</i></legend>
            <SelectorArchivos existentes={pub?.archivos ?? []} quitados={quitados} onQuitarExistente={id => setQuitados(q => [...q, id])}
              nuevos={nuevos} onNuevos={setNuevos} accept={ACCEPT} max={12} disabled={enviando}
              texto="Adjuntar Word, PDF, presentaciones…" />
          </fieldset>

          {pub && T.evaluable && pub.entregadas > 0 && (
            <div className="rp-note"><Users size={15} /><span>{pub.entregadas} participante(s) ya entregaron.{tipo === "EXAMEN" ? " Si cambias las respuestas correctas, sus calificaciones se recalculan automáticamente." : ""}</span></div>
          )}
          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}

          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> {nuevos.length ? "Subiendo…" : "Guardando…"}</> : pub ? "Guardar cambios" : tipo === "TAREA" || tipo === "EXAMEN" ? "Asignar" : "Publicar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
