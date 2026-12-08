"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Search, X, Plus, History, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, Undo2, Wallet, FileUp, FileText, Code2, Paperclip, Upload,
} from "lucide-react"
import HojaExcel, { type FilaX } from "@/components/tesoreria/HojaExcel"
import HistorialCambios from "@/components/tesoreria/HistorialCambios"
import { COLS_EGRESOS, ESTADOS_EGRESO, CATEGORIAS_EGRESO } from "@/lib/libros"
import type { Columna } from "@/lib/hojaPeritos"
import NuevoEgreso, { type Proveedor } from "./NuevoEgreso"

type Aviso = { tono: "ok" | "bad"; texto: string; deshacer?: () => void }
type Resultado = { archivo: string; estado: "creada" | "omitida" | "error"; detalle: string }

const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
const ordenar = (fs: FilaX[]) => fs.sort((a, b) => b.fecha.localeCompare(a.fecha))
const MESES = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]
const NOMBRE_MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

export default function LibroEgresos({ filas: inicial, proveedores: provInicial, ingresos, anio, anios }: {
  filas: FilaX[]; proveedores: Proveedor[]; ingresos: Record<string, number>; anio: number | null; anios: number[]
}) {
  const router = useRouter()
  const [filas, setFilas] = useState(inicial)
  const [busca, setBusca] = useState("")
  const [estado, setEstado] = useState("")
  const [categoria, setCategoria] = useState("")
  const [mes, setMes] = useState("")
  const [guardado, setGuardado] = useState<{ tipo: "ok" | "guardando" | "error"; texto: string }>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [pendientes, setPendientes] = useState(0)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [historial, setHistorial] = useState(false)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<Resultado[] | null>(null)
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const archivoRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const destino = useRef<string | null>(null)

  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 4200); return () => clearTimeout(t) }, [aviso])
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pendientes > 0) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h)
  }, [pendientes])

  const ok = () => setGuardado({ tipo: "ok", texto: `Guardado · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}` })
  const fallo = (msg: string) => { setGuardado({ tipo: "error", texto: msg }); setAviso({ tono: "bad", texto: msg }) }

  const peticion = useCallback(async (method: string, body: unknown) => {
    setPendientes(n => n + 1); setGuardado({ tipo: "guardando", texto: "Guardando…" })
    try {
      const r = await fetch("/api/tesoreria/egresos", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      ok(); return j
    } catch (e: any) { fallo(e?.message === "Failed to fetch" ? "Sin conexión: el cambio no se guardó." : e.message); return null }
    finally { setPendientes(n => n - 1) }
  }, [])

  const reemplazar = (f: FilaX) => setFilas(prev => prev.map(x => x.id === f.id ? f : x))
  const agregar = (nuevas: FilaX[]) => setFilas(prev => ordenar([...nuevas, ...prev.filter(x => !nuevas.some(n => n.id === x.id))]))

  // Proveedores conocidos (para autocompletar), incluidos los que se agreguen en esta sesión
  const proveedores = useMemo(() => {
    const m = new Map(provInicial.map(p => [p.proveedor.toLowerCase(), p]))
    for (const f of filas) if (!m.has(String(f.proveedor).toLowerCase())) m.set(String(f.proveedor).toLowerCase(), { proveedor: f.proveedor, rfc: f.rfc, categoria: f.categoria })
    return Array.from(m.values()).sort((a, b) => a.proveedor.localeCompare(b.proveedor))
  }, [provInicial, filas])

  const visibles = useMemo(() => {
    const q = norm(busca.trim())
    return filas.filter(f =>
      (!estado || f.estado === estado) && (!categoria || f.categoria === categoria) && (!mes || f.fecha.slice(5, 7) === mes) &&
      (!q || norm(`${f.proveedor} ${f.rfc ?? ""} ${f.concepto} ${f.categoria} ${f.referencia ?? ""} ${f.uuid ?? ""} ${f.notas ?? ""}`).includes(q)))
  }, [filas, busca, estado, categoria, mes])

  const kpi = useMemo(() => {
    const s = (fs: FilaX[]) => fs.reduce((a, f) => a + Number(f.total), 0)
    const pag = visibles.filter(f => f.estado === "PAGADO"), pen = visibles.filter(f => f.estado === "PENDIENTE")
    const sinComprobante = pag.filter(f => !f.archivos.length)
    const porCat = new Map<string, number>()
    for (const f of pag) porCat.set(f.categoria, (porCat.get(f.categoria) ?? 0) + Number(f.total))
    const top = Array.from(porCat.entries()).sort((a, b) => b[1] - a[1])[0] ?? null
    // Ingresos del mismo periodo (por mes «AAAA-MM»), para el balance
    const ing = Object.entries(ingresos).filter(([k]) => (!anio || k.startsWith(String(anio))) && (!mes || k.slice(5, 7) === mes)).reduce((a, [, v]) => a + v, 0)
    return { pag, pen, sinComprobante, top, s, ing }
  }, [visibles, ingresos, anio, mes])
  const balance = kpi.ing - kpi.s(kpi.pag)

  const onCelda = useCallback(async (f: FilaX, c: Columna, valor: unknown) => {
    setFilas(prev => prev.map(x => x.id === f.id ? { ...x, [c.key]: valor } : x))
    const j = await peticion("PATCH", { id: f.id, campo: c.key, valor })
    reemplazar(j?.fila ?? f)
    return !!j
  }, [peticion])

  async function eliminar(f: FilaX) {
    if (!confirm(`¿Eliminar el gasto «${f.concepto}» de ${dinero(f.total)} (${f.proveedor})?${f.archivos.length ? "\nTambién se borrarán su PDF/XML." : ""}\nPodrás deshacerlo durante unos segundos.`)) return
    const j = await peticion("DELETE", { id: f.id })
    if (!j) return
    setFilas(prev => prev.filter(x => x.id !== f.id))
    setAviso({
      tono: "ok", texto: "Gasto eliminado",
      deshacer: async () => {
        setAviso(null)
        const r = await peticion("POST", { accion: "restaurar", fila: j.copia })
        if (r?.fila) { agregar([r.fila]); setAviso({ tono: "ok", texto: f.archivos.length ? "Gasto restaurado · vuelve a subir su PDF/XML" : "Gasto restaurado" }) }
      },
    })
  }

  async function subirArchivo(file: File) {
    const id = destino.current
    if (!id) return
    setSubiendo(id); setGuardado({ tipo: "guardando", texto: "Subiendo archivo…" })
    try {
      const fd = new FormData(); fd.append("archivo", file)
      const r = await fetch(`/api/tesoreria/egresos/${id}/archivo`, { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo subir el archivo.")
      if (j.fila) reemplazar(j.fila)
      ok()
      const xml = /\.xml$/i.test(file.name)
      setAviso({ tono: j.avisos?.length ? "bad" : "ok", texto: j.avisos?.length ? j.avisos.join(" ") : xml ? "XML aplicado: el gasto se actualizó con los datos de la factura del proveedor" : "PDF adjuntado" })
    } catch (e: any) { fallo(e.message) }
    finally { setSubiendo(null); destino.current = null; if (archivoRef.current) archivoRef.current.value = "" }
  }

  async function quitarArchivo(f: FilaX, tipo: string) {
    if (!confirm(`¿Quitar el ${tipo} de este gasto?`)) return
    const r = await fetch(`/api/tesoreria/egresos/${f.id}/archivo?tipo=${tipo}`, { method: "DELETE" })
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
      const r = await fetch("/api/tesoreria/egresos/importar", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo importar.")
      if (j.filas?.length) agregar(j.filas)
      setResultado(j.resultado); ok()
    } catch (e: any) { fallo(e.message) }
    finally { setImportando(false); if (importRef.current) importRef.current.value = "" }
  }

  const celda = (c: Columna, f: FilaX) => {
    if (c.key === "proveedor") return <span className="lx-miembro"><b>{f.proveedor}</b>{f.rfc && <small className="mono">{f.rfc}</small>}</span>
    if (c.key === "uuid") return f.uuid ? <span className="mono lx-uuid" title={f.uuid}>{f.uuid}</span> : <span className="lx-mute">Sin factura</span>
    if (c.key === "archivos") {
      const pdf = f.archivos.find((a: any) => a.tipo === "PDF"), xml = f.archivos.find((a: any) => a.tipo === "XML")
      if (subiendo === f.id) return <span className="lx-mute"><Loader2 size={12} className="rp-spin" /> Subiendo…</span>
      return (
        <span className="lx-files">
          {pdf ? <a className="lx-chip ok" href={`/api/tesoreria/egresos/archivo/${pdf.id}`} target="_blank" rel="noopener noreferrer" title={`${pdf.nombre} · clic derecho para quitar`} onContextMenu={e => { e.preventDefault(); quitarArchivo(f, "PDF") }}><FileText size={12} /> PDF</a> : <span className="lx-chip off" title="Sin PDF">PDF</span>}
          {xml ? <a className="lx-chip ok" href={`/api/tesoreria/egresos/archivo/${xml.id}`} title={`${xml.nombre} · clic derecho para quitar`} onContextMenu={e => { e.preventDefault(); quitarArchivo(f, "XML") }}><Code2 size={12} /> XML</a> : <span className="lx-chip off" title="Sin XML">XML</span>}
        </span>
      )
    }
    return undefined
  }

  const filtrando = !!(busca || estado || categoria || mes)

  return (
    <div className="hp lx">
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Wallet size={20} /></span>
          <div>
            <h1>Libro de Egresos</h1>
            <p>Gastos del Colegio por categoría, con su factura de proveedor. Sube el XML y la fila se llena sola; el balance resta estos gastos a lo cobrado.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          <button className="btn" onClick={() => setHistorial(true)}><History size={15} /> Historial</button>
          <a className="btn" href={`/api/tesoreria/egresos/excel${anio ? `?anio=${anio}` : ""}`} download><FileSpreadsheet size={15} /> Descargar Excel</a>
          <input ref={importRef} type="file" accept=".xml,.pdf" multiple hidden onChange={e => e.target.files?.length && importar(e.target.files)} />
          <button className="btn" onClick={() => importRef.current?.click()} disabled={importando}>{importando ? <Loader2 size={15} className="rp-spin" /> : <Upload size={15} />} Importar XML</button>
          <button className="btn gold" onClick={() => setNuevo(true)}><Plus size={15} /> Nuevo gasto</button>
        </div>
      </div>

      <div className="hp-tools">
        <label className="hp-search">
          <Search size={15} />
          <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar proveedor, RFC, concepto o referencia…" />
          {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpiar búsqueda"><X size={14} /></button>}
        </label>
        <label className="hp-anio"><span>Año</span>
          <select className="input" value={anio ?? "todos"} onChange={e => router.push(`/tesorero/egresos?anio=${e.target.value}`)}>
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
        <label className="hp-anio"><span>Categoría</span>
          <select className="input" value={categoria} onChange={e => setCategoria(e.target.value)}>
            <option value="">Todas</option>
            {CATEGORIAS_EGRESO.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="hp-anio"><span>Estado</span>
          <select className="input" value={estado} onChange={e => setEstado(e.target.value)}>
            <option value="">Todos</option>
            {ESTADOS_EGRESO.map(s => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
        <span className={`hp-save ${guardado.tipo}`} role="status" aria-live="polite">
          {guardado.tipo === "guardando" ? <Loader2 size={14} className="rp-spin" /> : guardado.tipo === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          {guardado.texto}
        </span>
      </div>

      <div className="hp-kpis lx-kpis">
        <button type="button" className={`hp-kpi bad ${estado === "PAGADO" ? "on" : ""}`} onClick={() => setEstado(estado === "PAGADO" ? "" : "PAGADO")}><span>Gastado</span><b>{dinero(kpi.s(kpi.pag))}</b><small>{kpi.pag.length} gasto{kpi.pag.length !== 1 ? "s" : ""}{kpi.top ? ` · mayor: ${kpi.top[0].split(" (")[0]}` : ""}</small></button>
        <button type="button" className={`hp-kpi warn ${estado === "PENDIENTE" ? "on" : ""}`} onClick={() => setEstado(estado === "PENDIENTE" ? "" : "PENDIENTE")}><span>Por pagar</span><b>{dinero(kpi.s(kpi.pen))}</b><small>{kpi.pen.length} pendiente{kpi.pen.length !== 1 ? "s" : ""}</small></button>
        <div className={`hp-kpi ${balance >= 0 ? "ok" : "bad"}`} title="Ingresos cobrados (pagos PAGADO + libro de peritos) menos gastos pagados, en el mismo periodo">
          <span>Balance {mes ? NOMBRE_MES[Number(mes) - 1].toLowerCase() : anio ?? "total"}</span><b>{dinero(balance)}</b><small>Ingresos {dinero(kpi.ing)} − gastos</small>
        </div>
        <div className={`hp-kpi ${kpi.sinComprobante.length ? "warn" : ""}`}><span>Sin comprobante</span><b>{kpi.sinComprobante.length}</b><small>{kpi.sinComprobante.length ? `${dinero(kpi.s(kpi.sinComprobante))} sin PDF ni XML` : "Todos con respaldo"}</small></div>
      </div>
      {categoria && <p className="hp-help" style={{ marginTop: -4 }}>Balance calculado sobre los gastos de «{categoria}» únicamente.</p>}

      <input ref={archivoRef} type="file" accept=".pdf,.xml" hidden onChange={e => { const x = e.target.files?.[0]; if (x) subirArchivo(x) }} />
      <HojaExcel
        etiqueta="Libro de Egresos"
        columnas={COLS_EGRESOS}
        filas={visibles}
        onCelda={onCelda}
        onEliminar={eliminar}
        onAviso={t => setAviso({ tono: "bad", texto: t })}
        celda={celda}
        acciones={f => <button type="button" className="hp-ico" title="Subir PDF o XML" onClick={() => { destino.current = f.id; archivoRef.current?.click() }}><Paperclip size={13} /></button>}
        anchoAcciones={70}
        filaClase={f => (f.estado === "CANCELADO" ? "ref" : "")}
        vacio={filtrando ? "Ningún gasto coincide con los filtros." : (
          <span className="lx-vacio">
            <FileUp size={22} />
            <b>Aún no hay gastos{anio ? ` en ${anio}` : ""}</b>
            <span>Registra un gasto a mano o importa de golpe los XML de las facturas de tus proveedores.</span>
            <span className="lx-vacio__btns">
              <button type="button" className="btn sm gold" onClick={() => setNuevo(true)}><Plus size={14} /> Nuevo gasto</button>
              <button type="button" className="btn sm" onClick={() => importRef.current?.click()}><Upload size={14} /> Importar XML</button>
            </span>
          </span>
        )}
      />
      <p className="hp-help">
        <b>Teclado:</b> flechas · <kbd>Enter</kbd> o doble clic para editar · <kbd>Tab</kbd> siguiente celda · <kbd>Esc</kbd> cancelar.
        <Paperclip size={11} /> sube el PDF o el XML; clic derecho sobre PDF/XML para quitarlo.
        Un gasto con factura timbrada no se borra: cámbialo a <b>CANCELADO</b>.
      </p>

      {nuevo && (
        <NuevoEgreso proveedores={proveedores}
          onCerrar={() => setNuevo(false)}
          onCreado={(f, detalle) => {
            agregar([f]); setNuevo(false); setBusca(""); setEstado(""); setCategoria(""); setMes("")
            setAviso({ tono: "ok", texto: detalle ? `Gasto registrado desde XML · ${detalle}` : `Gasto de ${dinero(f.total)} registrado (${f.categoria})` })
          }} />
      )}
      {resultado && (
        <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setResultado(null) }}>
          <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="ie-t">
            <header className="rp-head">
              <span className="rp-head__ico"><Upload size={20} /></span>
              <div className="rp-head__txt"><span className="rp-eyebrow">Importación de XML de proveedores</span>
                <h2 id="ie-t" className="rp-ref" style={{ fontFamily: "inherit" }}>{resultado.filter(r => r.estado === "creada").length} de {resultado.length} registrados</h2></div>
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
              <p className="ap-nota">La categoría se tomó del último gasto con ese proveedor o se dedujo del concepto. Puedes cambiarla en la hoja.</p>
              <div className="rp-actions"><button type="button" className="btn gold" onClick={() => setResultado(null)}>Listo</button></div>
            </div>
          </div>
        </div>
      )}
      {historial && <HistorialCambios entidades={["egresos"]} titulo="Libro de Egresos" onCerrar={() => setHistorial(false)} />}
      {aviso && (
        <div className={`hp-toast ${aviso.tono}`} role="status">
          {aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}
          {aviso.deshacer && <button type="button" className="hp-toast__undo" onClick={aviso.deshacer}><Undo2 size={14} /> Deshacer</button>}
        </div>
      )}
    </div>
  )
}
