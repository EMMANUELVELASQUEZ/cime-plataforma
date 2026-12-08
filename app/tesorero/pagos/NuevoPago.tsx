"use client"

import { useMemo, useState } from "react"
import { Plus, X, Loader2, AlertTriangle, Search } from "lucide-react"
import { ESTADOS_PAGO } from "@/lib/libros"
import type { FilaX } from "@/components/tesoreria/HojaExcel"

export type Miembro = { id: string; nombre: string; clave: string; tipo: string; suspendido: boolean }
const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")

/** Alta de un pago desde el Libro de Pagos (folio automático). */
export default function NuevoPago({ miembros, conceptos, onCerrar, onCreado }: {
  miembros: Miembro[]; conceptos: string[]; onCerrar: () => void; onCreado: (f: FilaX) => void
}) {
  const [q, setQ] = useState("")
  const [usuarioId, setUsuarioId] = useState("")
  const [concepto, setConcepto] = useState("")
  const [monto, setMonto] = useState("")
  const [estado, setEstado] = useState<string>("PAGADO")
  const [fecha, setFecha] = useState(hoyMx())
  const [venc, setVenc] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lista = useMemo(() => {
    const t = norm(q.trim())
    return (t ? miembros.filter(m => norm(`${m.nombre} ${m.clave}`).includes(t)) : miembros).slice(0, 200)
  }, [q, miembros])
  const elegido = miembros.find(m => m.id === usuarioId)
  const importe = Number(monto.replace(/[$,\s]/g, ""))

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(null)
    if (!usuarioId) return setError("Elige al colegiado o perito.")
    if (concepto.trim().length < 3) return setError("Escribe el concepto del pago.")
    if (!(importe > 0)) return setError("El importe debe ser mayor a cero.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/pagos/hoja", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "pago", usuarioId, concepto, monto: importe, estado, fecha, vencimiento: venc || null }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo registrar el pago.")
      onCreado(j.fila)
    } catch (e: any) { setError(e?.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message) }
    finally { setEnviando(false) }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="np-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Plus size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Tesorería · Libro de Pagos</span>
            <h2 id="np-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Nuevo pago</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>
        <form className="rp-body" onSubmit={guardar} noValidate>
          <div className="rp-field">
            <span className="rp-label">Miembro</span>
            {elegido ? (
              <div className="np-elegido">
                <span><b>{elegido.nombre}</b><small>{elegido.clave} · {elegido.tipo}{elegido.suspendido ? " · suspendido" : ""}</small></span>
                <button type="button" className="btn sm ghost" onClick={() => setUsuarioId("")} disabled={enviando}>Cambiar</button>
              </div>
            ) : (
              <>
                <label className="hp-search np-busca"><Search size={15} />
                  <input className="input" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Escribe el nombre o la clave…" />
                </label>
                <ul className="np-lista" role="listbox" aria-label="Miembros">
                  {lista.map(m => (
                    <li key={m.id}><button type="button" onClick={() => setUsuarioId(m.id)}><b>{m.nombre}</b><small>{m.clave} · {m.tipo}</small></button></li>
                  ))}
                  {!lista.length && <li className="np-vacio">Nadie coincide con «{q}».</li>}
                </ul>
              </>
            )}
          </div>
          <div className="rp-grid">
            <label className="rp-field rp-wide">
              <span className="rp-label">Concepto</span>
              <input className="input" list="np-conceptos" value={concepto} maxLength={300} onChange={e => setConcepto(e.target.value)} placeholder="Ej. Cuota anual de colegiado 2027" disabled={enviando} />
              <datalist id="np-conceptos">{conceptos.map(c => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="rp-field">
              <span className="rp-label">Importe</span>
              <input className="input mono" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} placeholder="0.00" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Estado</span>
              <select className="input" value={estado} onChange={e => setEstado(e.target.value)} disabled={enviando}>
                {ESTADOS_PAGO.filter(s => s !== "CANCELADO").map(s => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">{estado === "PAGADO" ? "Fecha de pago" : "Fecha de registro"}</span>
              <input className="input" type="date" value={fecha} min="2015-01-01" onChange={e => setFecha(e.target.value)} disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Vence <i>opcional</i></span>
              <input className="input" type="date" value={venc} min="2015-01-01" onChange={e => setVenc(e.target.value)} disabled={enviando || estado === "PAGADO"} />
            </label>
          </div>
          <p className="ap-nota">El folio se genera solo (TES-AAAAMMDD-XXXXXX) y puedes cambiarlo después en la hoja. El miembro verá el pago en su sección de Pagos.</p>
          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Guardando…</> : <><Plus size={15} /> Registrar {importe > 0 ? importe.toLocaleString("es-MX", { style: "currency", currency: "MXN" }) : "pago"}</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
