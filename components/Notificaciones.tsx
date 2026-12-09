"use client"

import { useEffect, useRef, useState } from "react"
import { EVENTO_NOTIFICACION, type TipoNotificacion } from "@/lib/peticion"

type Nota = { id: number; texto: string; tipo: TipoNotificacion }

/** Avisos flotantes (esquina inferior) para errores y confirmaciones de toda la plataforma. */
export default function Notificaciones() {
  const [notas, setNotas] = useState<Nota[]>([])
  const sig = useRef(0)
  useEffect(() => {
    const h = (e: Event) => {
      const { texto, tipo } = (e as CustomEvent).detail as { texto: string; tipo: TipoNotificacion }
      const id = ++sig.current
      setNotas(p => [...p.filter(n => n.texto !== texto), { id, texto, tipo }].slice(-3))
      setTimeout(() => setNotas(p => p.filter(n => n.id !== id)), tipo === "error" ? 7000 : 3500)
    }
    window.addEventListener(EVENTO_NOTIFICACION, h)
    return () => window.removeEventListener(EVENTO_NOTIFICACION, h)
  }, [])
  if (!notas.length) return null
  return (
    <div className="ntf" role="status" aria-live="polite">
      {notas.map(n => (
        <div key={n.id} className={`ntf__it ntf__it--${n.tipo}`}>
          <span className="ntf__ic" aria-hidden>{n.tipo === "error" ? "!" : "✓"}</span>
          <span className="ntf__tx">{n.texto}</span>
          <button type="button" className="ntf__x" aria-label="Cerrar aviso" title="Cerrar" onClick={() => setNotas(p => p.filter(x => x.id !== n.id))}>×</button>
        </div>
      ))}
    </div>
  )
}
