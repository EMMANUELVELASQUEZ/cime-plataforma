"use client"

import { useEffect, useMemo, useState } from "react"
import { Wallet, X, Loader2, AlertTriangle, ArrowRight } from "lucide-react"
import type { Fila, PeritoHoja } from "./HojaPeritos"

const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const SIN = "__sin__"

/**
 * Captura de un pago de perito: crea el movimiento en su historial y, si se elige,
 * lo abona al concepto pendiente (curso, refrendo…) de su hoja de pagos y adeudos.
 */
export default function RegistrarPago({ peritos, peritoId, onCerrar, onRegistrado }: {
  peritos: PeritoHoja[]
  peritoId: string | null
  onCerrar: () => void
  onRegistrado: (peritoId: string, movimiento: Fila, adeudo: Fila | null) => void
}) {
  const [perito, setPerito] = useState(peritoId ?? "")
  const [adeudoId, setAdeudoId] = useState(SIN)
  const [fecha, setFecha] = useState(hoyMx())
  const [concepto, setConcepto] = useState("")
  const [importe, setImporte] = useState("")
  const [conIva, setConIva] = useState(false)
  const [suma, setSuma] = useState(true)
  const [obs, setObs] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const p = peritos.find(x => x.id === perito) ?? null
  const pendientes = useMemo(() => (p?.filas.adeudos ?? []).filter(a => Number(a.saldo) > 0), [p])
  const adeudo = pendientes.find(a => a.id === adeudoId) ?? null

  const sub = Number(importe.replace(/[$,\s]/g, ""))
  const subOk = Number.isFinite(sub) && sub > 0
  const iva = conIva && subOk ? Math.round(sub * 0.16 * 100) / 100 : 0
  const total = subOk ? Math.round((sub + iva) * 100) / 100 : 0

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape" && !enviando) onCerrar() }
    document.addEventListener("keydown", h)
    const o = document.body.style.overflow; document.body.style.overflow = "hidden"
    return () => { document.removeEventListener("keydown", h); document.body.style.overflow = o }
  }, [enviando, onCerrar])

  function elegirAdeudo(id: string) {
    setAdeudoId(id)
    const a = pendientes.find(x => x.id === id)
    if (a) { setConcepto(`Pago · ${a.concepto}`); setImporte(String(a.saldo)) }
  }

  async function registrar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!p) return setError("Selecciona al perito.")
    if (!subOk) return setError("Escribe un importe mayor a cero.")
    if (concepto.trim().length < 3) return setError("Escribe el concepto del pago.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/peritos/hoja", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "pago", usuarioId: p.id, fecha, concepto: concepto.trim(), subtotal: sub, iva, contabilizar: suma,
          observaciones: obs.trim(), adeudoId: adeudo?.id ?? null,
        }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo registrar el pago.")
      onRegistrado(p.id, j.movimiento, j.adeudo)
    } catch (err: any) {
      setError(err?.message === "Failed to fetch" ? "Sin conexión. Inténtalo de nuevo." : err.message)
      setEnviando(false)
    }
  }

  const nuevoPagado = adeudo ? Number(adeudo.pagado) + total : 0
  const nuevoSaldo = adeudo ? Math.max(0, Number(adeudo.monto) - nuevoPagado) : 0

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="pg-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Wallet size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Tesorería · Peritos</span>
            <h2 id="pg-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Registrar pago</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>

        <form className="rp-body" onSubmit={registrar} noValidate>
          <label className="rp-field">
            <span className="rp-label">Perito</span>
            <select className="input" value={perito} autoFocus={!peritoId} disabled={enviando}
              onChange={e => { setPerito(e.target.value); setAdeudoId(SIN) }}>
              <option value="">Selecciona un perito…</option>
              {peritos.map(x => <option key={x.id} value={x.id}>{x.nombre}{x.numeroPerito ? ` · No. ${x.numeroPerito}` : ""}</option>)}
            </select>
          </label>

          {p && (
            <fieldset className="rp-field">
              <legend>Aplicar a un adeudo <i style={{ fontStyle: "normal", fontWeight: 500, textTransform: "none", letterSpacing: 0 }}>· opcional</i></legend>
              <div className="rp-checks hp-adeudos">
                <label className={`rp-check ${adeudoId === SIN ? "on" : ""}`}>
                  <input type="radio" name="adeudo" checked={adeudoId === SIN} onChange={() => setAdeudoId(SIN)} disabled={enviando} />
                  <span className="rp-check__txt"><b>Solo registrar el movimiento</b><small>No modifica los adeudos del perito</small></span>
                  <span />
                </label>
                {pendientes.map(a => (
                  <label key={a.id} className={`rp-check ${adeudoId === a.id ? "on" : ""}`}>
                    <input type="radio" name="adeudo" checked={adeudoId === a.id} onChange={() => elegirAdeudo(a.id)} disabled={enviando} />
                    <span className="rp-check__txt"><b>{a.concepto}</b><small>{a.anio} · esperado {dinero(Number(a.monto))} · registrado {dinero(Number(a.pagado))}</small></span>
                    <span className="rp-monto" style={{ color: "var(--bad)", fontWeight: 700 }}>{dinero(Number(a.saldo))}</span>
                  </label>
                ))}
                {!pendientes.length && <p className="xp-muted" style={{ margin: 0, fontSize: ".8rem" }}>Este perito no tiene adeudos pendientes.</p>}
              </div>
            </fieldset>
          )}

          <div className="rp-grid">
            <label className="rp-field rp-wide">
              <span className="rp-label">Concepto</span>
              <input className="input" value={concepto} maxLength={300} onChange={e => setConcepto(e.target.value)} placeholder="Ej. Curso de diciembre · Instalaciones eléctricas" disabled={enviando} autoFocus={!!peritoId} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Fecha de pago</span>
              <input className="input" type="date" value={fecha} max={hoyMx()} min="2015-01-01" onChange={e => setFecha(e.target.value)} disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Importe {conIva ? "sin IVA" : ""}</span>
              <input className="input mono" inputMode="decimal" value={importe} onChange={e => setImporte(e.target.value)} placeholder="0.00" disabled={enviando} />
            </label>
            <label className="rp-check rp-wide" style={{ gridTemplateColumns: "auto 1fr" }}>
              <input type="checkbox" checked={conIva} onChange={e => setConIva(e.target.checked)} disabled={enviando} />
              <span className="rp-check__txt"><b>Agregar IVA (16 %)</b><small>Márcalo solo si el pago se facturó con IVA</small></span>
            </label>
            <label className="rp-check rp-wide" style={{ gridTemplateColumns: "auto 1fr" }}>
              <input type="checkbox" checked={suma} onChange={e => setSuma(e.target.checked)} disabled={enviando} />
              <span className="rp-check__txt"><b>Suma a la inversión acumulada</b><small>Desmárcalo si es solo una referencia (no cuenta en el acumulado)</small></span>
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Observaciones <i>opcional</i></span>
              <input className="input" value={obs} maxLength={300} onChange={e => setObs(e.target.value)} placeholder="Ej. Transferencia SPEI, clave de rastreo…" disabled={enviando} />
            </label>
          </div>

          <div className="hp-resumen">
            <div><span>Subtotal</span><b className="mono">{dinero(subOk ? sub : 0)}</b></div>
            <div><span>IVA</span><b className="mono">{dinero(iva)}</b></div>
            <div className="tot"><span>Total del pago</span><b className="mono">{dinero(total)}</b></div>
            {adeudo && subOk && (
              <div className="hp-resumen__ade">
                <span>Saldo de «{adeudo.concepto}»</span>
                <b className="mono">{dinero(Number(adeudo.saldo))} <ArrowRight size={13} /> <em className={nuevoSaldo > 0 ? "bad" : "ok"}>{dinero(nuevoSaldo)}</em></b>
              </div>
            )}
          </div>

          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}

          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando || !p || !subOk}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Registrando…</> : <><Wallet size={15} /> Registrar {subOk ? dinero(total) : "pago"}</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
