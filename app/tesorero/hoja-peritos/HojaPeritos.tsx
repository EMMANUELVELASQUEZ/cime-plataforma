"use client"

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  Sheet, Search, Plus, Trash2, ChevronDown, ChevronRight, FileSpreadsheet, Wallet, CheckCircle2,
  Loader2, AlertTriangle, ScrollText, ChevronsDownUp, ChevronsUpDown, Info, X,
} from "lucide-react"
import { HOJAS, HOJA_IDS, interpretar, situacion, type Columna, type HojaId } from "@/lib/hojaPeritos"
import RegistrarPago from "./RegistrarPago"

export type Fila = Record<string, any> & { id: string }
export interface PeritoHoja {
  id: string
  nombre: string
  numeroPerito: string | null
  estado: string
  filas: Record<HojaId, Fila[]>
}

const dinero = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const letra = (i: number) => String.fromCharCode(65 + i)
const TODOS = "__todos__"

/** Total que cuenta para cada columna sumable (en Movimientos solo suman los marcados «Sí»). */
function sumar(hoja: HojaId, filas: Fila[], key: string) {
  return filas.reduce((s, f) => s + (hoja === "movimientos" && !f.contabilizar ? 0 : Number(f[key] ?? 0)), 0)
}

function mostrar(col: Columna, f: Fila) {
  const v = f[col.key]
  if (col.key === "estado") return null // se pinta como chip
  if (col.tipo === "dinero" || (col.tipo === "calculado" && col.key === "saldo")) return dinero(v)
  if (col.tipo === "bool") return v ? "Sí" : "No"
  return v === null || v === undefined ? "" : String(v)
}

type Sel = { peritoId: string; filaId: string; col: number }
type Guardado = { tipo: "ok" | "guardando" | "error"; texto: string }

export default function HojaPeritos({ peritos: inicial, hojaInicial, peritoInicial }: {
  peritos: PeritoHoja[]
  hojaInicial: HojaId
  peritoInicial: string | null
}) {
  const [peritos, setPeritos] = useState(inicial)
  const [hoja, setHoja] = useState<HojaId>(hojaInicial)
  const [filtro, setFiltro] = useState<string>(peritoInicial ?? TODOS)
  const [busca, setBusca] = useState("")
  const [contraidos, setContraidos] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState<Sel | null>(null)
  const [edit, setEdit] = useState<string | null>(null) // texto en edición de la celda seleccionada
  const [guardado, setGuardado] = useState<Guardado>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [pendientes, setPendientes] = useState(0)
  const [aviso, setAviso] = useState<{ tono: "ok" | "bad"; texto: string } | null>(null)
  const [pago, setPago] = useState<{ peritoId: string | null } | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null)
  const editRef = useRef<{ s: Sel; val: string } | null>(null)
  const seleccionarTodo = useRef(true) // al editar con Enter/doble clic se selecciona el valor; al teclear, no

  const def = HOJAS[hoja]
  const cols = def.columnas

  // URL compartible (?perito=&hoja=) sin recargar
  useEffect(() => {
    const u = new URL(window.location.href)
    u.searchParams.set("hoja", hoja)
    if (filtro === TODOS) u.searchParams.delete("perito"); else u.searchParams.set("perito", filtro)
    window.history.replaceState(null, "", u.toString())
  }, [hoja, filtro])

  useEffect(() => { if (aviso) { const t = setTimeout(() => setAviso(null), 3200); return () => clearTimeout(t) } }, [aviso])
  useEffect(() => { setSel(null); setEdit(null); editRef.current = null }, [hoja, filtro])

  // Aviso al salir con cambios guardándose
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pendientes > 0) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", h)
    return () => window.removeEventListener("beforeunload", h)
  }, [pendientes])

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    return peritos.filter(p => (filtro === TODOS || p.id === filtro) &&
      (!q || p.nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)))
  }, [peritos, filtro, busca])

  // Filas navegables con el teclado (las de grupos contraídos no cuentan)
  const plano = useMemo(() => visibles.flatMap(p => contraidos.has(p.id) ? [] : p.filas[hoja].map(f => ({ peritoId: p.id, filaId: f.id }))), [visibles, contraidos, hoja])
  const numeroFila = useMemo(() => new Map(plano.map((x, i) => [x.filaId, i + 1])), [plano])

  const filaSel = sel ? peritos.find(p => p.id === sel.peritoId)?.filas[hoja].find(f => f.id === sel.filaId) : null
  const colSel = sel ? cols[sel.col] : null

  const reemplazarFila = useCallback((h: HojaId, peritoId: string, fila: Fila | null, filaId: string) => {
    setPeritos(prev => prev.map(p => p.id !== peritoId ? p : {
      ...p, filas: { ...p.filas, [h]: fila ? p.filas[h].map(f => f.id === filaId ? fila : f) : p.filas[h].filter(f => f.id !== filaId) },
    }))
  }, [])

  const peticion = useCallback(async (method: string, body: unknown) => {
    setPendientes(n => n + 1)
    setGuardado({ tipo: "guardando", texto: "Guardando…" })
    try {
      const r = await fetch("/api/tesoreria/peritos/hoja", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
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

  /** Guarda una celda: valida, actualiza en pantalla al instante y confirma con el servidor. */
  const guardarCelda = useCallback(async (s: Sel, crudo: unknown) => {
    const col = cols[s.col]
    const p = peritos.find(x => x.id === s.peritoId)
    const anterior = p?.filas[hoja].find(f => f.id === s.filaId)
    if (!col || !anterior) return true
    const v = interpretar(col, crudo)
    if (!v.ok) { setAviso({ tono: "bad", texto: v.error }); return false }
    if (v.valor === anterior[col.key] || (v.valor === null && (anterior[col.key] === null || anterior[col.key] === undefined))) return true
    reemplazarFila(hoja, s.peritoId, { ...anterior, [col.key]: v.valor }, s.filaId)
    const j = await peticion("PATCH", { hoja, id: s.filaId, campo: col.key, valor: v.valor })
    reemplazarFila(hoja, s.peritoId, j?.fila ?? anterior, s.filaId)
    return true
  }, [cols, peritos, hoja, peticion, reemplazarFila])

  const mover = useCallback((dFila: number, dCol: number) => {
    setSel(cur => {
      if (!cur) return plano[0] ? { ...plano[0], col: 0 } : null
      const i = plano.findIndex(x => x.filaId === cur.filaId)
      const ni = Math.min(plano.length - 1, Math.max(0, i + dFila))
      const nc = Math.min(cols.length - 1, Math.max(0, cur.col + dCol))
      return plano[ni] ? { ...plano[ni], col: nc } : cur
    })
  }, [plano, cols.length])

  const empezarEdicion = useCallback((inicialTexto?: string) => {
    if (!sel || !filaSel || !colSel) return
    if (colSel.tipo === "calculado") { setAviso({ tono: "bad", texto: `«${colSel.label}» se calcula automáticamente.` }); return }
    if (colSel.tipo === "bool") { guardarCelda(sel, !filaSel[colSel.key]); return }
    const v = filaSel[colSel.key]
    const texto = inicialTexto ?? (v === null || v === undefined ? "" : String(v))
    seleccionarTodo.current = inicialTexto === undefined
    editRef.current = { s: sel, val: texto }
    setEdit(texto)
  }, [sel, filaSel, colSel, guardarCelda])

  const cambiarEdicion = (val: string) => { if (editRef.current) editRef.current.val = val; setEdit(val) }
  const cancelarEdicion = () => { editRef.current = null; setEdit(null); gridRef.current?.focus() }

  /** Confirma la edición en curso (una sola vez aunque coincidan clic y pérdida de foco). */
  async function confirmarEdicion(dFila: number, dCol: number, enfocar = true) {
    const cur = editRef.current
    if (!cur) return
    editRef.current = null
    setEdit(null)
    // Como en Excel: se avanza de celda al instante y el guardado ocurre en segundo plano
    if (dFila || dCol) mover(dFila, dCol)
    if (enfocar) gridRef.current?.focus()
    const ok = await guardarCelda(cur.s, cur.val)
    if (!ok) { setSel(cur.s); seleccionarTodo.current = false; editRef.current = cur; setEdit(cur.val) }
  }

  useLayoutEffect(() => {
    if (edit === null) return
    const el = inputRef.current
    el?.focus()
    if (el instanceof HTMLInputElement) {
      if (seleccionarTodo.current) el.select()
      else el.setSelectionRange(el.value.length, el.value.length)
    }
  }, [edit === null]) // eslint-disable-line react-hooks/exhaustive-deps

  // Mantener visible la celda seleccionada
  useEffect(() => {
    if (!sel) return
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${sel.filaId}:${sel.col}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [sel])

  function onKeyGrid(e: React.KeyboardEvent) {
    if (pago) return
    if (edit !== null) {
      // Teclas que llegan antes de que el cuadro de edición tome el foco
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); cambiarEdicion(edit + e.key) }
      return
    }
    if (!sel) { if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter"].includes(e.key)) { e.preventDefault(); mover(0, 0) } return }
    const k = e.key
    if (k === "ArrowDown") { e.preventDefault(); mover(1, 0) }
    else if (k === "ArrowUp") { e.preventDefault(); mover(-1, 0) }
    else if (k === "ArrowRight" || (k === "Tab" && !e.shiftKey)) { e.preventDefault(); mover(0, 1) }
    else if (k === "ArrowLeft" || (k === "Tab" && e.shiftKey)) { e.preventDefault(); mover(0, -1) }
    else if (k === "Enter" || k === "F2") { e.preventDefault(); empezarEdicion() }
    else if (k === " " && colSel?.tipo === "bool") { e.preventDefault(); empezarEdicion() }
    else if ((k === "Delete" || k === "Backspace") && colSel && colSel.tipo !== "calculado") {
      e.preventDefault()
      if (colSel.requerido) setAviso({ tono: "bad", texto: `«${colSel.label}» no puede quedar vacío.` })
      else guardarCelda(sel, "")
    }
    else if (k === "Escape") setSel(null)
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && colSel && colSel.tipo !== "bool" && colSel.tipo !== "opcion") { e.preventDefault(); empezarEdicion(k) }
  }

  async function agregarFila(peritoId: string) {
    setContraidos(prev => { const n = new Set(prev); n.delete(peritoId); return n })
    const j = await peticion("POST", { accion: "fila", hoja, usuarioId: peritoId })
    if (!j?.fila) return
    setPeritos(prev => prev.map(p => p.id !== peritoId ? p : { ...p, filas: { ...p.filas, [hoja]: [...p.filas[hoja], j.fila] } }))
    const colTexto = cols.findIndex(c => c.requerido && c.tipo === "texto" && !["periodo"].includes(c.key))
    const c = colTexto >= 0 ? colTexto : 0
    const s0 = { peritoId, filaId: j.fila.id, col: c }
    setSel(s0)
    const texto = String(j.fila[cols[c].key] ?? "")
    seleccionarTodo.current = true
    editRef.current = { s: s0, val: texto }
    setTimeout(() => setEdit(texto), 0)
  }

  async function eliminarFila(peritoId: string, f: Fila) {
    const nombre = f.concepto ?? f.nombre ?? f.pericia ?? "esta fila"
    if (!confirm(`¿Eliminar «${String(nombre).split("\n")[0]}»?\nEsta acción no se puede deshacer.`)) return
    const j = await peticion("DELETE", { hoja, id: f.id })
    if (!j) return
    reemplazarFila(hoja, peritoId, null, f.id)
    if (sel?.filaId === f.id) setSel(null)
    setAviso({ tono: "ok", texto: "Fila eliminada" })
  }

  const toggleGrupo = (id: string) => setContraidos(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })

  // Indicadores de la selección actual
  const todasFilas = visibles.flatMap(p => p.filas[hoja])
  const kpis = (() => {
    if (hoja === "movimientos") {
      const suman = todasFilas.filter(f => f.contabilizar)
      return [
        { l: "Inversión acumulada", v: dinero(sumar("movimientos", todasFilas, "total")), t: "gold" },
        { l: "Movimientos", v: String(todasFilas.length), s: `${todasFilas.length - suman.length} de referencia` },
        { l: "Peritos", v: String(visibles.length) },
      ]
    }
    if (hoja === "adeudos") {
      const saldo = sumar("adeudos", todasFilas, "saldo")
      return [
        { l: "Esperado", v: dinero(sumar("adeudos", todasFilas, "monto")) },
        { l: "Registrado", v: dinero(sumar("adeudos", todasFilas, "pagado")), t: "ok" },
        { l: "Saldo pendiente", v: dinero(saldo), t: saldo > 0 ? "bad" : "ok", s: `${todasFilas.filter(f => Number(f.saldo) > 0).length} conceptos con saldo` },
      ]
    }
    if (hoja === "cursos") return [{ l: "Cursos registrados", v: String(todasFilas.length) }, { l: "Peritos", v: String(visibles.length) }]
    return [
      { l: "Pericias", v: String(todasFilas.length) },
      { l: "Validadas", v: String(todasFilas.filter(f => f.validacion === "VALIDADO").length), t: "ok" },
      { l: "Pendientes", v: String(todasFilas.filter(f => f.validacion === "PENDIENTE").length), t: "warn" },
    ]
  })()

  const totalAncho = 46 + cols.reduce((s, c) => s + c.ancho, 0) + 44
  const refCelda = sel && colSel ? `${letra(sel.col)}${numeroFila.get(sel.filaId) ?? ""}` : ""
  const peritoSel = filtro !== TODOS ? peritos.find(p => p.id === filtro) : null

  return (
    <div className="hp">
      {/* ── Encabezado ── */}
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Sheet size={20} /></span>
          <div>
            <h1>Hoja de Peritos</h1>
            <p>Captura y edición del libro de expedientes, agrupado por perito. Cada cambio se guarda al instante.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          {peritoSel && <Link className="btn" href={`/tesorero/cobranza-peritos/${peritoSel.id}`}><ScrollText size={15} /> Ver expediente</Link>}
          <a className="btn" href={peritoSel ? `/api/tesoreria/peritos/excel?perito=${peritoSel.id}` : "/api/tesoreria/peritos/excel"} download>
            <FileSpreadsheet size={15} /> Descargar Excel
          </a>
          <button className="btn gold" onClick={() => setPago({ peritoId: peritoSel?.id ?? null })}><Wallet size={15} /> Registrar pago</button>
        </div>
      </div>

      {/* ── Barra de herramientas ── */}
      <div className="hp-tools">
        <label className="hp-select">
          <span className="sr-only">Perito</span>
          <select className="input" value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value={TODOS}>Todos los peritos ({peritos.length})</option>
            {peritos.map(p => <option key={p.id} value={p.id}>{p.nombre}{p.numeroPerito ? ` · No. ${p.numeroPerito}` : ""}</option>)}
          </select>
        </label>
        {filtro === TODOS && (
          <label className="hp-search">
            <Search size={15} />
            <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar perito por nombre…" />
            {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpiar búsqueda"><X size={14} /></button>}
          </label>
        )}
        {filtro === TODOS && (
          <div className="hp-tools__grp">
            <button className="btn sm ghost" onClick={() => setContraidos(new Set())} title="Expandir todos"><ChevronsUpDown size={14} /> Expandir</button>
            <button className="btn sm ghost" onClick={() => setContraidos(new Set(visibles.map(p => p.id)))} title="Contraer todos"><ChevronsDownUp size={14} /> Contraer</button>
          </div>
        )}
        <span className={`hp-save ${guardado.tipo}`} role="status" aria-live="polite">
          {guardado.tipo === "guardando" ? <Loader2 size={14} className="rp-spin" /> : guardado.tipo === "ok" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          {guardado.texto}
        </span>
      </div>

      <div className="hp-kpis">
        {kpis.map(k => <div key={k.l} className={`hp-kpi ${k.t ?? ""}`}><span>{k.l}</span><b>{k.v}</b>{k.s && <small>{k.s}</small>}</div>)}
      </div>

      {/* ── Barra de fórmula ── */}
      <div className="hp-fx">
        <span className="hp-fx__ref mono">{refCelda || "—"}</span>
        <span className="hp-fx__lbl">{colSel ? colSel.label : "Selecciona una celda"}</span>
        <span className="hp-fx__val">
          {filaSel && colSel ? (colSel.key === "estado" ? situacion(filaSel as any).label : mostrar(colSel, filaSel)) : ""}
          {colSel?.ayuda && <i title={colSel.ayuda}><Info size={13} /> {colSel.ayuda}</i>}
        </span>
      </div>

      {/* ── Cuadrícula ── */}
      <div className="hp-grid" ref={gridRef} tabIndex={0} onKeyDown={onKeyGrid} aria-label={`Hoja ${def.titulo}`} role="grid">
        <table style={{ width: totalAncho, minWidth: "100%" }}>
          <colgroup>
            <col style={{ width: 46 }} />
            {cols.map(c => <col key={c.key} style={{ width: c.ancho }} />)}
            <col style={{ width: 44 }} />
          </colgroup>
          <thead>
            <tr className="hp-letras">
              <th aria-hidden />
              {cols.map((c, i) => <th key={c.key} className={sel?.col === i ? "on" : ""}>{letra(i)}</th>)}
              <th aria-hidden />
            </tr>
            <tr className="hp-heads">
              <th>#</th>
              {cols.map(c => <th key={c.key} className={c.tipo === "dinero" || c.key === "saldo" ? "r" : c.tipo === "bool" || c.key === "estado" ? "c" : ""} title={c.ayuda}>{c.label}</th>)}
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {visibles.map(p => {
              const filas = p.filas[hoja]
              const cerrado = contraidos.has(p.id)
              return (
                <Fragment key={p.id}>
                  <tr className="hp-grupo">
                    <td colSpan={cols.length + 2}>
                      <div className="hp-grupo__in">
                        <button type="button" className="hp-grupo__tg" onClick={() => toggleGrupo(p.id)} aria-expanded={!cerrado}>
                          {cerrado ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                          <b>{p.nombre}</b>
                        </button>
                        <span className="hp-grupo__meta">{p.numeroPerito ? `No. ${p.numeroPerito} · ` : ""}{filas.length} fila{filas.length !== 1 ? "s" : ""}</span>
                        <span className="hp-grupo__sum">
                          {cols.filter(c => c.suma).map(c => <span key={c.key}>{c.label}: <b className="mono">{dinero(sumar(hoja, filas, c.key))}</b></span>)}
                        </span>
                        <span className="hp-grupo__acts">
                          <button type="button" className="hp-ico" title={`Agregar fila a ${p.nombre}`} onClick={() => agregarFila(p.id)}><Plus size={14} /></button>
                          <button type="button" className="hp-ico" title={`Registrar pago de ${p.nombre}`} onClick={() => setPago({ peritoId: p.id })}><Wallet size={14} /></button>
                        </span>
                      </div>
                    </td>
                  </tr>
                  {!cerrado && filas.map(f => (
                    <tr key={f.id} className={`hp-fila ${hoja === "movimientos" && !f.contabilizar ? "ref" : ""} ${sel?.filaId === f.id ? "sel" : ""}`}>
                      <td className="hp-n">{numeroFila.get(f.id)}</td>
                      {cols.map((c, ci) => {
                        const activa = sel?.filaId === f.id && sel.col === ci
                        const cls = [c.tipo === "dinero" || c.key === "saldo" ? "r mono" : "", c.tipo === "bool" || c.key === "estado" ? "c" : "", c.tipo === "calculado" ? "calc" : "", activa ? "act" : ""].join(" ")
                        return (
                          <td key={c.key} className={cls} data-cell={`${f.id}:${ci}`}
                            onMouseDown={() => { if (!activa) { confirmarEdicion(0, 0, false); setSel({ peritoId: p.id, filaId: f.id, col: ci }) } }}
                            onDoubleClick={() => empezarEdicion()}>
                            {activa && edit !== null ? (
                              c.tipo === "opcion" ? (
                                <select ref={el => { inputRef.current = el }} className="hp-in" value={edit}
                                  onChange={e => { cambiarEdicion(e.target.value); confirmarEdicion(0, 0) }}
                                  onBlur={() => confirmarEdicion(0, 0, false)}
                                  onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); cancelarEdicion() } }}>
                                  <option value="">—</option>
                                  {c.opciones!.map(o => <option key={o}>{o}</option>)}
                                </select>
                              ) : (
                                <input ref={el => { inputRef.current = el }} className={`hp-in ${c.tipo === "dinero" ? "r" : ""}`} value={edit}
                                  inputMode={c.tipo === "dinero" ? "decimal" : c.tipo === "entero" ? "numeric" : undefined}
                                  onChange={e => cambiarEdicion(e.target.value)}
                                  onBlur={() => confirmarEdicion(0, 0, false)}
                                  onKeyDown={e => {
                                    if (e.key === "Enter") { e.preventDefault(); confirmarEdicion(1, 0) }
                                    else if (e.key === "Tab") { e.preventDefault(); confirmarEdicion(0, e.shiftKey ? -1 : 1) }
                                    else if (e.key === "Escape") { e.preventDefault(); cancelarEdicion() }
                                  }} />
                              )
                            ) : c.key === "estado" ? (
                              (() => { const s = situacion(f as any); return <span className={`xp-sit ${s.tone}`}>{s.label}</span> })()
                            ) : c.tipo === "bool" ? (
                              <span className={`hp-bool ${f[c.key] ? "si" : "no"}`}>{f[c.key] ? "Sí" : "No"}</span>
                            ) : (
                              <span className={c.key === "saldo" && Number(f.saldo) > 0 ? "hp-deuda" : undefined}>{mostrar(c, f)}</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="hp-del">
                        <button type="button" className="hp-ico bad" title="Eliminar fila" onClick={() => eliminarFila(p.id, f)}><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                  {!cerrado && (
                    <tr className="hp-add">
                      <td />
                      <td colSpan={cols.length + 1}>
                        <button type="button" onClick={() => agregarFila(p.id)}><Plus size={13} /> Agregar fila a {p.nombre.split(" ").slice(0, 2).join(" ")}</button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
            {!visibles.length && (
              <tr><td colSpan={cols.length + 2} className="hp-vacio">Ningún perito coincide con «{busca}».</td></tr>
            )}
          </tbody>
          {cols.some(c => c.suma) && visibles.length > 1 && (
            <tfoot>
              <tr>
                <td />
                {cols.map((c, i) => (
                  <td key={c.key} className={c.suma ? "r mono" : ""}>
                    {c.suma ? dinero(sumar(hoja, todasFilas, c.key)) : i === 0 ? "TOTAL GENERAL" : ""}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* ── Pestañas de hojas (como en Excel) ── */}
      <div className="hp-tabs" role="tablist">
        {HOJA_IDS.map(h => (
          <button key={h} role="tab" aria-selected={h === hoja} className={h === hoja ? "on" : ""} onClick={() => setHoja(h)}>
            {HOJAS[h].corto}
            <small>{visibles.reduce((s, p) => s + p.filas[h].length, 0)}</small>
          </button>
        ))}
        <span className="hp-tabs__desc">{def.descripcion}</span>
      </div>
      <p className="hp-help">
        <b>Teclado:</b> flechas para moverte · <kbd>Enter</kbd> o doble clic para editar · <kbd>Tab</kbd> siguiente celda ·
        <kbd>Esc</kbd> cancelar · <kbd>Supr</kbd> vaciar celda · escribe directamente para reemplazar el valor.
      </p>

      {pago && (
        <RegistrarPago
          peritos={peritos}
          peritoId={pago.peritoId}
          onCerrar={() => setPago(null)}
          onRegistrado={(peritoId, movimiento, adeudo) => {
            setPeritos(prev => prev.map(p => p.id !== peritoId ? p : {
              ...p, filas: {
                ...p.filas,
                movimientos: [...p.filas.movimientos, movimiento],
                adeudos: adeudo ? p.filas.adeudos.map(a => a.id === adeudo.id ? adeudo : a) : p.filas.adeudos,
              },
            }))
            const nombre = peritos.find(p => p.id === peritoId)?.nombre ?? ""
            setAviso({ tono: "ok", texto: `Pago de ${dinero(movimiento.total)} registrado a ${nombre}` })
            setGuardado({ tipo: "ok", texto: `Guardado · ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}` })
            setPago(null)
          }}
        />
      )}

      {aviso && <div className={`hp-toast ${aviso.tono}`} role="status">{aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}</div>}
    </div>
  )
}
