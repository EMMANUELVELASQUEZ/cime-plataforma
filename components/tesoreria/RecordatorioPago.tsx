"use client"

import { useState } from "react"
import { BellRing, Check, Loader2, Mail, MessageCircle } from "lucide-react"

/**
 * Acciones de cobranza para un miembro con saldo abierto:
 * - «Enviar recordatorio»: mensaje dentro del portal (le llega a su bandeja de Mensajes).
 * - Gmail y WhatsApp: abren el mensaje ya redactado en el navegador.
 */

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })

function telWhatsApp(tel?: string | null) {
  const d = (tel ?? "").replace(/\D/g, "")
  if (d.length === 10) return `52${d}`
  if (d.length === 12 && d.startsWith("52")) return d
  if (d.length === 13 && d.startsWith("521")) return d
  return null
}

export default function RecordatorioPago({ usuarioId, nombre, correo, telefono, total, ultimo }: {
  usuarioId: string; nombre: string; correo: string; telefono?: string | null
  /** Total adeudado ya formateado. */
  total: string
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

  const texto =
    `Estimado(a) ${nombre}:\n\nLe recordamos que tiene pagos pendientes con el Colegio de Ingenieros Mecánicos y Electricistas de Veracruz por un total de ${total}.\n\n` +
    `Puede consultar el detalle y subir su comprobante en la sección de Pagos del portal.\n\nAtentamente,\nTesorería · CIME Veracruz`
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(correo)}&su=${encodeURIComponent("Recordatorio de pago pendiente · CIME Veracruz")}&body=${encodeURIComponent(texto)}`
  const wa = telWhatsApp(telefono)

  return (
    <div className="rp">
      <span className={`rp-status${estado === "enviado" ? " ok" : estado === "error" ? " bad" : ""}`} aria-live="polite">
        {estado === "enviado" ? <><Check size={14} /> Recordatorio enviado a su bandeja de Mensajes</>
          : estado === "error" ? aviso
          : ultimoEnvio ? <>Último recordatorio: {fechaHora(ultimoEnvio)}</>
          : <>{correo}{telefono ? ` · ${telefono}` : ""}</>}
      </span>
      <div className="rp-actions">
        <a className="rp-ghost" href={gmail} target="_blank" rel="noopener noreferrer" title="Redactar en Gmail" aria-label={`Escribir correo a ${nombre} en Gmail`}>
          <Mail size={15} /><span>Gmail</span>
        </a>
        {wa && (
          <a className="rp-ghost wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" title="Enviar por WhatsApp" aria-label={`Enviar WhatsApp a ${nombre}`}>
            <MessageCircle size={15} /><span>WhatsApp</span>
          </a>
        )}
        <button type="button" className={`btn sm navy rp-main${estado === "enviado" ? " done" : ""}`} onClick={enviar} disabled={estado === "enviando" || estado === "enviado"}>
          {estado === "enviando" ? <><Loader2 size={14} className="rp-spin" /> Enviando…</>
            : estado === "enviado" ? <><Check size={14} /> Enviado</>
            : <><BellRing size={14} /> Enviar recordatorio</>}
        </button>
      </div>
    </div>
  )
}
