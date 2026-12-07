"use client"

import { useRef, useState } from "react"
import { UploadCloud, X, Link2, Plus } from "lucide-react"

export type ArchivoExistente = { id: string; nombre: string; bytes: number; tipo?: string }
export type EnlaceForm = { titulo: string; url: string }

const peso = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const ext = (n: string) => (n.split(".").pop() ?? "").toUpperCase()
export const MAX_MB = 10

/**
 * Lista de archivos (ya guardados + nuevos por subir) con zona para arrastrar y soltar.
 * Valida formato y tamaño en el navegador; el servidor vuelve a validar.
 */
export function SelectorArchivos({ existentes, quitados, onQuitarExistente, nuevos, onNuevos, accept, max = 6, disabled, texto = "Arrastra archivos aquí o haz clic para elegirlos", ayuda }: {
  existentes: ArchivoExistente[]
  quitados: string[]
  onQuitarExistente?: (id: string) => void
  nuevos: File[]
  onNuevos: (f: File[]) => void
  accept: string
  max?: number
  disabled?: boolean
  texto?: string
  ayuda?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [arrastre, setArrastre] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const vigentes = existentes.filter(a => !quitados.includes(a.id))
  const permitidas = accept.split(",").map(s => s.trim().replace(".", "").toLowerCase())

  function agregar(lista: FileList | null) {
    if (!lista) return
    setAviso(null)
    const ok: File[] = []
    for (const f of Array.from(lista)) {
      const e = ext(f.name).toLowerCase()
      if (!permitidas.includes(e)) { setAviso(`«${f.name}»: formato no permitido.`); continue }
      if (f.size > MAX_MB * 1048576) { setAviso(`«${f.name}» supera ${MAX_MB} MB.`); continue }
      if (nuevos.some(n => n.name === f.name && n.size === f.size)) continue
      ok.push(f)
    }
    const total = vigentes.length + nuevos.length + ok.length
    if (total > max) { setAviso(`Máximo ${max} archivos.`); ok.splice(Math.max(0, max - vigentes.length - nuevos.length)) }
    onNuevos([...nuevos, ...ok])
  }

  return (
    <div className="au-up">
      {(vigentes.length > 0 || nuevos.length > 0) && (
        <ul className="au-up__list">
          {vigentes.map(a => (
            <li key={a.id}>
              <span className="au-file__ext">{ext(a.nombre)}</span>
              <a href={`/api/aula/archivos/${a.id}`} target="_blank" rel="noopener noreferrer"><b>{a.nombre}</b><small>{peso(a.bytes)}</small></a>
              {onQuitarExistente && !disabled && <button type="button" className="au-x" onClick={() => onQuitarExistente(a.id)} aria-label={`Quitar ${a.nombre}`}><X size={14} /></button>}
            </li>
          ))}
          {nuevos.map((f, i) => (
            <li key={`${f.name}-${i}`} className="is-new">
              <span className="au-file__ext">{ext(f.name)}</span>
              <span><b>{f.name}</b><small>{peso(f.size)} · por subir</small></span>
              {!disabled && <button type="button" className="au-x" onClick={() => onNuevos(nuevos.filter((_, j) => j !== i))} aria-label={`Quitar ${f.name}`}><X size={14} /></button>}
            </li>
          ))}
        </ul>
      )}
      {!disabled && vigentes.length + nuevos.length < max && (
        <button
          type="button"
          className={`au-drop${arrastre ? " on" : ""}`}
          onClick={() => input.current?.click()}
          onDragOver={e => { e.preventDefault(); setArrastre(true) }}
          onDragLeave={() => setArrastre(false)}
          onDrop={e => { e.preventDefault(); setArrastre(false); agregar(e.dataTransfer.files) }}
        >
          <UploadCloud size={22} />
          <b>{texto}</b>
          <small>{ayuda ?? `${permitidas.map(p => p.toUpperCase()).join(", ")} · hasta ${MAX_MB} MB cada uno`}</small>
        </button>
      )}
      <input ref={input} type="file" multiple={max > 1} accept={accept} hidden onChange={e => { agregar(e.target.files); e.target.value = "" }} />
      {aviso && <p className="au-warn" role="alert">{aviso}</p>}
    </div>
  )
}

/** Editor de enlaces (título opcional + URL). */
export function EditorEnlaces({ enlaces, onChange, disabled, placeholder = "https://drive.google.com/…  ·  https://youtu.be/…", max = 10 }: {
  enlaces: EnlaceForm[]; onChange: (e: EnlaceForm[]) => void; disabled?: boolean; placeholder?: string; max?: number
}) {
  const [url, setUrl] = useState("")
  const [titulo, setTitulo] = useState("")
  const [err, setErr] = useState<string | null>(null)
  function agregar() {
    setErr(null)
    let u: URL
    try { u = new URL(url.trim().match(/^https?:\/\//i) ? url.trim() : `https://${url.trim()}`) } catch { setErr("Escribe un enlace válido."); return }
    onChange([...enlaces, { titulo: titulo.trim() || u.hostname.replace(/^www\./, ""), url: u.toString() }])
    setUrl(""); setTitulo("")
  }
  return (
    <div className="au-links">
      {enlaces.length > 0 && (
        <ul className="au-up__list">
          {enlaces.map((e, i) => (
            <li key={i}>
              <span className="au-file__ext"><Link2 size={14} /></span>
              <a href={e.url} target="_blank" rel="noopener noreferrer"><b>{e.titulo}</b><small>{e.url}</small></a>
              {!disabled && <button type="button" className="au-x" onClick={() => onChange(enlaces.filter((_, j) => j !== i))} aria-label="Quitar enlace"><X size={14} /></button>}
            </li>
          ))}
        </ul>
      )}
      {!disabled && enlaces.length < max && (
        <div className="au-links__add">
          <input className="input" value={url} onChange={e => setUrl(e.target.value)} placeholder={placeholder}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (url.trim()) agregar() } }} />
          <input className="input" value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Título (opcional)"
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (url.trim()) agregar() } }} />
          <button type="button" className="btn ghost" onClick={agregar} disabled={!url.trim()}><Plus size={14} /> Agregar</button>
        </div>
      )}
      {err && <p className="au-warn" role="alert">{err}</p>}
    </div>
  )
}
