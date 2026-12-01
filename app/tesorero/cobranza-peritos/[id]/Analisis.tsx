"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Plus, Trash2, X, Undo2 } from "lucide-react"

export interface Concepto { id: string; anio: number; concepto: string; monto: number; pagado: number; saldo: number; estado: string; notas: string | null }

const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })
const pagado = (c: Concepto) => c.estado === "PAGO" || c.saldo <= 0

function Celda({ valor, onSave }: { valor: number; onSave: (v: number) => void }) {
  const [edit, setEdit] = useState(false)
  const [v, setV] = useState(String(valor))
  if (!edit) return <span className="xp-editable xp-num" title="Clic para editar" onClick={() => { setV(String(valor)); setEdit(true) }}>{money(valor)}</span>
  const ok = () => { setEdit(false); const n = Number(v); if (Number.isFinite(n) && n >= 0 && n !== valor) onSave(n) }
  return <input className="xp-cell-input" autoFocus type="number" min={0} step="0.01" value={v} onChange={e => setV(e.target.value)} onBlur={ok}
    onKeyDown={e => { if (e.key === "Enter") ok(); if (e.key === "Escape") setEdit(false) }} />
}

export default function Analisis({ peritoId, conceptos }: { peritoId: string; conceptos: Concepto[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [f, setF] = useState({ anio: String(new Date().getFullYear()), concepto: "", monto: "", pagado: "" })

  async function req(method: string, body: unknown) {
    setBusy(true); setErr(null)
    try {
      const r = await fetch(`/api/admin/peritos/${peritoId}/pagos`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      router.refresh(); return true
    } catch (e: any) { setErr(e.message); return false } finally { setBusy(false) }
  }

  const guardar = (c: Concepto, cambios: { monto?: number; pagado?: number }) => {
    const monto = cambios.monto ?? c.monto, pag = cambios.pagado ?? c.pagado
    return req("PUT", { id: c.id, ...cambios, estado: pag >= monto ? "PAGO" : "NO_PAGO" })
  }
  const marcarPagado = (c: Concepto) => req("PUT", { id: c.id, pagado: c.monto, estado: "PAGO", notas: `Pago registrado en plataforma el ${new Date().toLocaleDateString("es-MX")}: ${money(c.monto)}.` })
  const deshacer = (c: Concepto) => req("PUT", { id: c.id, pagado: 0, estado: "NO_PAGO", notas: "Sin pago registrado en el expediente." })

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    const monto = Number(f.monto || 0), pag = Number(f.pagado || 0)
    const ok = await req("POST", { anio: f.anio, concepto: f.concepto.trim(), monto, pagado: pag, estado: pag >= monto ? "PAGO" : "NO_PAGO", notas: "Capturado en plataforma", orden: conceptos.length })
    if (ok) { setF({ ...f, concepto: "", monto: "", pagado: "" }); setAbierto(false) }
  }

  const anios = Array.from(new Set(conceptos.map(c => c.anio))).sort()
  const esperado = conceptos.reduce((s, c) => s + c.monto, 0)
  const registrado = conceptos.reduce((s, c) => s + c.pagado, 0)
  const saldo = conceptos.reduce((s, c) => s + Math.max(0, c.saldo), 0)

  return (
    <section className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="xp-sec"><h3>Análisis individual · inversión y pendientes</h3><small>Esperado vs. registrado</small></div>

      {!conceptos.length && <p className="xp-muted" style={{ padding: 16, margin: 0 }}>Sin conceptos. Importa el Excel o agrega uno abajo.</p>}

      {anios.map(anio => {
        const fs = conceptos.filter(c => c.anio === anio)
        return (
          <div key={anio}>
            <div className="xp-group">Año {anio}</div>
            <table className="xp-table">
              <thead><tr><th>Curso / concepto</th><th className="r">Esperado</th><th className="r">Registrado</th><th className="r">Diferencia</th><th className="c">Situación</th><th className="no-print" aria-label="Acciones" /></tr></thead>
              <tbody>
                {fs.map(c => (
                  <tr key={c.id}>
                    <td><b style={{ fontWeight: 600 }}>{c.concepto}</b>{c.notas && <div style={{ fontSize: ".72rem", color: "var(--muted)", marginTop: 2 }}>{c.notas}</div>}</td>
                    <td className="r"><Celda valor={c.monto} onSave={v => guardar(c, { monto: v })} /></td>
                    <td className="r" style={{ color: "var(--ok)" }}><Celda valor={c.pagado} onSave={v => guardar(c, { pagado: v })} /></td>
                    <td className="r xp-num" style={{ color: c.saldo > 0 ? "var(--bad)" : "var(--muted)", fontWeight: 700 }}>{money(Math.max(0, c.saldo))}</td>
                    <td className="c"><span className={`xp-sit ${pagado(c) ? "ok" : "bad"}`}>{pagado(c) ? "PAGÓ" : "NO PAGÓ"}</span></td>
                    <td className="no-print">
                      <div className="xp-actions">
                        {pagado(c)
                          ? c.monto > 0 && <button className="xp-icon" title="Quitar pago" disabled={busy} onClick={() => confirm(`¿Quitar el pago de «${c.concepto}»?`) && deshacer(c)}><Undo2 size={13} /></button>
                          : <button className="xp-icon ok" title={`Marcar pagado (${money(c.monto)})`} disabled={busy} onClick={() => marcarPagado(c)}><Check size={14} /></button>}
                        <button className="xp-icon bad" title="Eliminar concepto" disabled={busy} onClick={() => confirm(`¿Eliminar «${c.concepto}»?`) && req("DELETE", { id: c.id })}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="xp-total">
                  <td>Subtotal {anio}</td>
                  <td className="r xp-num">{money(fs.reduce((s, c) => s + c.monto, 0))}</td>
                  <td className="r xp-num">{money(fs.reduce((s, c) => s + c.pagado, 0))}</td>
                  <td className="r xp-num">{money(fs.reduce((s, c) => s + Math.max(0, c.saldo), 0))}</td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>
        )
      })}

      <div className="xp-group" style={{ marginTop: 2 }}>Resumen de control</div>
      <div className="xp-mini">
        <div><span>Esperado</span><b>{money(esperado)}</b></div>
        <div><span>Registrado</span><b style={{ color: "var(--ok)" }}>{money(registrado)}</b></div>
        <div><span>Saldo pendiente</span><b style={{ color: saldo > 0 ? "var(--bad)" : "var(--ok)" }}>{money(saldo)}</b></div>
      </div>

      {err && <div className="xp-alert bad" role="alert" style={{ margin: "0 16px 12px" }}>{err}</div>}

      {abierto ? (
        <form className="xp-form" onSubmit={agregar}>
          <label>Año<input className="input" type="number" min={2020} max={2100} value={f.anio} onChange={e => setF({ ...f, anio: e.target.value })} required /></label>
          <label className="wide">Curso / concepto<input className="input" value={f.concepto} onChange={e => setF({ ...f, concepto: e.target.value })} placeholder="Ej. Septiembre · Cálculos NOM-001" required autoFocus /></label>
          <label>Esperado<input className="input" type="number" min={0} step="0.01" value={f.monto} onChange={e => setF({ ...f, monto: e.target.value })} required /></label>
          <label>Registrado<input className="input" type="number" min={0} step="0.01" value={f.pagado} onChange={e => setF({ ...f, pagado: e.target.value })} placeholder="0" /></label>
          <div className="wide" style={{ display: "flex", gap: 8, alignItems: "end", justifyContent: "flex-end" }}>
            <button type="button" className="btn sm ghost" onClick={() => setAbierto(false)}><X size={13} /> Cancelar</button>
            <button className="btn sm navy" disabled={busy}>{busy ? "Guardando…" : "Agregar concepto"}</button>
          </div>
        </form>
      ) : (
        <button className="xp-add" onClick={() => setAbierto(true)}><Plus size={14} /> Agregar concepto</button>
      )}
    </section>
  )
}
