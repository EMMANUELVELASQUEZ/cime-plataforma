"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Send, Loader2, AlertTriangle } from "lucide-react"
import type { PreguntaPublica } from "@/lib/aula"

export default function ExamenForm({ cursoId, pubId, preguntas, puntos, tarde }: {
  cursoId: string; pubId: string; preguntas: PreguntaPublica[]; puntos: number; tarde: boolean
}) {
  const router = useRouter()
  const [resp, setResp] = useState<Record<string, number>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const contestadas = Object.keys(resp).length

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    const faltan = preguntas.length - contestadas
    const aviso = faltan > 0
      ? `Te faltan ${faltan} pregunta${faltan > 1 ? "s" : ""} por contestar; contarán como incorrectas. ¿Enviar de todos modos?`
      : "¿Enviar el examen? Solo tienes un intento y no podrás cambiar tus respuestas."
    if (!confirm(aviso)) return
    setEnviando(true); setError(null)
    const fd = new FormData()
    fd.set("accion", "entregar")
    fd.set("respuestas", JSON.stringify(resp))
    try {
      const r = await fetch(`/api/cursos/${cursoId}/aula/${pubId}`, { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo enviar el examen.")
      router.refresh()
    } catch (err: any) {
      setError(err?.message === "Failed to fetch" ? "Sin conexión. Tus respuestas siguen aquí; inténtalo de nuevo." : err.message)
      setEnviando(false)
    }
  }

  return (
    <form className="au-quiz-form" onSubmit={enviar}>
      <div className="au-quiz__bar">
        <span>{preguntas.length} preguntas · {puntos} puntos</span>
        <b>{contestadas}/{preguntas.length} contestadas</b>
      </div>
      <ol className="au-quiz">
        {preguntas.map((p, i) => (
          <li key={p.id} className={resp[p.id] !== undefined ? "on" : ""}>
            <fieldset disabled={enviando}>
              <legend className="au-quiz__q"><span>{i + 1}</span><p>{p.texto}</p><em>{p.puntos} pt{p.puntos !== 1 ? "s" : ""}</em></legend>
              <div className="au-quiz__ops">
                {p.opciones.map((o, j) => (
                  <label key={j} className={resp[p.id] === j ? "on" : ""}>
                    <input type="radio" name={p.id} checked={resp[p.id] === j} onChange={() => setResp(r => ({ ...r, [p.id]: j }))} />
                    <span className="au-quiz__l">{String.fromCharCode(65 + j)}</span>
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {tarde && <div className="rp-note"><AlertTriangle size={15} /><span>La fecha límite ya pasó; tu examen quedará registrado como entregado con retraso.</span></div>}
      {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
      <button type="submit" className="btn gold lg" disabled={enviando}>
        {enviando ? <><Loader2 size={16} className="rp-spin" /> Enviando…</> : <><Send size={16} /> Enviar examen</>}
      </button>
    </form>
  )
}
