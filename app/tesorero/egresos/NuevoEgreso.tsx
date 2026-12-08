"use client"

import { useRef, useState } from "react"
import { Wallet, X, Loader2, AlertTriangle, FileUp } from "lucide-react"
import { CATEGORIAS_EGRESO, FORMA_PAGO, RFC_RE } from "@/lib/libros"
import type { FilaX } from "@/components/tesoreria/HojaExcel"

const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const r2 = (n: number) => Math.round(n * 100) / 100

export type Proveedor = { proveedor: string; rfc: string | null; categoria: string }

/** Registrar un gasto: a mano o subiendo el XML de la factura del proveedor. */
export default function NuevoEgreso({ proveedores, onCerrar, onCreado }: {
  proveedores: Proveedor[]; onCerrar: () => void; onCreado: (f: FilaX, detalle?: string) => void
}) {
  const [f, setF] = useState({
    fecha: hoyMx(), categoria: "", proveedor: "", rfc: "", concepto: "", formaPago: "03", referencia: "", importe: "", estado: "PAGADO", notas: "",
  })
  const [iva, setIva] = useState<"incluido" | "mas" | "exento">("incluido")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const xmlRef = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }))

  const importe = Number(f.importe.replace(/[$,\s]/g, "")) || 0
  const sub = iva === "incluido" ? r2(importe / 1.16) : importe
  const imp = iva === "exento" ? 0 : iva === "incluido" ? r2(importe - sub) : r2(importe * 0.16)
  const total = r2(sub + imp)
  const rfcLimpio = f.rfc.toUpperCase().replace(/[\s-]/g, "")
  const rfcOk = !rfcLimpio || RFC_RE.test(rfcLimpio)

  // Al escribir un proveedor conocido se completan su RFC y su categoría habitual
  function elegirProveedor(nombre: string) {
    const p = proveedores.find(x => x.proveedor.toLowerCase() === nombre.trim().toLowerCase())
    setF(v => ({ ...v, proveedor: nombre, ...(p ? { rfc: v.rfc || p.rfc || "", categoria: v.categoria || p.categoria } : {}) }))
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(null)
    if (!f.categoria) return setError("Elige la categoría del gasto.")
    if (f.proveedor.trim().length < 2) return setError("Escribe el nombre del proveedor.")
    if (!rfcOk) return setError("El RFC del proveedor no es válido (12 o 13 caracteres). Puedes dejarlo vacío.")
    if (f.concepto.trim().length < 3) return setError("Escribe el concepto del gasto.")
    if (!(total > 0)) return setError("El importe debe ser mayor a cero.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/egresos", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "egreso", ...f, rfc: rfcLimpio || null, subtotal: sub, iva: imp, total }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo registrar el gasto.")
      onCreado(j.fila)
    } catch (e: any) { setError(e?.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message) }
    finally { setEnviando(false) }
  }

  async function subirXml(file: File) {
    setError(null); setEnviando(true)
    try {
      const fd = new FormData()
      fd.append("archivos", file)
      if (f.categoria) fd.append("categoria", f.categoria)
      const r = await fetch("/api/tesoreria/egresos/importar", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo leer el XML.")
      const res = j.resultado?.[0]
      if (!j.filas?.length) throw new Error(res?.detalle ?? "No se pudo registrar el gasto.")
      onCreado(j.filas[0], res?.detalle)
    } catch (e: any) { setError(e.message) }
    finally { setEnviando(false); if (xmlRef.current) xmlRef.current.value = "" }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal nf-modal" role="dialog" aria-modal="true" aria-labelledby="ne-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Wallet size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Tesorería · Libro de Egresos</span>
            <h2 id="ne-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Nuevo gasto</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>
        <form className="rp-body" onSubmit={guardar} noValidate>
          <div className="nf-xml">
            <FileUp size={18} />
            <span><b>¿Tienes la factura del proveedor?</b> Sube su XML y el gasto se registra solo con proveedor, RFC, fecha, importes y folio fiscal.</span>
            <input ref={xmlRef} type="file" accept=".xml,application/xml,text/xml" hidden onChange={e => { const x = e.target.files?.[0]; if (x) subirXml(x) }} />
            <button type="button" className="btn sm" onClick={() => xmlRef.current?.click()} disabled={enviando}>Subir XML</button>
          </div>

          <div className="nf-sep"><span>o captúralo a mano</span></div>

          <div className="rp-grid">
            <label className="rp-field">
              <span className="rp-label">Categoría</span>
              <select className={`input ${error && !f.categoria ? "is-bad" : ""}`} value={f.categoria} onChange={set("categoria")} disabled={enviando}>
                <option value="">— Elige —</option>
                {CATEGORIAS_EGRESO.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Fecha del gasto</span>
              <input className="input" type="date" value={f.fecha} min="2015-01-01" onChange={set("fecha")} disabled={enviando} />
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Proveedor</span>
              <input className="input" list="ne-proveedores" value={f.proveedor} onChange={e => elegirProveedor(e.target.value)} maxLength={300} placeholder="Ej. CFE Suministrador de Servicios Básicos" disabled={enviando} />
              <datalist id="ne-proveedores">{proveedores.map(p => <option key={p.proveedor} value={p.proveedor}>{p.rfc ?? ""}</option>)}</datalist>
            </label>
            <label className="rp-field">
              <span className="rp-label">RFC del proveedor <i>opcional</i></span>
              <input className={`input mono ${!rfcOk ? "is-bad" : ""}`} value={f.rfc} onChange={e => setF(v => ({ ...v, rfc: e.target.value.toUpperCase() }))} maxLength={13} placeholder="CSS160330CP7" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Forma de pago</span>
              <select className="input" value={f.formaPago} onChange={set("formaPago")} disabled={enviando}>
                {Object.entries(FORMA_PAGO).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Concepto</span>
              <input className="input" value={f.concepto} onChange={set("concepto")} maxLength={600} placeholder="Ej. Recibo de luz de noviembre 2026" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Importe</span>
              <input className="input mono" inputMode="decimal" value={f.importe} onChange={set("importe")} placeholder="0.00" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">IVA</span>
              <select className="input" value={iva} onChange={e => setIva(e.target.value as any)} disabled={enviando}>
                <option value="incluido">El importe ya incluye IVA</option>
                <option value="mas">Agregar 16 % de IVA</option>
                <option value="exento">Sin IVA (exento / sin factura)</option>
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Referencia <i>opcional</i></span>
              <input className="input mono" value={f.referencia} onChange={set("referencia")} maxLength={80} placeholder="No. de transferencia o cheque" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Estado</span>
              <select className="input" value={f.estado} onChange={set("estado")} disabled={enviando}>
                <option value="PAGADO">Pagado</option>
                <option value="PENDIENTE">Pendiente de pago</option>
              </select>
            </label>
          </div>

          <div className="hp-resumen">
            <div><span>Subtotal</span><b className="mono">{dinero(sub)}</b></div>
            <div><span>IVA</span><b className="mono">{dinero(imp)}</b></div>
            <div className="tot"><span>Total</span><b className="mono">{dinero(total)}</b></div>
          </div>
          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Guardando…</> : <><Wallet size={15} /> Registrar {total > 0 ? dinero(total) : "gasto"}</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
