"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Inbox, Eye, Check, X, Loader2, AlertTriangle } from "lucide-react"
import { dinero, fechaLarga } from "@/lib/comprobantes"

export interface EnvioPorRevisar {
  acuse: string
  enviadoAt: string
  fechaPago: string
  metodo: string
  referenciaBancaria: string | null
  nota: string | null
  archivo: string
  miembro: string
  clave: string
  pagos: { id: string; folio: string; concepto: string; monto: number }[]
}

/** Bandeja de comprobantes enviados por colegiados que esperan confirmación de Tesorería. */
export default function ComprobantesPorRevisar({ envios }: { envios: EnvioPorRevisar[] }) {
  if (!envios.length) return null
  return (
    <section className="card cpr" aria-labelledby="cpr-t">
      <div className="cpr-head">
        <Inbox size={17} />
        <h2 id="cpr-t">Comprobantes por revisar</h2>
        <span className="chip nodot info">{envios.length}</span>
        <small>Enviados por colegiados desde la plataforma. Al confirmar, el pago pasa a <b>Pagado</b> y se avisa al colegiado.</small>
      </div>
      <div className="cpr-list">
        {envios.map(e => <Envio key={e.acuse + e.pagos[0].id} e={e} />)}
      </div>
    </section>
  )
}

function Envio({ e }: { e: EnvioPorRevisar }) {
  const router = useRouter()
  const [busy, setBusy] = useState<"confirmar" | "rechazar" | null>(null)
  const [rechazo, setRechazo] = useState(false)
  const [motivo, setMotivo] = useState("")
  const [error, setError] = useState<string | null>(null)
  const total = e.pagos.reduce((s, p) => s + p.monto, 0)

  async function revisar(accion: "confirmar" | "rechazar") {
    if (accion === "confirmar" && !confirm(`¿Confirmar ${dinero(total)} de ${e.miembro}? El pago quedará como PAGADO.`)) return
    setBusy(accion); setError(null)
    try {
      const r = await fetch("/api/pagos/comprobante/revision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pagoIds: e.pagos.map(p => p.id), accion, motivo }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar la revisión.")
      router.refresh()
    } catch (err: any) { setError(err.message); setBusy(null) }
  }

  return (
    <article className="cpr-item">
      <div className="cpr-main">
        <div className="cpr-who"><b>{e.miembro}</b><small>{e.clave}</small></div>
        <ul className="cpr-pagos">
          {e.pagos.map(p => <li key={p.id}><span className="mono">{p.folio}</span> {p.concepto} <b className="mono">{dinero(p.monto)}</b></li>)}
        </ul>
        <div className="cpr-meta">
          <span>Pagó el <b>{fechaLarga(e.fechaPago)}</b> · {e.metodo}</span>
          {e.referenciaBancaria && <span>Ref. <b className="mono">{e.referenciaBancaria}</b></span>}
          <span>Enviado {new Date(e.enviadoAt).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" })}</span>
          <span className="mono">{e.acuse}</span>
        </div>
        {e.nota && <p className="cpr-nota">“{e.nota}”</p>}
        {rechazo && (
          <div className="mc-rechazo">
            <label htmlFor={`m-${e.acuse}`}>Motivo del rechazo (lo verá el colegiado en Mensajes)</label>
            <textarea id={`m-${e.acuse}`} className="input" rows={2} maxLength={400} autoFocus value={motivo} onChange={x => setMotivo(x.target.value)}
              placeholder="Ej. El importe del comprobante no coincide con el adeudo." />
          </div>
        )}
        {error && <div className="mc-motivo" role="alert"><AlertTriangle size={13} /> {error}</div>}
      </div>
      <div className="cpr-side">
        <b className="cpr-total mono">{dinero(total)}</b>
        <a className="btn sm" href={`/api/pagos/${e.pagos[0].id}/comprobante`} target="_blank" rel="noopener noreferrer"><Eye size={14} /> Ver comprobante</a>
        {!rechazo ? (
          <>
            <button className="btn sm mc-ok" disabled={!!busy} onClick={() => revisar("confirmar")}>{busy === "confirmar" ? <Loader2 size={14} className="rp-spin" /> : <Check size={14} />} Confirmar pago</button>
            <button className="btn sm mc-bad" disabled={!!busy} onClick={() => { setRechazo(true); setError(null) }}><X size={14} /> Rechazar</button>
          </>
        ) : (
          <>
            <button className="btn sm mc-bad" disabled={!!busy || motivo.trim().length < 5} onClick={() => revisar("rechazar")}>{busy === "rechazar" ? <Loader2 size={14} className="rp-spin" /> : <X size={14} />} Enviar rechazo</button>
            <button className="btn sm ghost" disabled={!!busy} onClick={() => setRechazo(false)}>Cancelar</button>
          </>
        )}
      </div>
    </article>
  )
}
