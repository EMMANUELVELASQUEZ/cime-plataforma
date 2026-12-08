"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { BadgeCheck } from "lucide-react"

interface Ev { id: string; numero: number | null; pericia: string; coordinador: string | null; claveRegistro: string | null; dictamen: string; validacion: string; observaciones: string | null }
interface Val { titulo: string; cedula: string; validacion: string }

const DOC = ["PENDIENTE DE VERIFICAR", "VERIFICADO", "NO ENTREGADO"]
const ESTADOS = ["PENDIENTE", "VALIDADO", "RECHAZADO"]
const DICTAMEN = ["PENDIENTE", "APROBADO", "NO APROBADO"]
const tone = (v: string) => /PENDIENTE/.test(v) ? "warn" : /RECHAZ|^NO /.test(v) ? "bad" : /VALID|VERIFIC|APROB/.test(v) ? "ok" : "warn"

function Sel({ value, opts, onChange, disabled, label }: { value: string; opts: string[]; onChange: (v: string) => void; disabled?: boolean; label: string }) {
  const all = opts.includes(value) ? opts : [value, ...opts]
  return (
    <select className={`xp-select xp-sit ${tone(value)}`} aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} style={{ minWidth: 0 }}>
      {all.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  )
}

export default function Refrendo({ peritoId, ciclo, validacion, evaluaciones }: { peritoId: string; ciclo: number; validacion: Val | null; evaluaciones: Ev[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const v = validacion ?? { titulo: "PENDIENTE DE VERIFICAR", cedula: "PENDIENTE DE VERIFICAR", validacion: "PENDIENTE" }

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setErr(null)
    try {
      const r = await fetch(`/api/tesoreria/peritos/${peritoId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ciclo }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      router.refresh()
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <section className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="xp-sec"><h3><BadgeCheck size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Pericias · coordinadores y refrendo {ciclo}</h3><small>{evaluaciones.length} pericias</small></div>

      <div className="xp-group">Validación documental · padrón {ciclo}</div>
      <div className="xp-mini">
        <div><span>Título</span><Sel label="Título" value={v.titulo} opts={DOC} disabled={busy} onChange={x => patch({ tipo: "validacion", titulo: x })} /></div>
        <div><span>Cédula</span><Sel label="Cédula" value={v.cedula} opts={DOC} disabled={busy} onChange={x => patch({ tipo: "validacion", cedula: x })} /></div>
        <div><span>Validación CIME</span><Sel label="Validación CIME" value={v.validacion} opts={ESTADOS} disabled={busy} onChange={x => patch({ tipo: "validacion", validacion: x })} /></div>
      </div>

      {err && <div className="xp-alert bad" role="alert" style={{ margin: "0 16px 12px" }}>{err}</div>}

      {evaluaciones.length ? (
        <table className="xp-table">
          <thead><tr><th>Clave</th><th>Pericia / coordinador</th><th className="c">Dictamen</th><th className="c">Validación</th></tr></thead>
          <tbody>
            {evaluaciones.map(e => (
              <tr key={e.id}>
                <td className="mono" style={{ fontSize: ".74rem", whiteSpace: "nowrap" }}>{e.claveRegistro ?? "—"}</td>
                <td>{e.pericia}{e.coordinador && <div style={{ fontSize: ".72rem", color: "var(--muted)" }}>Coord.: {e.coordinador}</div>}</td>
                <td className="c"><Sel label="Dictamen" value={e.dictamen} opts={DICTAMEN} disabled={busy} onChange={x => patch({ tipo: "evaluacion", id: e.id, dictamen: x })} /></td>
                <td className="c"><Sel label="Validación" value={e.validacion} opts={ESTADOS} disabled={busy} onChange={x => patch({ tipo: "evaluacion", id: e.id, validacion: x })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="xp-muted" style={{ padding: 16, margin: 0 }}>Sin pericias identificadas en el padrón.</p>}
    </section>
  )
}
