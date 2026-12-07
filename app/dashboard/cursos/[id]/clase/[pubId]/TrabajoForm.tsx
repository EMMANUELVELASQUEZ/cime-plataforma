"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Send, Undo2, Save, Loader2, CheckCircle2, AlertTriangle, Paperclip, Link2, AlignLeft } from "lucide-react"
import { SelectorArchivos, EditorEnlaces, type ArchivoExistente, type EnlaceForm } from "@/components/aula/SelectorArchivos"

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt,.zip,.dwg"

export default function TrabajoForm({ cursoId, pubId, entregada, calificada, cerrada, vencida, inicial }: {
  cursoId: string; pubId: string; entregada: boolean; calificada: boolean; cerrada: boolean; vencida: boolean
  inicial: { texto: string; enlaces: EnlaceForm[]; archivos: ArchivoExistente[]; entregadaAt: string | null }
}) {
  const router = useRouter()
  const [texto, setTexto] = useState(inicial.texto)
  const [enlaces, setEnlaces] = useState<EnlaceForm[]>(inicial.enlaces)
  const [nuevos, setNuevos] = useState<File[]>([])
  const [quitados, setQuitados] = useState<string[]>([])
  const [verTexto, setVerTexto] = useState(!!inicial.texto)
  const [verEnlaces, setVerEnlaces] = useState(inicial.enlaces.length > 0)
  const [enviando, setEnviando] = useState<null | "guardar" | "entregar" | "anular">(null)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)

  const bloqueado = entregada || calificada || !!enviando
  const hayAlgo = inicial.archivos.filter(a => !quitados.includes(a.id)).length + nuevos.length + enlaces.length > 0 || texto.trim().length > 0
  const cambios = nuevos.length > 0 || quitados.length > 0 || texto !== inicial.texto || JSON.stringify(enlaces) !== JSON.stringify(inicial.enlaces)

  async function enviar(accion: "guardar" | "entregar" | "anular") {
    if (accion === "entregar" && vencida && !confirm("La fecha de entrega ya pasó. Tu trabajo quedará marcado como «entregado con retraso». ¿Entregar de todos modos?")) return
    setEnviando(accion); setMsg(null)
    const fd = new FormData()
    fd.set("accion", accion)
    if (accion !== "anular") {
      fd.set("texto", texto)
      fd.set("enlaces", JSON.stringify(enlaces))
      fd.set("quitarArchivos", JSON.stringify(quitados))
      nuevos.forEach(f => fd.append("archivos", f))
    }
    try {
      const r = await fetch(`/api/cursos/${cursoId}/aula/${pubId}`, { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      setNuevos([]); setQuitados([])
      setMsg({ ok: true, t: accion === "entregar" ? "¡Trabajo entregado! La coordinación ya puede revisarlo." : accion === "anular" ? "Entrega anulada. Puedes modificar tu trabajo y volver a entregarlo." : "Borrador guardado." })
      router.refresh()
    } catch (e: any) {
      setMsg({ ok: false, t: e?.message === "Failed to fetch" ? "Sin conexión. Inténtalo de nuevo." : e.message })
    } finally { setEnviando(null) }
  }

  return (
    <div className="au-form">
      {entregada && inicial.entregadaAt && (
        <p className="au-muted"><CheckCircle2 size={14} /> Entregado el {new Date(inicial.entregadaAt).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "America/Mexico_City" })}</p>
      )}

      <SelectorArchivos
        existentes={inicial.archivos} quitados={quitados} onQuitarExistente={id => setQuitados(q => [...q, id])}
        nuevos={nuevos} onNuevos={setNuevos} accept={ACCEPT} disabled={bloqueado}
        texto="Adjuntar archivos" ayuda="Word, PDF, Excel, PowerPoint, imágenes… hasta 10 MB c/u"
      />

      {(verEnlaces || (bloqueado && enlaces.length > 0)) && <EditorEnlaces enlaces={enlaces} onChange={setEnlaces} disabled={bloqueado} placeholder="https://… (Drive, OneDrive, YouTube)" />}
      {(verTexto || (bloqueado && texto)) && (
        bloqueado
          ? <div className="au-pub__txt sm">{texto}</div>
          : <textarea className="input" rows={4} value={texto} onChange={e => setTexto(e.target.value)} maxLength={8000} placeholder="Escribe tu respuesta o un comentario para la coordinación…" />
      )}
      {!bloqueado && (!verEnlaces || !verTexto) && (
        <div className="au-form__more">
          {!verEnlaces && <button type="button" className="btn sm ghost" onClick={() => setVerEnlaces(true)}><Link2 size={13} /> Agregar enlace</button>}
          {!verTexto && <button type="button" className="btn sm ghost" onClick={() => setVerTexto(true)}><AlignLeft size={13} /> Escribir respuesta</button>}
        </div>
      )}

      {msg && <div className={`rp-note ${msg.ok ? "ok" : "bad"}`} role="status">{msg.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}<span>{msg.t}</span></div>}

      {cerrada && !entregada ? (
        <div className="rp-note bad"><AlertTriangle size={15} /><span>El plazo terminó y esta tarea ya no acepta entregas.</span></div>
      ) : calificada ? null : entregada ? (
        <button type="button" className="btn ghost au-wide" onClick={() => enviar("anular")} disabled={!!enviando}>
          {enviando === "anular" ? <Loader2 size={15} className="rp-spin" /> : <Undo2 size={15} />} Anular entrega
        </button>
      ) : (
        <div className="au-form__acts">
          <button type="button" className="btn gold au-wide" onClick={() => enviar("entregar")} disabled={!!enviando || !hayAlgo}>
            {enviando === "entregar" ? <Loader2 size={15} className="rp-spin" /> : <Send size={15} />} {vencida ? "Entregar con retraso" : "Entregar"}
          </button>
          {cambios && (
            <button type="button" className="btn ghost au-wide" onClick={() => enviar("guardar")} disabled={!!enviando}>
              {enviando === "guardar" ? <Loader2 size={15} className="rp-spin" /> : <Save size={15} />} Guardar sin entregar
            </button>
          )}
          {!hayAlgo && <p className="au-muted"><Paperclip size={13} /> Adjunta un archivo, un enlace o escribe tu respuesta para poder entregar.</p>}
        </div>
      )}
    </div>
  )
}
