"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Search, X, Plus, History, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, Undo2, Receipt, FileUp, FileText, Code2, Paperclip, Upload,
} from "lucide-react"
import HojaExcel, { type FilaX, type Opcion } from "@/components/tesoreria/HojaExcel"
import HistorialCambios from "@/components/tesoreria/HistorialCambios"
import { COLS_FACTURAS, ESTADOS_FACTURA } from "@/lib/libros"
import type { Columna } from "@/lib/hojaPeritos"
import NuevaFactura from "./NuevaFactura"

export type PagoFacturable = { id: string; folio: string; concepto: string; monto: number; estado: string; fecha: string; usuarioId: string; miembro: string; clave: string; facturado: boolean }
export type DatosFiscales = { rfc: string; razonSocial: string; regimen: string | null; codigoPostal: string | null; usoCfdi: string }
type Aviso = { tono: "ok" | "bad"; texto: string; deshacer?: () => void }
type Resultado = { archivo: string; estado: "creada" | "omitida" | "error"; detalle: string }

const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
const nombre = (f: FilaX) => `${f.serie ? f.serie + "-" : ""}${f.folio}`

export default function LibroFacturas({ filas: inicial, pagos, miembros, fiscales, anio, anios, pagoInicial, facturaInicial }: {
  filas: FilaX[]; pagos: PagoFacturable[]; miembros: { id: string; nombre: string; clave: string }[]
  fiscales: Record<string, DatosFiscales>; anio: number | null; anios: number[]; pagoInicial: string | null; facturaInicial: string | null
}) {
  const router = useRouter()
  const [filas, setFilas] = useState(inicial)
  const [busca, setBusca] = useState("")
  const [estado, setEstado] = useState("")
  const [mes, setMes] = useState("")
  const [solo, setSolo] = useState<string | null>(inicial.some(f => f.id === facturaInicial) ? facturaInicial : null)
  const [guardado, setGuardado] = useState<{ tipo: "ok" | "guardando" | "error"; texto: string }>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [pendientes, setPendientes] = useState(0)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [nueva, setNueva] = useState<{ pago: string | null } | null>(pagoInicial ? { pago: pagoInicial } : null)
  const [historial, setHistorial] = useState(false)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<Resultado[] | null>(null)
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const archivoRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const destino = useRef<string | null>(null)
  const [pagosEstado, setPagosEstado] = useState(pagos)

  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 4200); return () => clearTimeout(t) }, [aviso])
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pendientes > 0) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h)
  }, [pendientes])
  // Quitar ?pago= / ?factura= de la URL una vez usados
  useEffect(() => { if (pagoInicial || facturaInicial) window.history.replaceState(window.history.state, "", anio ? `?anio=${anio}` : window.location.pathname) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const ok = () => setGuardado({ tipo: "ok", texto: `Guardado · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}` })
  const fallo = (msg: string) => { setGuardado({ tipo: "error", texto: msg }); setAviso({ tono: "bad", texto: msg }) }

  const peticion = useCallback(async (method: string, body: unknown) => {
    setPendientes(n => n + 1); setGuardado({ tipo: "guardando", texto: "Guardando…" })
    try {
      const r = await fetch("/api/tesoreria/facturas", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      ok(); return j
    } catch (e: any) { fallo(e?.message === "Failed to fetch" ? "Sin conexión: el cambio no se guardó." : e.message); return null }
    finally { setPendientes(n => n - 1) }
  }, [])

  const reemplazar = (f: FilaX) => setFilas(prev => prev.map(x => x.id === f.id ? f : x))
  const marcarPago = (pagoId: string | null, facturado: boolean) => pagoId && setPagosEstado(prev => prev.map(p => p.id === pagoId ? { ...p, facturado } : p))

  const visibles = useMemo(() => {
    if (solo) return filas.filter(f => f.id === solo)
    const q = norm(busca.trim())
    return filas.filter(f =>
      (!estado || f.estado === estado) && (!mes || f.fechaEmision.slice(5, 7) === mes) &&
      (!q || norm(`${nombre(f)} ${f.rfc} ${f.razonSocial} ${f.uuid ?? ""} ${f.concepto} ${f.miembro ?? ""} ${f.pago ?? ""}`).includes(q)))
  }, [filas, busca, estado, mes, solo])

  const kpi = useMemo(() => {
    const em = visibles.filter(f => f.estado === "EMITIDA"), pe = visibles.filter(f => f.estado === "PENDIENTE"), ca = visibles.filter(f => f.estado === "CANCELADA")
    const s = (fs: FilaX[]) => fs.reduce((a, f) => a + Number(f.total), 0)
    const sinArchivos = em.filter(f => !f.archivos.some((a: any) => a.tipo === "XML")).length
    const porFacturar = pagosEstado.filter(p => p.estado === "PAGADO" && !p.facturado)
    return { em, pe, ca, s, sinArchivos, porFacturar }
  }, [visibles, pagosEstado])

  const opcionesPago: Opcion[] = useMemo(() => pagosEstado.map(p => ({ value: p.id, label: `${p.folio} · ${p.miembro} · ${dinero(p.monto)}${p.facturado ? " · ya facturado" : ""}` })), [pagosEstado])

  const onCelda = useCallback(async (f: FilaX, c: Columna, valor: unknown) => {
    if (c.key !== "pago") setFilas(prev => prev.map(x => x.id === f.id ? { ...x, [c.key]: valor } : x))
    const j = await peticion("PATCH", { id: f.id, campo: c.key, valor })
    reemplazar(j?.fila ?? f)
    if (j?.fila && c.key === "pago") { marcarPago(f.pagoId, false); marcarPago(j.fila.pagoId, true) }
    if (j?.fila && c.key === "uuid" && f.estado === "PENDIENTE" && j.fila.estado === "EMITIDA") setAviso({ tono: "ok", texto: `Factura ${nombre(f)} marcada como EMITIDA al capturar su folio fiscal` })
    return !!j
  }, [peticion]) // eslint-disable-line react-hooks/exhaustive-deps

  async function eliminar(f: FilaX) {
    if (!confirm(`¿Eliminar la factura ${nombre(f)} de ${dinero(f.total)} (${f.razonSocial})?${f.archivos.length ? "\nTambién se borrarán su PDF/XML." : ""}\nPodrás deshacerlo durante unos segundos.`)) return
    const j = await peticion("DELETE", { id: f.id })
    if (!j) return
    setFilas(prev => prev.filter(x => x.id !== f.id))
    marcarPago(f.pagoId, false)
    setAviso({
      tono: "ok", texto: `Factura ${nombre(f)} eliminada`,
      deshacer: async () => {
        setAviso(null)
        const r = await peticion("POST", { accion: "restaurar", fila: j.copia })
        if (r?.fila) {
          setFilas(prev => [r.fila, ...prev].sort((a, b) => b.fechaEmision.localeCompare(a.fechaEmision)))
          marcarPago(r.fila.pagoId, true)
          setAviso({ tono: "ok", texto: f.archivos.length ? "Factura restaurada · vuelve a subir su PDF/XML" : "Factura restaurada" })
        }
      },
    })
  }

  async function subirArchivo(file: File) {
    const id = destino.current
    if (!id) return
    setSubiendo(id); setGuardado({ tipo: "guardando", texto: "Subiendo archivo…" })
    try {
      const fd = new FormData(); fd.append("archivo", file)
      const r = await fetch(`/api/tesoreria/facturas/${id}/archivo`, { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo subir el archivo.")
      if (j.fila) reemplazar(j.fila)
      ok()
      const xml = /\.xml$/i.test(file.name)
      setAviso({ tono: j.avisos?.length ? "bad" : "ok", texto: j.avisos?.length ? j.avisos.join(" ") : xml ? "XML aplicado: la fila se actualizó con los datos del CFDI" : "PDF adjuntado" })
    } catch (e: any) { fallo(e.message) }
    finally { setSubiendo(null); destino.current = null; if (archivoRef.current) archivoRef.current.value = "" }
  }

  async function quitarArchivo(f: FilaX, tipo: string) {
    if (!confirm(`¿Quitar el ${tipo} de la factura ${nombre(f)}?`)) return
    const r = await fetch(`/api/tesoreria/facturas/${f.id}/archivo?tipo=${tipo}`, { method: "DELETE" })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return fallo(j.error ?? "No se pudo quitar el archivo.")
    if (j.fila) reemplazar(j.fila)
    ok()
  }

  async function importar(files: FileList) {
    setImportando(true); setGuardado({ tipo: "guardando", texto: "Importando XML…" })
    try {
      const fd = new FormData()
      Array.from(files).forEach(f => fd.append("archivos", f))
      const r = await fetch("/api/tesoreria/facturas/importar", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo importar.")
      if (j.filas?.length) {
        setFilas(prev => [...j.filas, ...prev].sort((a, b) => b.fechaEmision.localeCompare(a.fechaEmision)))
        j.filas.forEach((f: FilaX) => marcarPago(f.pagoId, true))
      }
      setResultado(j.resultado); ok()
    } catch (e: any) { fallo(e.message) }
    finally { setImportando(false); if (importRef.current) importRef.current.value = "" }
  }

  const celda = (c: Columna, f: FilaX) => {
    if (c.key === "pago") return f.pago ? <span className="lx-miembro"><b className="mono">{f.pago}</b><small>{f.miembro ?? ""}</small></span> : <span className="lx-mute">Sin ligar · doble clic</span>
    if (c.key === "uuid") return f.uuid ? <span className="mono lx-uuid" title={f.uuid}>{f.uuid}</span> : <span className="lx-mute">Sin timbrar</span>
    if (c.key === "razonSocial") return <span className="lx-miembro"><b>{f.razonSocial}</b>{f.miembro && <small>{f.miembro}</small>}</span>
    if (c.key === "archivos") {
      const pdf = f.archivos.find((a: any) => a.tipo === "PDF"), xml = f.archivos.find((a: any) => a.tipo === "XML")
      if (subiendo === f.id) return <span className="lx-mute"><Loader2 size={12} className="rp-spin" /> Subiendo…</span>
      return (
        <span className="lx-files">
          {pdf ? <a className="lx-chip ok" href={`/api/tesoreria/facturas/archivo/${pdf.id}`} target="_blank" rel="noopener noreferrer" title={pdf.nombre} onContextMenu={e => { e.preventDefault(); quitarArchivo(f, "PDF") }}><FileText size={12} /> PDF</a> : <span className="lx-chip off" title="Sin PDF">PDF</span>}
          {xml ? <a className="lx-chip ok" href={`/api/tesoreria/facturas/archivo/${xml.id}`} title={xml.nombre} onContextMenu={e => { e.preventDefault(); quitarArchivo(f, "XML") }}><Code2 size={12} /> XML</a> : <span className="lx-chip off" title="Sin XML">XML</span>}
        </span>
      )
    }
    return undefined
  }

  const MESES = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]
  const NOMBRE_MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
  const filaSolo = solo ? filas.find(f => f.id === solo) : null

  return (
    <div className="hp lx">
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Receipt size={20} /></span>
          <div>
            <h1>Libro de Facturas</h1>
            <p>Registro fiscal del Colegio: cada factura con su RFC, folio fiscal, importes, PDF y XML. Sube el XML timbrado y la fila se llena sola.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          <button className="btn" onClick={() => setHistorial(true)}><History size={15} /> Historial</button>
          <a className="btn" href={`/api/tesoreria/facturas/excel${anio ? `?anio=${anio}` : ""}`} download><FileSpreadsheet size={15} /> Descargar Excel</a>
          <input ref={importRef} type="file" accept=".xml,.pdf" multiple hidden onChange={e => e.target.files?.length && importar(e.target.files)} />
          <button className="btn" onClick={() => importRef.current?.click()} disabled={importando}>{importando ? <Loader2 size={15} className="rp-spin" /> : <Upload size={15} />} Importar XML</button>
          <button className="btn gold" onClick={() => setNueva({ pago: null })}><Plus size={15} /> Nueva factura</button>
        </div>
      </div>

      <div className="hp-tools">
        {filaSolo ? (
          <span className="lx-solo">Mostrando la factura <b>{nombre(filaSolo)}</b> · {filaSolo.razonSocial}
            <button type="button" className="btn sm ghost" onClick={() => setSolo(null)}><X size={13} /> Ver todas</button>
          </span>
        ) : (
          <>
            <label className="hp-search">
              <Search size={15} />
              <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar folio, RFC, razón social, UUID o concepto…" />
              {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpiar búsqueda"><X size={14} /></button>}
            </label>
            <label className="hp-anio"><span>Año</span>
              <select className="input" value={anio ?? "todos"} onChange={e => router.push(`/tesorero/facturas${e.target.value === "todos" ? "" : `?anio=${e.target.value}`}`)}>
                <option value="todos">Todos</option>
                {anios.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
            <label className="hp-anio"><span>Mes</span>
              <select className="input" value={mes} onChange={e => setMes(e.target.value)}>
                <option value="">Todos</option>
                {MESES.map((m, i) => <option key={m} value={m}>{NOMBRE_MES[i]}</option>)}
              </select>
            </label>
            <label className="hp-anio"><span>Estado</span>
              <select className="input" value={estado} onChange={e => setEstado(e.target.value)}>
                <option value="">Todos</option>
                {ESTADOS_FACTURA.map(s => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
              </select>
            </label>
          </>
        )}
        <span className={`hp-save ${guardado.tipo}`} role="status" aria-live="polite">
          {guardado.tipo === "guardando" ? <Loader2 size={14} className="rp-spin" /> : guardado.tipo === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          {guardado.texto}
        </span>
      </div>

      <div className="hp-kpis lx-kpis">
        <button type="button" className={`hp-kpi ok ${estado === "EMITIDA" ? "on" : ""}`} onClick={() => setEstado(estado === "EMITIDA" ? "" : "EMITIDA")}><span>Facturado</span><b>{dinero(kpi.s(kpi.em))}</b><small>{kpi.em.length} emitidas{kpi.sinArchivos ? ` · ${kpi.sinArchivos} sin XML` : ""}</small></button>
        <button type="button" className={`hp-kpi warn ${estado === "PENDIENTE" ? "on" : ""}`} onClick={() => setEstado(estado === "PENDIENTE" ? "" : "PENDIENTE")}><span>Por timbrar</span><b>{kpi.pe.length}</b><small>{dinero(kpi.s(kpi.pe))}</small></button>
        <button type="button" className={`hp-kpi ${estado === "CANCELADA" ? "on" : ""}`} onClick={() => setEstado(estado === "CANCELADA" ? "" : "CANCELADA")}><span>Canceladas</span><b>{kpi.ca.length}</b><small>{dinero(kpi.s(kpi.ca))}</small></button>
        <button type="button" className="hp-kpi gold" onClick={() => setNueva({ pago: kpi.porFacturar[0]?.id ?? null })} disabled={!kpi.porFacturar.length}>
          <span>Pagos cobrados sin factura</span><b>{kpi.porFacturar.length}</b><small>{kpi.porFacturar.length ? `${dinero(kpi.porFacturar.reduce((a, p) => a + p.monto, 0))} · facturar` : "Todo facturado"}</small>
        </button>
      </div>

      <input ref={archivoRef} type="file" accept=".pdf,.xml" hidden onChange={e => { const x = e.target.files?.[0]; if (x) subirArchivo(x) }} />
      <HojaExcel
        etiqueta="Libro de Facturas"
        columnas={COLS_FACTURAS}
        filas={visibles}
        onCelda={onCelda}
        onEliminar={eliminar}
        onAviso={t => setAviso({ tono: "bad", texto: t })}
        celda={celda}
        selectores={{ pago: opcionesPago }}
        acciones={f => <button type="button" className="hp-ico" title="Subir PDF o XML" onClick={() => { destino.current = f.id; archivoRef.current?.click() }}><Paperclip size={13} /></button>}
        anchoAcciones={70}
        filaClase={f => (f.estado === "CANCELADA" ? "ref" : "")}
        vacio={busca || estado || mes ? "Ninguna factura coincide con los filtros." : (
          <span className="lx-vacio">
            <FileUp size={22} />
            <b>Aún no hay facturas{anio ? ` en ${anio}` : ""}</b>
            <span>Registra una a mano, factura un pago cobrado, o importa de golpe los XML que ya timbraste.</span>
            <span className="lx-vacio__btns">
              <button type="button" className="btn sm gold" onClick={() => setNueva({ pago: null })}><Plus size={14} /> Nueva factura</button>
              <button type="button" className="btn sm" onClick={() => importRef.current?.click()}><Upload size={14} /> Importar XML</button>
            </span>
          </span>
        )}
      />
      <p className="hp-help">
        <b>Teclado:</b> flechas · <kbd>Enter</kbd> o doble clic para editar · <kbd>Tab</kbd> siguiente celda · <kbd>Esc</kbd> cancelar.
        En «Pago ligado» haz doble clic para elegir el pago. <Paperclip size={11} /> sube el PDF o el XML; clic derecho sobre PDF/XML para quitarlo.
        Una factura timbrada no se borra: cámbiala a <b>CANCELADA</b>.
      </p>

      {nueva && (
        <NuevaFactura pagos={pagosEstado} miembros={miembros} fiscales={fiscales} pagoInicial={nueva.pago}
          onCerrar={() => setNueva(null)}
          onCreada={f => {
            setFilas(prev => [f, ...prev.filter(x => x.id !== f.id)].sort((a, b) => b.fechaEmision.localeCompare(a.fechaEmision)))
            marcarPago(f.pagoId, true)
            setNueva(null); setSolo(null); setBusca(""); setEstado(""); setMes("")
            setAviso({ tono: "ok", texto: `Factura ${nombre(f)} de ${dinero(f.total)} registrada${f.uuid ? " (emitida)" : " · pendiente de timbrar"}` })
          }} />
      )}
      {resultado && (
        <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setResultado(null) }}>
          <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="ix-t">
            <header className="rp-head">
              <span className="rp-head__ico"><Upload size={20} /></span>
              <div className="rp-head__txt"><span className="rp-eyebrow">Importación de XML</span>
                <h2 id="ix-t" className="rp-ref" style={{ fontFamily: "inherit" }}>{resultado.filter(r => r.estado === "creada").length} de {resultado.length} registradas</h2></div>
              <button type="button" className="rp-close" onClick={() => setResultado(null)} aria-label="Cerrar"><X size={17} /></button>
            </header>
            <div className="rp-body">
              <ul className="ix-lista">
                {resultado.map((r, i) => (
                  <li key={i} className={r.estado}>
                    {r.estado === "creada" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                    <span><b>{r.archivo}</b><small>{r.detalle}</small></span>
                  </li>
                ))}
              </ul>
              <div className="rp-actions"><button type="button" className="btn gold" onClick={() => setResultado(null)}>Listo</button></div>
            </div>
          </div>
        </div>
      )}
      {historial && <HistorialCambios entidades={["facturas"]} titulo="Libro de Facturas" onCerrar={() => setHistorial(false)} />}
      {aviso && (
        <div className={`hp-toast ${aviso.tono}`} role="status">
          {aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}
          {aviso.deshacer && <button type="button" className="hp-toast__undo" onClick={aviso.deshacer}><Undo2 size={14} /> Deshacer</button>}
        </div>
      )}
    </div>
  )
}
