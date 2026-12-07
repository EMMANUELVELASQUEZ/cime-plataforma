"use client"

import { useCallback, useEffect, useState } from "react"
import { Paperclip, Eye, Download, Check, X, Loader2, AlertTriangle } from "lucide-react"
import { leerMarca, REVISION_UI, type EstadoRevision } from "@/lib/comprobantes"

interface EstadoPago { id: string; folio: string; estado: string; revision: EstadoRevision | null; motivo: string | null; archivo: boolean }

/** Convierte las URL https en enlaces. */
function conEnlaces(texto: string, propio: boolean) {
  return texto.split(/(https:\/\/[^\s]+)/g).map((parte, i) =>
    /^https:\/\//.test(parte)
      ? <a key={i} href={parte} target="_blank" rel="noopener noreferrer" style={{ color: propio ? "#fff" : "var(--brand)", fontWeight: 600, textDecoration: "underline", wordBreak: "break-all" }}>{parte}</a>
      : parte,
  )
}

/**
 * Contenido de un mensaje del chat. Los comprobantes de pago enviados desde Pagos se
 * muestran como tarjeta (con estado en vivo y, para Administración/Tesorería, acciones
 * para confirmar o rechazar); el resto se muestra como texto con enlaces.
 */
export default function MensajeContenido({ contenido, propio, puedeRevisar = false, onCambio }: {
  contenido: string
  propio: boolean
  puedeRevisar?: boolean
  onCambio?: () => void
}) {
  const marca = leerMarca(contenido)
  if (!marca) return <span style={{ whiteSpace: "pre-wrap" }}>{conEnlaces(contenido, propio)}</span>
  return <TarjetaComprobante texto={marca.texto} pagoIds={marca.pagoIds} propio={propio} puedeRevisar={puedeRevisar} onCambio={onCambio} />
}

function TarjetaComprobante({ texto, pagoIds, propio, puedeRevisar, onCambio }: {
  texto: string; pagoIds: string[]; propio: boolean; puedeRevisar: boolean; onCambio?: () => void
}) {
  const [estados, setEstados] = useState<EstadoPago[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [rechazando, setRechazando] = useState(false)
  const [motivo, setMotivo] = useState("")
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/pagos/comprobante?ids=${encodeURIComponent(pagoIds.join(","))}`, { cache: "no-store" })
      if (r.ok) setEstados(await r.json())
    } catch {}
  }, [pagoIds])
  useEffect(() => { cargar() }, [cargar])

  const [titulo, ...resto] = texto.split("\n")
  const lineas = resto.filter(Boolean)
  const items = lineas.filter(l => l.startsWith("• "))
  const datos = lineas.filter(l => !l.startsWith("• ")).map(l => {
    const i = l.indexOf(": ")
    return i > 0 ? [l.slice(0, i), l.slice(i + 2)] as const : ["", l] as const
  })

  // Estado común de la tarjeta (si los pagos difieren, se toma el más «atrasado»)
  const revs = (estados ?? []).map(e => e.revision)
  const rev: EstadoRevision | null = !estados ? null
    : revs.includes("RECHAZADO") ? "RECHAZADO"
    : revs.includes("EN_REVISION") ? "EN_REVISION"
    : revs.length && revs.every(r => r === "CONFIRMADO") ? "CONFIRMADO" : null
  const archivoId = (estados ?? []).find(e => e.archivo)?.id ?? pagoIds[0]
  const vigente = rev === "EN_REVISION"
  const motivo0 = estados?.find(e => e.motivo)?.motivo

  async function revisar(accion: "confirmar" | "rechazar") {
    setBusy(true); setError(null)
    try {
      const r = await fetch("/api/pagos/comprobante/revision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pagoIds, accion, motivo }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar la revisión.")
      setRechazando(false); setMotivo("")
      await cargar(); onCambio?.()
    } catch (e: any) { setError(e.message) } finally { setBusy(false) }
  }

  return (
    <div className={`mc-card ${propio ? "propio" : ""}`}>
      <div className="mc-head">
        <span className="mc-ico"><Paperclip size={15} /></span>
        <b>{titulo.replace(/^📎\s*/, "")}</b>
        {rev && <span className={`chip nodot ${REVISION_UI[rev].tone}`}>{REVISION_UI[rev].label}</span>}
      </div>
      {items.length > 0 && (
        <ul className="mc-items">
          {items.map((l, i) => {
            const [folio, concepto, monto] = l.slice(2).split(" · ")
            return <li key={i}><span className="mono">{folio}</span><span>{concepto}</span><b className="mono">{monto}</b></li>
          })}
        </ul>
      )}
      <dl className="mc-datos">
        {datos.map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd className={k === "Acuse" || k.startsWith("Referencia") ? "mono" : undefined}>{v}</dd></div>)}
      </dl>
      {rev === "RECHAZADO" && motivo0 && <div className="mc-motivo"><AlertTriangle size={13} /> Motivo: {motivo0}</div>}

      <div className="mc-acts">
        <a className="btn sm" href={`/api/pagos/${archivoId}/comprobante`} target="_blank" rel="noopener noreferrer"><Eye size={14} /> Ver comprobante</a>
        <a className="btn sm ghost" href={`/api/pagos/${archivoId}/comprobante?descargar=1`}><Download size={14} /> Descargar</a>
        {puedeRevisar && vigente && !rechazando && (
          <>
            <button type="button" className="btn sm mc-ok" disabled={busy} onClick={() => confirm("¿Confirmar el pago? Se marcará como PAGADO y se avisará al colegiado.") && revisar("confirmar")}>
              {busy ? <Loader2 size={14} className="rp-spin" /> : <Check size={14} />} Confirmar pago
            </button>
            <button type="button" className="btn sm mc-bad" disabled={busy} onClick={() => { setRechazando(true); setError(null) }}><X size={14} /> Rechazar</button>
          </>
        )}
      </div>

      {puedeRevisar && rechazando && (
        <div className="mc-rechazo">
          <label htmlFor="mc-motivo">Motivo del rechazo (lo verá el colegiado)</label>
          <textarea id="mc-motivo" className="input" rows={2} value={motivo} maxLength={400} autoFocus
            placeholder="Ej. El importe no coincide con la referencia; el comprobante es ilegible…" onChange={e => setMotivo(e.target.value)} />
          <div className="mc-acts">
            <button type="button" className="btn sm ghost" onClick={() => setRechazando(false)} disabled={busy}>Cancelar</button>
            <button type="button" className="btn sm mc-bad" onClick={() => revisar("rechazar")} disabled={busy || motivo.trim().length < 5}>
              {busy ? <Loader2 size={14} className="rp-spin" /> : <X size={14} />} Rechazar comprobante
            </button>
          </div>
        </div>
      )}
      {error && <div className="mc-motivo" role="alert"><AlertTriangle size={13} /> {error}</div>}
    </div>
  )
}
