"use client"

import { useCallback, useEffect, useState } from "react"
import { Plus, History, CheckCircle2, AlertTriangle, Loader2, Undo2, Tags, X } from "lucide-react"
import HojaExcel, { type FilaX } from "@/components/tesoreria/HojaExcel"
import HistorialCambios from "@/components/tesoreria/HistorialCambios"
import { COLS_TARIFAS, TIPOS_PLAN, ETQ_TIPO_PLAN } from "@/lib/libros"
import type { Columna } from "@/lib/hojaPeritos"

type Aviso = { tono: "ok" | "bad"; texto: string; deshacer?: () => void }
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const r2 = (n: number) => Math.round(n * 100) / 100

export default function TablaTarifas({ filas: inicial }: { filas: FilaX[] }) {
  const [filas, setFilas] = useState(inicial)
  const [guardado, setGuardado] = useState<{ tipo: "ok" | "guardando" | "error"; texto: string }>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [historial, setHistorial] = useState(false)
  const [nuevo, setNuevo] = useState(false)

  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 4200); return () => clearTimeout(t) }, [aviso])

  const peticion = useCallback(async (method: string, body: unknown) => {
    setGuardado({ tipo: "guardando", texto: "Guardando…" })
    try {
      const r = await fetch("/api/tesoreria/tarifas", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      setGuardado({ tipo: "ok", texto: `Guardado · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}` })
      return j
    } catch (e: any) {
      const msg = e?.message === "Failed to fetch" ? "Sin conexión: el cambio no se guardó." : e.message
      setGuardado({ tipo: "error", texto: msg }); setAviso({ tono: "bad", texto: msg }); return null
    }
  }, [])

  const onCelda = useCallback(async (f: FilaX, c: Columna, valor: unknown) => {
    setFilas(prev => prev.map(x => x.id === f.id ? { ...x, [c.key]: valor } : x))
    const j = await peticion("PATCH", { id: f.id, campo: c.key, valor })
    setFilas(prev => prev.map(x => x.id === f.id ? (j?.fila ?? f) : x))
    if (j?.fila && c.key === "activo") setAviso({ tono: "ok", texto: j.fila.activo ? `«${f.nombre}» ya se muestra a los miembros` : `«${f.nombre}» se ocultó a los miembros` })
    return !!j
  }, [peticion])

  async function eliminar(f: FilaX) {
    if (!confirm(`¿Eliminar el plan «${f.nombre}»?\nPodrás deshacerlo durante unos segundos.`)) return
    const j = await peticion("DELETE", { id: f.id })
    if (!j) return
    setFilas(prev => prev.filter(x => x.id !== f.id))
    setAviso({
      tono: "ok", texto: `Plan «${f.nombre}» eliminado`,
      deshacer: async () => {
        setAviso(null)
        const r = await peticion("POST", { accion: "restaurar", fila: j.copia })
        if (r?.fila) { setFilas(prev => [...prev, r.fila]); setAviso({ tono: "ok", texto: "Plan restaurado" }) }
      },
    })
  }

  const celda = (c: Columna, f: FilaX) => {
    if (c.key === "total") return <b className="mono">{dinero(f.total)}</b>
    if (c.key === "tipo") return <span className={`lx-tipo ${f.tipo === "REFRENDO" ? "per" : "col"}`}>{ETQ_TIPO_PLAN[f.tipo] ?? f.tipo}</span>
    if (c.key === "solicitudes") return f.solicitudes ? <span className="lx-chip info">{f.solicitudes}</span> : <span className="lx-mute">—</span>
    return undefined
  }

  return (
    <div className="hp lx">
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Tags size={20} /></span>
          <div>
            <h1>Tarifas</h1>
            <p>Edita precios, IVA y vigencia como en Excel. «Vigente: No» oculta el plan a los miembros sin borrar sus solicitudes.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          <span className={`hp-save ${guardado.tipo}`} role="status" aria-live="polite">
            {guardado.tipo === "guardando" ? <Loader2 size={14} className="rp-spin" /> : guardado.tipo === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
            {guardado.texto}
          </span>
          <button className="btn" onClick={() => setHistorial(true)}><History size={15} /> Historial</button>
          <button className="btn gold" onClick={() => setNuevo(true)}><Plus size={15} /> Nuevo plan</button>
        </div>
      </div>
      <HojaExcel
        etiqueta="Tarifas"
        columnas={COLS_TARIFAS}
        filas={filas}
        onCelda={onCelda}
        onEliminar={eliminar}
        onAviso={t => setAviso({ tono: "bad", texto: t })}
        celda={celda}
        filaClase={f => (f.activo ? "" : "ref")}
        pie={false}
        vacio="Aún no hay planes. Crea el primero con «Nuevo plan»."
      />
      <p className="hp-help"><b>Precio sin IVA</b> es el importe antes de impuestos; si «Causa IVA» es Sí, el miembro paga el total con 16 % agregado. Para el siguiente año crea el plan nuevo (p. ej. «Anualidad CIME 2027») y deja el anterior como no vigente.</p>

      {nuevo && <NuevoPlan onCerrar={() => setNuevo(false)} onCreado={f => { setFilas(prev => [f, ...prev]); setNuevo(false); setAviso({ tono: "ok", texto: `Plan «${f.nombre}» creado` }) }} />}
      {historial && <HistorialCambios entidades={["tarifas"]} titulo="Tarifas" onCerrar={() => setHistorial(false)} />}
      {aviso && (
        <div className={`hp-toast ${aviso.tono}`} role="status">
          {aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}
          {aviso.deshacer && <button type="button" className="hp-toast__undo" onClick={aviso.deshacer}><Undo2 size={14} /> Deshacer</button>}
        </div>
      )}
    </div>
  )
}

function NuevoPlan({ onCerrar, onCreado }: { onCerrar: () => void; onCreado: (f: FilaX) => void }) {
  const [f, setF] = useState({ nombre: "", tipo: "ANUALIDAD", descripcion: "", monto: "", iva: false, activo: true })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const monto = Number(f.monto.replace(/[$,\s]/g, "")) || 0
  const iva = f.iva ? r2(monto * 0.16) : 0

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setError(null)
    if (f.nombre.trim().length < 3) return setError("Escribe el nombre del plan.")
    if (!(monto > 0)) return setError("El precio debe ser mayor a cero.")
    setEnviando(true)
    try {
      const r = await fetch("/api/tesoreria/tarifas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "tarifa", ...f, monto }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo crear el plan.")
      onCreado(j.fila)
    } catch (e: any) { setError(e?.message === "Failed to fetch" ? "Sin conexión. Intenta de nuevo." : e.message) }
    finally { setEnviando(false) }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="tp-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Tags size={20} /></span>
          <div className="rp-head__txt"><span className="rp-eyebrow">Tesorería · Tarifas</span><h2 id="tp-t" className="rp-ref" style={{ fontFamily: "inherit" }}>Nuevo plan de pago</h2></div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>
        <form className="rp-body" onSubmit={guardar} noValidate>
          <div className="rp-grid">
            <label className="rp-field rp-wide"><span className="rp-label">Nombre</span>
              <input className="input" autoFocus value={f.nombre} onChange={e => setF(v => ({ ...v, nombre: e.target.value }))} maxLength={160} placeholder={`Ej. Anualidad CIME ${new Date().getFullYear() + 1}`} disabled={enviando} /></label>
            <label className="rp-field"><span className="rp-label">Tipo</span>
              <select className="input" value={f.tipo} onChange={e => setF(v => ({ ...v, tipo: e.target.value }))} disabled={enviando}>
                {TIPOS_PLAN.map(t => <option key={t} value={t}>{ETQ_TIPO_PLAN[t]}</option>)}
              </select></label>
            <label className="rp-field"><span className="rp-label">Precio sin IVA</span>
              <input className="input mono" inputMode="decimal" value={f.monto} onChange={e => setF(v => ({ ...v, monto: e.target.value }))} placeholder="0.00" disabled={enviando} /></label>
            <label className="rp-field rp-wide"><span className="rp-label">Descripción <i>opcional</i></span>
              <input className="input" value={f.descripcion} onChange={e => setF(v => ({ ...v, descripcion: e.target.value }))} maxLength={600} disabled={enviando} /></label>
            <label className="rp-field rp-check"><input type="checkbox" checked={f.iva} onChange={e => setF(v => ({ ...v, iva: e.target.checked }))} disabled={enviando} /> Causa IVA (16 %)</label>
            <label className="rp-field rp-check"><input type="checkbox" checked={f.activo} onChange={e => setF(v => ({ ...v, activo: e.target.checked }))} disabled={enviando} /> Vigente (visible para los miembros)</label>
          </div>
          <div className="hp-resumen">
            <div><span>Precio</span><b className="mono">{dinero(monto)}</b></div>
            <div><span>IVA</span><b className="mono">{dinero(iva)}</b></div>
            <div className="tot"><span>Total a pagar</span><b className="mono">{dinero(r2(monto + iva))}</b></div>
          </div>
          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando}>{enviando ? <><Loader2 size={15} className="rp-spin" /> Guardando…</> : <><Plus size={15} /> Crear plan</>}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
