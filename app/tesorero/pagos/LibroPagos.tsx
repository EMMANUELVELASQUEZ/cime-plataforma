"use client"

import { plural } from "@/lib/texto"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Search, X, Plus, History, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, Undo2, Receipt, Eye, Sheet,
} from "lucide-react"
import HojaExcel, { type FilaX } from "@/components/tesoreria/HojaExcel"
import HistorialCambios from "@/components/tesoreria/HistorialCambios"
import { COLS_PAGOS, ESTADOS_PAGO } from "@/lib/libros"
import type { Columna } from "@/lib/hojaPeritos"
import NuevoPago, { type Miembro } from "./NuevoPago"

type Aviso = { tono: "ok" | "bad"; texto: string; deshacer?: () => void }
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const REV: Record<string, { t: string; tono: string }> = {
  ADJUNTO: { t: "Ver", tono: "ok" }, EN_REVISION: { t: "En revisión", tono: "info" }, RECHAZADO: { t: "Rechazado", tono: "bad" },
}

export default function LibroPagos({ filas: inicial, miembros, anio, anios, cargaPorAnio, busquedaInicial, estadoInicial, conceptos }: {
  filas: FilaX[]; miembros: Miembro[]; anio: number | null; anios: number[]; cargaPorAnio: boolean
  busquedaInicial: string; estadoInicial: string; conceptos: string[]
}) {
  const router = useRouter()
  const [filas, setFilas] = useState(inicial)
  const [busca, setBusca] = useState(busquedaInicial)
  const [estado, setEstado] = useState(estadoInicial)
  const [tipo, setTipo] = useState("")
  const [mes, setMes] = useState("")
  const [guardado, setGuardado] = useState<{ tipo: "ok" | "guardando" | "error"; texto: string }>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [pendientes, setPendientes] = useState(0)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [historial, setHistorial] = useState(false)

  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 3600); return () => clearTimeout(t) }, [aviso])
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pendientes > 0) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h)
  }, [pendientes])

  const peticion = useCallback(async (method: string, body: unknown) => {
    setPendientes(n => n + 1); setGuardado({ tipo: "guardando", texto: "Guardando…" })
    try {
      const r = await fetch("/api/tesoreria/pagos/hoja", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      setGuardado({ tipo: "ok", texto: `Guardado · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}` })
      return j
    } catch (e: any) {
      const msg = e?.message === "Failed to fetch" ? "Sin conexión: el cambio no se guardó." : e.message
      setGuardado({ tipo: "error", texto: msg }); setAviso({ tono: "bad", texto: msg })
      return null
    } finally { setPendientes(n => n - 1) }
  }, [])

  const hoy = hoyMx()
  const vencido = (f: FilaX) => f.estado === "VENCIDO" || (f.estado === "PENDIENTE" && f.vencimiento && f.vencimiento < hoy)

  const visibles = useMemo(() => {
    const q = norm(busca.trim())
    return filas.filter(f =>
      (!estado || (estado === "VENCIDO" ? vencido(f) : f.estado === estado)) &&
      (!tipo || f.tipo === tipo) &&
      (!mes || f.fecha.slice(5, 7) === mes) &&
      (!q || norm(`${f.folio} ${f.miembro} ${f.clave} ${f.concepto} ${f.factura ?? ""}`).includes(q)))
  }, [filas, busca, estado, tipo, mes]) // eslint-disable-line react-hooks/exhaustive-deps

  const kpi = useMemo(() => {
    const s = (fs: FilaX[]) => fs.reduce((a, f) => a + Number(f.monto), 0)
    const pag = visibles.filter(f => f.estado === "PAGADO"), pen = visibles.filter(f => f.estado === "PENDIENTE" && !vencido(f)), ven = visibles.filter(vencido)
    const sinFactura = pag.filter(f => !f.factura || f.facturaEstado === "CANCELADA")
    return { pag, pen, ven, sinFactura, s }
  }, [visibles]) // eslint-disable-line react-hooks/exhaustive-deps

  const onCelda = useCallback(async (f: FilaX, c: Columna, valor: unknown) => {
    setFilas(prev => prev.map(x => x.id === f.id ? { ...x, [c.key]: valor } : x))
    const j = await peticion("PATCH", { id: f.id, campo: c.key, valor })
    setFilas(prev => prev.map(x => x.id === f.id ? (j?.fila ?? f) : x))
    return !!j
  }, [peticion])

  async function eliminar(f: FilaX) {
    if (!confirm(`¿Eliminar el pago ${f.folio} de ${dinero(f.monto)} (${f.miembro})?\nPodrás deshacerlo durante unos segundos.`)) return
    const j = await peticion("DELETE", { id: f.id })
    if (!j) return
    setFilas(prev => prev.filter(x => x.id !== f.id))
    setAviso({
      tono: "ok", texto: `Pago ${f.folio} eliminado`,
      deshacer: async () => {
        setAviso(null)
        const r = await peticion("POST", { accion: "restaurar", fila: j.copia })
        if (r?.fila) { setFilas(prev => [r.fila, ...prev].sort((a, b) => b.fecha.localeCompare(a.fecha))); setAviso({ tono: "ok", texto: "Pago restaurado" }) }
      },
    })
  }

  const celda = (c: Columna, f: FilaX) => {
    if (c.key === "miembro") return <span className="lx-miembro"><b>{f.miembro}</b><small>{f.clave}</small></span>
    if (c.key === "tipo") return <span className={`lx-tipo ${f.tipo === "Perito" ? "per" : "col"}`}>{f.tipo}</span>
    if (c.key === "estado" && vencido(f) && f.estado === "PENDIENTE") return <span className="xp-sit bad" title="La fecha de vencimiento ya pasó">VENCIDO</span>
    if (c.key === "vencimiento" && f.vencimiento) return <span className={vencido(f) && f.estado !== "PAGADO" ? "hp-deuda" : undefined}>{f.vencimiento.split("-").reverse().join("/")}</span>
    if (c.key === "comprobante") {
      if (!f.comprobante) return <span className="lx-mute">—</span>
      const r = REV[f.comprobante]
      return <a className={`lx-chip ${r.tono}`} href={`/api/pagos/${f.id}/comprobante`} target="_blank" rel="noopener noreferrer"><Eye size={12} /> {r.t}</a>
    }
    if (c.key === "factura") {
      if (f.factura) return <a className={`lx-chip ${f.facturaEstado === "CANCELADA" ? "bad" : f.facturaEstado === "EMITIDA" ? "ok" : "warn"}`} href={`/tesorero/facturas?factura=${f.facturaId}`}><Receipt size={12} /> {f.factura}</a>
      if (f.estado === "PAGADO") return <a className="lx-chip ghost" href={`/tesorero/facturas?pago=${f.id}`}><Plus size={12} /> Facturar</a>
      return <span className="lx-mute">—</span>
    }
    return undefined
  }

  const qsExcel = new URLSearchParams(anio ? { anio: String(anio) } : {}).toString()
  const MESES = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]
  const NOMBRE_MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

  return (
    <div className="hp lx">
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Sheet size={20} /></span>
          <div>
            <h1>Libro de Pagos</h1>
            <p>Todos los pagos de colegiados y peritos. Captura, corrige o cancela directamente en la hoja; el miembro ve el cambio en su portal.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          <button className="btn" onClick={() => setHistorial(true)}><History size={15} /> Historial</button>
          <a className="btn" href={`/api/tesoreria/pagos/excel${qsExcel ? "?" + qsExcel : ""}`} download><FileSpreadsheet size={15} /> Descargar Excel</a>
          <button className="btn gold" onClick={() => setNuevo(true)}><Plus size={15} /> Nuevo pago</button>
        </div>
      </div>

      <div className="hp-tools">
        <label className="hp-search">
          <Search size={15} />
          <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar folio, miembro, clave o concepto…" />
          {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpiar búsqueda"><X size={14} /></button>}
        </label>
        <label className="hp-anio"><span>Año</span>
          <select className="input" value={anio ?? "todos"} onChange={e => router.push(`/tesorero/pagos${e.target.value === "todos" && !cargaPorAnio ? "" : `?anio=${e.target.value}`}`)}>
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
            {ESTADOS_PAGO.map(s => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
        <label className="hp-anio"><span>Miembro</span>
          <select className="input" value={tipo} onChange={e => setTipo(e.target.value)}>
            <option value="">Todos</option><option value="Colegiado">Colegiados</option><option value="Perito">Peritos</option>
          </select>
        </label>
        <span className={`hp-save ${guardado.tipo}`} role="status" aria-live="polite">
          {guardado.tipo === "guardando" ? <Loader2 size={14} className="rp-spin" /> : guardado.tipo === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          {guardado.texto}
        </span>
      </div>

      <div className="hp-kpis lx-kpis">
        <button type="button" className={`hp-kpi ok ${estado === "PAGADO" ? "on" : ""}`} onClick={() => setEstado(estado === "PAGADO" ? "" : "PAGADO")}><span>Cobrado</span><b>{dinero(kpi.s(kpi.pag))}</b><small>{plural(kpi.pag.length, "pago")}</small></button>
        <button type="button" className={`hp-kpi warn ${estado === "PENDIENTE" ? "on" : ""}`} onClick={() => setEstado(estado === "PENDIENTE" ? "" : "PENDIENTE")}><span>Por cobrar</span><b>{dinero(kpi.s(kpi.pen))}</b><small>{kpi.pen.length} pendientes</small></button>
        <button type="button" className={`hp-kpi bad ${estado === "VENCIDO" ? "on" : ""}`} onClick={() => setEstado(estado === "VENCIDO" ? "" : "VENCIDO")}><span>Vencido</span><b>{dinero(kpi.s(kpi.ven))}</b><small>{plural(kpi.ven.length, "pago")}</small></button>
        <a className="hp-kpi gold" href="/tesorero/facturas"><span>Cobrado sin factura</span><b>{kpi.sinFactura.length}</b><small>{dinero(kpi.s(kpi.sinFactura))} · ir a Facturas</small></a>
      </div>

      <HojaExcel
        etiqueta="Libro de Pagos"
        columnas={COLS_PAGOS}
        filas={visibles}
        onCelda={onCelda}
        onEliminar={eliminar}
        onAviso={t => setAviso({ tono: "bad", texto: t })}
        celda={celda}
        acciones={f => f.estado === "PAGADO" && !f.factura
          ? <a className="hp-ico" title="Facturar este pago" href={`/tesorero/facturas?pago=${f.id}`}><Receipt size={13} /></a>
          : null}
        anchoAcciones={70}
        filaClase={f => (f.estado === "CANCELADO" ? "ref" : "")}
        vacio={busca || estado || tipo || mes ? "Ningún pago coincide con los filtros." : <>Aún no hay pagos{anio ? ` en ${anio}` : ""}. <button type="button" className="lx-link" onClick={() => setNuevo(true)}>Registrar el primero</button></>}
      />
      <p className="hp-help">
        <b>Teclado:</b> flechas para moverte · <kbd>Enter</kbd> o doble clic para editar · <kbd>Tab</kbd> siguiente celda · <kbd>Esc</kbd> cancelar · escribe directamente para reemplazar.
        Un pago con comprobante o factura no se borra: cámbialo a <b>CANCELADO</b>.
      </p>

      {nuevo && (
        <NuevoPago miembros={miembros} conceptos={conceptos} onCerrar={() => setNuevo(false)}
          onCreado={f => {
            setFilas(prev => [f, ...prev].sort((a, b) => b.fecha.localeCompare(a.fecha)))
            setNuevo(false); setBusca(""); setEstado(""); setMes("")
            setAviso({ tono: "ok", texto: `Pago ${f.folio} de ${dinero(f.monto)} registrado a ${f.miembro}` })
          }} />
      )}
      {historial && <HistorialCambios entidades={["pagos", "pago"]} titulo="Libro de Pagos" onCerrar={() => setHistorial(false)} />}
      {aviso && (
        <div className={`hp-toast ${aviso.tono}`} role="status">
          {aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}
          {aviso.deshacer && <button type="button" className="hp-toast__undo" onClick={aviso.deshacer}><Undo2 size={14} /> Deshacer</button>}
        </div>
      )}
    </div>
  )
}
