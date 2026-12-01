"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Plus, Trash2, X } from "lucide-react"

export interface Mov {
  id: string; anio: number; mes: number | null; periodo: string; concepto: string
  subtotal: number | null; iva: number | null; total: number | null
  contabilizar: boolean; motivoNoContable: string | null; observaciones: string | null
}

const money = (n: number | null) => (n === null ? "—" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN" }))
const MESES = ["Ene.", "Feb.", "Mar.", "Abr.", "May.", "Jun.", "Jul.", "Ago.", "Sep.", "Oct.", "Nov.", "Dic."]

export default function Movimientos({ peritoId, movimientos, acumulado }: { peritoId: string; movimientos: Mov[]; acumulado: number }) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const hoy = new Date()
  const [f, setF] = useState({ anio: String(hoy.getFullYear()), mes: String(hoy.getMonth() + 1), concepto: "", subtotal: "", iva: "", contabilizar: true })

  const anios = Array.from(new Set(movimientos.map(m => m.anio))).sort()

  async function req(method: string, body: unknown) {
    setBusy(true); setErr(null)
    try {
      const r = await fetch(`/api/tesoreria/peritos/${peritoId}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      router.refresh(); return true
    } catch (e: any) { setErr(e.message); return false } finally { setBusy(false) }
  }

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    const mes = Number(f.mes)
    const ok = await req("POST", {
      tipo: "movimiento", anio: f.anio, mes, periodo: `${MESES[mes - 1]} ${f.anio}`, concepto: f.concepto,
      subtotal: f.subtotal, iva: f.iva || 0, contabilizar: f.contabilizar,
    })
    if (ok) { setF({ ...f, concepto: "", subtotal: "", iva: "" }); setAbierto(false) }
  }

  const total = Number(f.subtotal || 0) + Number(f.iva || 0)

  return (
    <section className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="xp-sec"><h3>Historial detallado de movimientos</h3><small>{movimientos.length} registros</small></div>

      {!anios.length && <p className="xp-muted" style={{ padding: 16, margin: 0 }}>Sin movimientos. Importa el Excel o agrega uno abajo.</p>}

      {anios.map(anio => {
        const movs = movimientos.filter(m => m.anio === anio)
        const tot = movs.filter(m => m.contabilizar).reduce((s, m) => s + (m.total ?? 0), 0)
        return (
          <div key={anio}>
            <div className="xp-group">Ejercicio {anio} · proceso de peritos {anio + 1}</div>
            <table className="xp-table">
              <thead><tr><th>Periodo</th><th>Concepto / movimiento</th><th className="r">Subtotal</th><th className="r">IVA</th><th className="r">Total</th><th className="no-print" aria-label="Acciones" /></tr></thead>
              <tbody>
                {movs.map(m => (
                  <tr key={m.id} style={m.contabilizar ? undefined : { opacity: .62 }}>
                    <td className="xp-num" style={{ whiteSpace: "nowrap", fontSize: ".76rem" }}>{m.periodo}</td>
                    <td style={{ whiteSpace: "pre-line" }}>
                      {m.concepto}
                      {!m.contabilizar && <div><span className="xp-sit mute" style={{ marginTop: 4 }}>NO SUMA · {(m.motivoNoContable ?? "referencia").toUpperCase()}</span></div>}
                    </td>
                    <td className="r xp-num">{money(m.subtotal)}</td>
                    <td className="r xp-num">{money(m.iva)}</td>
                    <td className="r xp-num"><b>{money(m.total)}</b></td>
                    <td className="no-print">
                      <div className="xp-actions">
                        <button className="xp-icon bad" title="Eliminar movimiento" disabled={busy}
                          onClick={() => confirm(`¿Eliminar «${m.concepto.split("\n")[0]}»?`) && req("DELETE", { tipo: "movimiento", id: m.id })}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="xp-total"><td colSpan={4}>TOTAL EJERCICIO {anio}</td><td className="r xp-num">{money(tot)}</td><td className="no-print" /></tr>
              </tbody>
            </table>
          </div>
        )
      })}

      <table className="xp-table"><tbody>
        <tr><td style={{ background: "var(--navy)", color: "#fff", fontWeight: 800 }}>ACUMULADO HISTÓRICO</td>
          <td className="r xp-num" style={{ background: "var(--navy)", color: "#E8C060", fontWeight: 800, fontSize: "1rem" }}>{money(acumulado)}</td></tr>
      </tbody></table>

      {err && <div className="xp-alert bad" role="alert" style={{ margin: 12 }}>{err}</div>}

      {abierto ? (
        <form className="xp-form" onSubmit={agregar}>
          <label>Año<input className="input" type="number" min={2020} max={2100} value={f.anio} onChange={e => setF({ ...f, anio: e.target.value })} required /></label>
          <label>Mes<select className="input" value={f.mes} onChange={e => setF({ ...f, mes: e.target.value })}>{MESES.map((m, i) => <option key={m} value={i + 1}>{m.replace(".", "")}</option>)}</select></label>
          <label className="wide">Concepto<input className="input" value={f.concepto} onChange={e => setF({ ...f, concepto: e.target.value })} placeholder="Curso, refrendo, desayuno…" required autoFocus /></label>
          <label>Subtotal<input className="input" type="number" min={0} step="0.01" value={f.subtotal} onChange={e => setF({ ...f, subtotal: e.target.value })} required /></label>
          <label>IVA<input className="input" type="number" min={0} step="0.01" value={f.iva} onChange={e => setF({ ...f, iva: e.target.value })} placeholder="0" /></label>
          <label className="wide" style={{ display: "flex", alignItems: "center", gap: 8, textTransform: "none", fontSize: ".8rem" }}>
            <input type="checkbox" checked={f.contabilizar} onChange={e => setF({ ...f, contabilizar: e.target.checked })} /> Sumar al acumulado (desmarcar si es solo referencia)
          </label>
          <div className="wide" style={{ display: "flex", gap: 8, alignItems: "end", justifyContent: "flex-end" }}>
            <span className="xp-num" style={{ marginRight: "auto", alignSelf: "center", fontWeight: 700 }}>Total: {money(total)}</span>
            <button type="button" className="btn sm ghost" onClick={() => setAbierto(false)}><X size={13} /> Cancelar</button>
            <button className="btn sm navy" disabled={busy}>{busy ? "Guardando…" : "Agregar"}</button>
          </div>
        </form>
      ) : (
        <button className="xp-add" onClick={() => setAbierto(true)}><Plus size={14} /> Agregar movimiento</button>
      )}
    </section>
  )
}
