"use client"

import { useState } from "react"
import { UserPlus, X, Loader2, AlertTriangle, RefreshCw, Eye, EyeOff } from "lucide-react"

export type PeritoNuevo = {
  id: string; nombre: string; numeroHoja: number | null; numeroPerito: string | null; especialidad: string | null
  correo: string; telefono: string | null; ciudad: string | null; cedula: string | null; estado: string
}

/** Contraseña inicial segura y legible (sin caracteres que se confundan: 0/O, 1/l). */
function generar() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
  const a = new Uint32Array(14)
  crypto.getRandomValues(a)
  const s = Array.from(a, n => abc[n % abc.length]).join("")
  return `${s.slice(0, 5)}-${s.slice(5, 10)}-${s.slice(10)}`
}

/** Alta de perito desde la Hoja: crea la cuenta del portal y su hoja fija (PERITO NN). */
export default function AltaPerito({ onCerrar, onCreado }: { onCerrar: () => void; onCreado: (p: PeritoNuevo) => void }) {
  const [f, setF] = useState({ nombre: "", correo: "", password: generar(), numeroPerito: "", especialidad: "", telefono: "", ciudad: "" })
  const [ver, setVer] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(v => ({ ...v, [k]: e.target.value }))

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (f.nombre.trim().length < 5) return setError("Escribe el nombre completo del perito.")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.correo.trim())) return setError("Escribe un correo válido; será su usuario para entrar al portal.")
    if (f.password.length < 12) return setError("La contraseña inicial debe tener al menos 12 caracteres.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/peritos/hoja", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "perito", ...f }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo dar de alta.")
      onCreado(j.perito)
    } catch (e: any) {
      setError(e?.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message)
    } finally { setEnviando(false) }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="ap-t">
        <header className="rp-head">
          <span className="rp-head__ico"><UserPlus size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Tesorería · Peritos</span>
            <h2 id="ap-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Agregar perito</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>

        <form className="rp-body" onSubmit={guardar} noValidate>
          <div className="rp-grid">
            <label className="rp-field rp-wide">
              <span className="rp-label">Nombre completo</span>
              <input className="input" value={f.nombre} onChange={set("nombre")} maxLength={160} placeholder="Ej. Ing. María Fernanda López Ortiz" autoFocus disabled={enviando} />
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Correo · será su usuario del portal</span>
              <input className="input" type="email" value={f.correo} onChange={set("correo")} maxLength={160} placeholder="correo@ejemplo.com" disabled={enviando} />
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Contraseña inicial</span>
              <span className="ap-pass">
                <input className="input mono" type={ver ? "text" : "password"} value={f.password} onChange={set("password")} minLength={12} disabled={enviando} />
                <button type="button" className="hp-ico" onClick={() => setVer(v => !v)} aria-label={ver ? "Ocultar" : "Mostrar"}>{ver ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                <button type="button" className="hp-ico" onClick={() => setF(v => ({ ...v, password: generar() }))} title="Generar otra" aria-label="Generar otra contraseña"><RefreshCw size={14} /></button>
              </span>
              <small className="ap-ayuda">Compártela con el perito; podrá cambiarla desde su perfil.</small>
            </label>
            <label className="rp-field">
              <span className="rp-label">No. de perito <i>opcional</i></span>
              <input className="input" value={f.numeroPerito} onChange={set("numeroPerito")} maxLength={40} disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Teléfono <i>opcional</i></span>
              <input className="input" value={f.telefono} onChange={set("telefono")} maxLength={40} inputMode="tel" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Especialidad <i>opcional</i></span>
              <input className="input" value={f.especialidad} onChange={set("especialidad")} maxLength={160} disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Ciudad <i>opcional</i></span>
              <input className="input" value={f.ciudad} onChange={set("ciudad")} maxLength={120} disabled={enviando} />
            </label>
          </div>

          <p className="ap-nota">Se le asigna el siguiente número de hoja (PERITO NN) y su expediente queda listo para capturar movimientos, adeudos, cursos y pericias.</p>

          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}

          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Guardando…</> : <><UserPlus size={15} /> Dar de alta</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
