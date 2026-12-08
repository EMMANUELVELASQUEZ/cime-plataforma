"use client"

import { useMemo, useRef, useState } from "react"
import { Receipt, X, Loader2, AlertTriangle, FileUp } from "lucide-react"
import { USO_CFDI, METODO_PAGO, FORMA_PAGO, REGIMEN, RFC_RE } from "@/lib/libros"
import type { FilaX } from "@/components/tesoreria/HojaExcel"
import type { DatosFiscales, PagoFacturable } from "./LibroFacturas"

const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const r2 = (n: number) => Math.round(n * 100) / 100
const PUBLICO = { rfc: "XAXX010101000", razonSocial: "PUBLICO EN GENERAL", regimen: "616", usoCfdi: "S01" }

/** Registrar una factura: a mano, desde un pago cobrado, o subiendo su XML timbrado. */
export default function NuevaFactura({ pagos, miembros, fiscales, pagoInicial, onCerrar, onCreada }: {
  pagos: PagoFacturable[]; miembros: { id: string; nombre: string; clave: string }[]; fiscales: Record<string, DatosFiscales>
  pagoInicial: string | null; onCerrar: () => void; onCreada: (f: FilaX, avisos?: string[]) => void
}) {
  const p0 = pagos.find(p => p.id === pagoInicial)
  const [pagoId, setPagoId] = useState(p0?.id ?? "")
  const [usuarioId, setUsuarioId] = useState(p0?.usuarioId ?? "")
  const fis0 = p0 ? fiscales[p0.usuarioId] : undefined
  const [f, setF] = useState({
    rfc: fis0?.rfc ?? "", razonSocial: fis0?.razonSocial ?? (p0?.miembro.toUpperCase() ?? ""), codigoPostal: fis0?.codigoPostal ?? "",
    regimen: fis0?.regimen ?? "", usoCfdi: fis0?.usoCfdi ?? "G03", metodoPago: "PUE", formaPago: "03",
    serie: "A", folio: "", fechaEmision: hoyMx(), concepto: p0?.concepto ?? "", importe: p0 ? String(p0.monto) : "", uuid: "", notas: "",
  })
  const [iva, setIva] = useState<"incluido" | "mas" | "exento">("incluido")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const xmlRef = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }))

  const facturables = useMemo(() => pagos.filter(p => !p.facturado || p.id === pagoId).sort((a, b) => Number(b.estado === "PAGADO") - Number(a.estado === "PAGADO") || b.fecha.localeCompare(a.fecha)), [pagos, pagoId])
  const importe = Number(f.importe.replace(/[$,\s]/g, "")) || 0
  const sub = iva === "incluido" ? r2(importe / 1.16) : importe
  const imp = iva === "exento" ? 0 : iva === "incluido" ? r2(importe - sub) : r2(importe * 0.16)
  const total = r2(sub + imp)
  const rfcOk = RFC_RE.test(f.rfc.toUpperCase().replace(/[\s-]/g, ""))

  function elegirPago(id: string) {
    setPagoId(id)
    const p = pagos.find(x => x.id === id)
    if (!p) return
    setUsuarioId(p.usuarioId)
    const fi = fiscales[p.usuarioId]
    setF(v => ({
      ...v, concepto: p.concepto, importe: String(p.monto),
      ...(fi ? { rfc: fi.rfc, razonSocial: fi.razonSocial, codigoPostal: fi.codigoPostal ?? "", regimen: fi.regimen ?? "", usoCfdi: fi.usoCfdi } : { razonSocial: v.razonSocial || p.miembro.toUpperCase() }),
    }))
  }
  function elegirMiembro(id: string) {
    setUsuarioId(id)
    const fi = fiscales[id], m = miembros.find(x => x.id === id)
    if (fi) setF(v => ({ ...v, rfc: fi.rfc, razonSocial: fi.razonSocial, codigoPostal: fi.codigoPostal ?? "", regimen: fi.regimen ?? "", usoCfdi: fi.usoCfdi }))
    else if (m && !f.razonSocial) setF(v => ({ ...v, razonSocial: m.nombre.toUpperCase() }))
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(null)
    if (!rfcOk) return setError("Revisa el RFC del receptor (12 o 13 caracteres). Para público en general usa XAXX010101000.")
    if (f.razonSocial.trim().length < 3) return setError("Escribe la razón social o nombre del receptor.")
    if (f.concepto.trim().length < 3) return setError("Escribe el concepto de la factura.")
    if (!(total > 0)) return setError("El importe debe ser mayor a cero.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/facturas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "factura", ...f, subtotal: sub, iva: imp, total, usuarioId: usuarioId || null, pagoId: pagoId || null, regimen: f.regimen || null, codigoPostal: f.codigoPostal || null }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo registrar la factura.")
      onCreada(j.fila)
    } catch (e: any) { setError(e?.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message) }
    finally { setEnviando(false) }
  }

  async function subirXml(file: File) {
    setError(null); setEnviando(true)
    try {
      const fd = new FormData()
      fd.append("archivos", file)
      if (pagoId) fd.append("pagoId", pagoId)
      if (usuarioId) fd.append("usuarioId", usuarioId)
      const r = await fetch("/api/tesoreria/facturas/importar", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo leer el XML.")
      const res = j.resultado?.[0]
      if (!j.filas?.length) throw new Error(res?.detalle ?? "No se pudo registrar la factura.")
      onCreada(j.filas[0], res?.detalle?.includes("·") ? [] : undefined)
    } catch (e: any) { setError(e.message) }
    finally { setEnviando(false); if (xmlRef.current) xmlRef.current.value = "" }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal nf-modal" role="dialog" aria-modal="true" aria-labelledby="nf-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Receipt size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Tesorería · Libro de Facturas</span>
            <h2 id="nf-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Nueva factura</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>
        <form className="rp-body" onSubmit={guardar} noValidate>
          <div className="rp-grid">
            <label className="rp-field rp-wide">
              <span className="rp-label">Pago que se factura <i>opcional</i></span>
              <select className="input" value={pagoId} onChange={e => elegirPago(e.target.value)} disabled={enviando}>
                <option value="">— Sin pago ligado —</option>
                {facturables.map(p => <option key={p.id} value={p.id}>{p.folio} · {p.miembro} · {dinero(p.monto)}{p.estado !== "PAGADO" ? ` · ${p.estado.toLowerCase()}` : ""}</option>)}
              </select>
            </label>
          </div>

          <div className="nf-xml">
            <FileUp size={18} />
            <span><b>¿Ya está timbrada?</b> Sube el XML del SAT y se registra con todos sus datos{pagoId ? " ligada a este pago" : ""}.</span>
            <input ref={xmlRef} type="file" accept=".xml,application/xml,text/xml" hidden onChange={e => { const x = e.target.files?.[0]; if (x) subirXml(x) }} />
            <button type="button" className="btn sm" onClick={() => xmlRef.current?.click()} disabled={enviando}>Subir XML</button>
          </div>

          <div className="nf-sep"><span>o captúrala a mano</span></div>

          <div className="rp-grid">
            <label className="rp-field rp-wide">
              <span className="rp-label">Miembro <i>opcional · sugiere sus datos fiscales</i></span>
              <select className="input" value={usuarioId} onChange={e => elegirMiembro(e.target.value)} disabled={enviando || !!pagoId}>
                <option value="">— Cliente externo / público en general —</option>
                {miembros.map(m => <option key={m.id} value={m.id}>{m.nombre} · {m.clave}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">RFC del receptor</span>
              <input className={`input mono ${f.rfc && !rfcOk ? "is-bad" : ""}`} value={f.rfc} onChange={e => setF(v => ({ ...v, rfc: e.target.value.toUpperCase() }))} maxLength={13} placeholder="XAXX010101000" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">C.P. fiscal</span>
              <input className="input mono" value={f.codigoPostal} onChange={set("codigoPostal")} maxLength={5} inputMode="numeric" placeholder="91700" disabled={enviando} />
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Razón social / nombre <button type="button" className="lx-link" onClick={() => setF(v => ({ ...v, ...PUBLICO }))}>usar público en general</button></span>
              <input className="input" value={f.razonSocial} onChange={e => setF(v => ({ ...v, razonSocial: e.target.value.toUpperCase() }))} maxLength={300} placeholder="Como aparece en su Constancia de Situación Fiscal" disabled={enviando} />
            </label>
            <label className="rp-field">
              <span className="rp-label">Régimen fiscal</span>
              <select className="input" value={f.regimen} onChange={set("regimen")} disabled={enviando}>
                <option value="">—</option>
                {Object.entries(REGIMEN).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Uso del CFDI</span>
              <select className="input" value={f.usoCfdi} onChange={set("usoCfdi")} disabled={enviando}>
                {Object.entries(USO_CFDI).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Método de pago</span>
              <select className="input" value={f.metodoPago} onChange={set("metodoPago")} disabled={enviando}>
                {Object.entries(METODO_PAGO).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Forma de pago</span>
              <select className="input" value={f.formaPago} onChange={set("formaPago")} disabled={enviando}>
                {Object.entries(FORMA_PAGO).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Concepto</span>
              <input className="input" value={f.concepto} onChange={set("concepto")} maxLength={600} placeholder="Ej. Curso NOM-001-SEDE · diciembre 2026" disabled={enviando} />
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
                <option value="exento">Sin IVA (exento / tasa 0)</option>
              </select>
            </label>
            <label className="rp-field">
              <span className="rp-label">Serie · folio</span>
              <span className="nf-folio">
                <input className="input mono" value={f.serie} onChange={e => setF(v => ({ ...v, serie: e.target.value.toUpperCase() }))} maxLength={10} disabled={enviando} aria-label="Serie" />
                <input className="input mono" value={f.folio} onChange={set("folio")} maxLength={40} placeholder="automático" disabled={enviando} aria-label="Folio" />
              </span>
            </label>
            <label className="rp-field">
              <span className="rp-label">Fecha de emisión</span>
              <input className="input" type="date" value={f.fechaEmision} min="2015-01-01" onChange={set("fechaEmision")} disabled={enviando} />
            </label>
            <label className="rp-field rp-wide">
              <span className="rp-label">Folio fiscal (UUID) <i>opcional · si ya se timbró</i></span>
              <input className="input mono" value={f.uuid} onChange={e => setF(v => ({ ...v, uuid: e.target.value.toUpperCase() }))} maxLength={36} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" disabled={enviando} />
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
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Guardando…</> : <><Receipt size={15} /> Registrar {total > 0 ? dinero(total) : "factura"}</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
