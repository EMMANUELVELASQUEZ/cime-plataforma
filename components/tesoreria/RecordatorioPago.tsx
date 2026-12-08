"use client"

import { useState } from "react"
import { BellRing, Check, Loader2 } from "lucide-react"

/**
 * Acción de cobranza para un miembro con saldo abierto:
 * «Enviar recordatorio» le deja un mensaje en su bandeja de Mensajes del portal.
 */

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })

export default function RecordatorioPago({ usuarioId, correo, telefono, ultimo }: {
  usuarioId: string; correo: string; telefono?: string | null
  /** Último recordatorio enviado por el portal (ISO) o null. */
  ultimo: string | null
}) {
  const [estado, setEstado] = useState<"listo" | "enviando" | "enviado" | "error">("listo")
  const [ultimoEnvio, setUltimoEnvio] = useState(ultimo)
  const [aviso, setAviso] = useState("")

  async function enviar() {
    if (estado === "enviando") return
    setEstado("enviando"); setAviso("")
    try {
      const r = await fetch("/api/cobranza/recordatorio", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuarioId }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { setUltimoEnvio(j.enviadoEn); setEstado("enviado"); return }
      if (j.enviadoEn) setUltimoEnvio(j.enviadoEn)
      setAviso(j.error ?? "No se pudo enviar. Intenta de nuevo.")
      setEstado("error")
    } catch {
      setAviso("Sin conexión. Intenta de nuevo.")
      setEstado("error")
    }
  }


  return (
    <div className="rp">
      <span className={`rp-status${estado === "enviado" ? " ok" : estado === "error" ? " bad" : ""}`} aria-live="polite">
        {estado === "enviado" ? <><Check size={14} /> Recordatorio enviado a su bandeja de Mensajes</>
          : estado === "error" ? aviso
          : ultimoEnvio ? <>Último recordatorio: {fechaHora(ultimoEnvio)}</>
          : <>{correo}{telefono ? ` · ${telefono}` : ""}</>}
      </span>
      <div className="rp-actions">
        <button type="button" className={`btn sm navy rp-main${estado === "enviado" ? " done" : ""}`} onClick={enviar} disabled={estado === "enviando" || estado === "enviado"}>
          {estado === "enviando" ? <><Loader2 size={14} className="rp-spin" /> Enviando…</>
            : estado === "enviado" ? <><Check size={14} /> Enviado</>
            : <><BellRing size={14} /> Enviar recordatorio</>}
        </button>
      </div>
    </div>
  )
}
