"use client"

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  Sheet, Search, Plus, Trash2, ChevronDown, ChevronRight, FileSpreadsheet, Wallet, CheckCircle2,
  Loader2, AlertTriangle, ScrollText, ChevronsDownUp, ChevronsUpDown, Info, X, History, UserPlus, Undo2,
} from "lucide-react"
import {
  HOJAS, HOJA_IDS, HOJAS_PLANAS, HOJA_PLANA_IDS, defHoja, esPlana, porCiclo, interpretar, situacion, etiquetaHoja,
  type Columna, type HojaId, type HojaPlanaId, type HojaTodas,
} from "@/lib/hojaPeritos"
import { tono } from "@/lib/tonoEstado"
import SelectorCiclo from "@/components/tesoreria/SelectorCiclo"
import HistorialCambios from "@/components/tesoreria/HistorialCambios"
import RegistrarPago from "./RegistrarPago"
import AltaPerito from "./AltaPerito"

export type Fila = Record<string, any> & { id: string }
export interface PeritoHoja {
  id: string
  nombre: string
  numeroPerito: string | null
  numeroHoja: number | null
  estado: string
  filas: Record<HojaId, Fila[]>
}
export type Planas = Record<HojaPlanaId, Fila[]>

const dinero = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const letra = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(39 + i)}`)
const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
const TODOS = "__todos__"
/** Hojas con columna «Año» que se pueden filtrar por ejercicio. */
const CON_ANIO: HojaTodas[] = ["movimientos", "adeudos", "cursos"]

/** Total que cuenta para cada columna sumable (en Movimientos solo suman los marcados «Sí»). */
function sumar(hoja: HojaTodas, filas: Fila[], key: string) {
  return filas.reduce((s, f) => s + (hoja === "movimientos" && !f.contabilizar ? 0 : Number(f[key] ?? 0)), 0)
}

/** La columna «Situación» de adeudos se pinta como chip calculado. */
const esSituacion = (hoja: HojaTodas, col: Columna) => hoja === "adeudos" && col.key === "estado"

function mostrar(hoja: HojaTodas, col: Columna, f: Fila) {
  const v = f[col.key]
  if (esSituacion(hoja, col)) return null
  if (col.tipo === "dinero" || (col.tipo === "calculado" && col.key === "saldo")) return dinero(v)
  if (col.tipo === "bool") return v ? "Sí" : "No"
  if (hoja === "peritos" && col.key === "numeroHoja") return etiquetaHoja(v)
  return v === null || v === undefined ? "" : String(v)
}

type Sel = { peritoId: string; filaId: string; col: number }
type Guardado = { tipo: "ok" | "guardando" | "error"; texto: string }
type Aviso = { tono: "ok" | "bad"; texto: string; deshacer?: () => void }

export default function HojaPeritos({ peritos: inicial, planas: planasIni, hojaInicial, peritoInicial, ciclo, ciclos, vigente }: {
  peritos: PeritoHoja[]
  planas: Planas
  hojaInicial: HojaTodas
  peritoInicial: string | null
  ciclo: number
  ciclos: number[]
  vigente: number
}) {
  const [peritos, setPeritos] = useState(inicial)
  const [planas, setPlanas] = useState(planasIni)
  const [hoja, setHoja] = useState<HojaTodas>(hojaInicial)
  const [filtro, setFiltro] = useState<string>(peritoInicial ?? TODOS)
  const [busca, setBusca] = useState("")
  const [anio, setAnio] = useState<string>("")
  const [contraidos, setContraidos] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState<Sel | null>(null)
  const [edit, setEdit] = useState<string | null>(null) // texto en edición de la celda seleccionada
  const [guardado, setGuardado] = useState<Guardado>({ tipo: "ok", texto: "Todos los cambios guardados" })
  const [pendientes, setPendientes] = useState(0)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [pago, setPago] = useState<{ peritoId: string | null } | null>(null)
  const [alta, setAlta] = useState(false)
  const [historial, setHistorial] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null)
  const editRef = useRef<{ s: Sel; val: string } | null>(null)
  const seleccionarTodo = useRef(true) // al editar con Enter/doble clic se selecciona el valor; al teclear, no

  const def = defHoja(hoja)
  const cols = def.columnas
  const plana = esPlana(hoja)
  const conAnio = CON_ANIO.includes(hoja)

  // URL compartible (?perito=&hoja=) sin recargar; el ciclo lo maneja su selector
  useEffect(() => {
    const u = new URL(window.location.href)
    u.searchParams.set("hoja", hoja)
    if (filtro === TODOS) u.searchParams.delete("perito"); else u.searchParams.set("perito", filtro)
    window.history.replaceState(window.history.state, "", u.toString())
  }, [hoja, filtro])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.deshacer ? 7000 : 3200)
    return () => clearTimeout(t)
  }, [aviso])
  useEffect(() => { setSel(null); setEdit(null); editRef.current = null }, [hoja, filtro, anio])

  // Aviso al salir con cambios guardándose
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pendientes > 0) { e.preventDefault(); e.returnValue = "" } }
    window.addEventListener("beforeunload", h)
    return () => window.removeEventListener("beforeunload", h)
  }, [pendientes])

  /* ── Datos visibles ─────────────────────────────────────────────────── */

  const visibles = useMemo(() => {
    const q = norm(busca.trim())
    return peritos.filter(p => (filtro === TODOS || p.id === filtro) && (!q || norm(p.nombre).includes(q)))
  }, [peritos, filtro, busca])

  /** Años disponibles en la hoja actual (para el filtro por ejercicio). */
  const aniosHoja = useMemo(() => {
    if (!conAnio) return []
    const s = new Set<number>()
    for (const p of peritos) for (const f of p.filas[hoja as HojaId]) if (f.anio) s.add(Number(f.anio))
    return Array.from(s).sort((a, b) => b - a)
  }, [peritos, hoja, conAnio])

  const filasDe = useCallback((p: PeritoHoja): Fila[] => {
    if (plana) return []
    const fs = p.filas[hoja as HojaId]
    return conAnio && anio ? fs.filter(f => String(f.anio) === anio) : fs
  }, [hoja, plana, conAnio, anio])

  const filasPlana = useMemo(() => {
    if (!plana) return []
    const q = norm(busca.trim())
    return planas[hoja as HojaPlanaId].filter(f =>
      (hoja === "coordinadores" || filtro === TODOS || f.id === filtro) &&
      (!q || norm(hoja === "coordinadores" ? `${f.pericia} ${f.coordinador ?? ""}` : `${f.nombre} ${f.correo ?? ""} ${f.numeroPerito ?? ""}`).includes(q)))
  }, [plana, planas, hoja, filtro, busca])

  // Filas navegables con el teclado (las de grupos contraídos no cuentan)
  const plano = useMemo(() => plana
    ? filasPlana.map(f => ({ peritoId: f.id, filaId: f.id }))
    : visibles.flatMap(p => contraidos.has(p.id) ? [] : filasDe(p).map(f => ({ peritoId: p.id, filaId: f.id }))),
  [plana, filasPlana, visibles, contraidos, filasDe])
  const numeroFila = useMemo(() => new Map(plano.map((x, i) => [x.filaId, i + 1])), [plano])

  const buscarFila = useCallback((h: HojaTodas, peritoId: string, filaId: string): Fila | undefined =>
    esPlana(h) ? planas[h].find(f => f.id === filaId) : peritos.find(p => p.id === peritoId)?.filas[h].find(f => f.id === filaId),
  [planas, peritos])

  const filaSel = sel ? buscarFila(hoja, sel.peritoId, sel.filaId) : null
  const colSel = sel ? cols[sel.col] : null

  /* ── Cambios locales ────────────────────────────────────────────────── */

  const reemplazarFila = useCallback((h: HojaTodas, peritoId: string, fila: Fila | null, filaId: string) => {
    if (esPlana(h)) {
      setPlanas(prev => ({ ...prev, [h]: fila ? prev[h].map(f => f.id === filaId ? fila : f) : prev[h].filter(f => f.id !== filaId) }))
      // Los datos generales también se ven en los encabezados de grupo y en el padrón
      if (h === "peritos" && fila) {
        setPeritos(prev => prev.map(p => p.id !== filaId ? p : { ...p, nombre: fila.nombre, numeroPerito: fila.numeroPerito, numeroHoja: fila.numeroHoja, estado: fila.estado }))
        setPlanas(prev => ({ ...prev, padron: prev.padron.map(f => f.id === filaId ? { ...f, nombre: fila.nombre } : f) }))
      }
      return
    }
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
    const anterior = buscarFila(hoja, s.peritoId, s.filaId)
    if (!col || !anterior) return true
    const v = interpretar(col, crudo)
    if (!v.ok) { setAviso({ tono: "bad", texto: v.error }); return false }
    if (v.valor === anterior[col.key] || (v.valor === null && (anterior[col.key] === null || anterior[col.key] === undefined))) return true
    reemplazarFila(hoja, s.peritoId, { ...anterior, [col.key]: v.valor }, s.filaId)
    const j = await peticion("PATCH", { hoja, id: s.filaId, campo: col.key, valor: v.valor, ...(porCiclo(hoja) && { ciclo }) })
    reemplazarFila(hoja, s.peritoId, j?.fila ?? anterior, s.filaId)
    return true
  }, [cols, hoja, ciclo, buscarFila, peticion, reemplazarFila])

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
    if (colSel.tipo === "calculado") {
      setAviso({ tono: "bad", texto: hoja === "padron" ? "El nombre se edita en la hoja «Peritos»." : `«${colSel.label}» se calcula automáticamente.` })
      return
    }
    if (colSel.tipo === "bool") { guardarCelda(sel, !filaSel[colSel.key]); return }
    const v = filaSel[colSel.key]
    const texto = inicialTexto ?? (v === null || v === undefined ? "" : String(v))
    seleccionarTodo.current = inicialTexto === undefined
    editRef.current = { s: sel, val: texto }
    setEdit(texto)
  }, [sel, filaSel, colSel, hoja, guardarCelda])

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
    if (pago || alta || historial) return
    if (edit !== null) {
      // Las teclas escritas dentro del cuadro de edición las maneja el propio cuadro
      if (e.target !== e.currentTarget) return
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
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && colSel && colSel.tipo !== "bool" && colSel.tipo !== "opcion" && colSel.tipo !== "calculado") { e.preventDefault(); empezarEdicion(k) }
  }

  /** Selecciona la celda de texto principal de una fila nueva y abre su edición. */
  function editarNueva(peritoId: string, fila: Fila) {
    const colTexto = cols.findIndex(c => c.requerido && c.tipo === "texto" && c.key !== "periodo")
    const c = colTexto >= 0 ? colTexto : 0
    const s0 = { peritoId, filaId: fila.id, col: c }
    setSel(s0)
    const texto = String(fila[cols[c].key] ?? "")
    seleccionarTodo.current = true
    editRef.current = { s: s0, val: texto }
    setTimeout(() => setEdit(texto), 0)
  }

  async function agregarFila(peritoId: string | null) {
    if (hoja === "peritos") { setAlta(true); return }
    if (hoja === "padron") return
    if (hoja === "coordinadores") {
      const j = await peticion("POST", { accion: "fila", hoja })
      if (!j?.fila) return
      setPlanas(prev => ({ ...prev, coordinadores: [...prev.coordinadores, j.fila] }))
      setBusca("")
      editarNueva(j.fila.id, j.fila)
      return
    }
    if (!peritoId) return
    setContraidos(prev => { const n = new Set(prev); n.delete(peritoId); return n })
    const j = await peticion("POST", { accion: "fila", hoja, usuarioId: peritoId, ...(hoja === "pericias" && { ciclo }) })
    if (!j?.fila) return
    if (anio && conAnio && String(j.fila.anio) !== anio) setAnio("") // que la fila nueva sea visible
    setPeritos(prev => prev.map(p => p.id !== peritoId ? p : { ...p, filas: { ...p.filas, [hoja]: [...p.filas[hoja as HojaId], j.fila] } }))
    editarNueva(peritoId, j.fila)
  }

  async function eliminarFila(peritoId: string, f: Fila) {
    const h = hoja
    const nombre = f.concepto ?? f.nombre ?? f.pericia ?? "esta fila"
    if (!confirm(`¿Eliminar «${String(nombre).split("\n")[0]}»?\nPodrás deshacerlo durante unos segundos.`)) return
    const j = await peticion("DELETE", { hoja: h, id: f.id })
    if (!j) return
    reemplazarFila(h, peritoId, null, f.id)
    if (sel?.filaId === f.id) setSel(null)
    const copia = j.copia ?? f
    setAviso({
      tono: "ok", texto: "Fila eliminada",
      deshacer: async () => {
        setAviso(null)
        const r = await peticion("POST", { accion: "restaurar", hoja: h, fila: { ...copia, usuarioId: copia.usuarioId ?? peritoId } })
        if (!r?.fila) return
        if (esPlana(h)) setPlanas(prev => ({ ...prev, [h]: [...prev[h], r.fila].sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0)) }))
        else setPeritos(prev => prev.map(p => p.id !== peritoId ? p : {
          ...p, filas: { ...p.filas, [h]: [...p.filas[h as HojaId], r.fila].sort((a, b) => (a.anio ?? 0) - (b.anio ?? 0) || (a.orden ?? 0) - (b.orden ?? 0)) },
        }))
        setAviso({ tono: "ok", texto: "Fila restaurada" })
      },
    })
  }

  const toggleGrupo = (id: string) => setContraidos(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })

  /* ── Indicadores ────────────────────────────────────────────────────── */

  const todasFilas = plana ? filasPlana : visibles.flatMap(p => filasDe(p))
  const kpis = (() => {
    const cuenta = (k: string, v: string) => String(todasFilas.filter(f => f[k] === v).length)
    if (hoja === "movimientos") {
      const suman = todasFilas.filter(f => f.contabilizar)
      return [
        { l: anio ? `Inversión ${anio}` : "Inversión acumulada", v: dinero(sumar("movimientos", todasFilas, "total")), t: "gold" },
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
    if (hoja === "pericias") return [
      { l: `Pericias · ciclo ${ciclo}`, v: String(todasFilas.length) },
      { l: "Validadas", v: cuenta("validacion", "VALIDADO"), t: "ok" },
      { l: "Pendientes", v: cuenta("validacion", "PENDIENTE"), t: "warn" },
    ]
    if (hoja === "peritos") return [
      { l: "Peritos", v: String(todasFilas.length) },
      { l: "Vigentes", v: cuenta("estado", "VIGENTE"), t: "ok" },
      { l: "Por renovar · suspendidos", v: `${cuenta("estado", "POR_RENOVAR")} · ${cuenta("estado", "SUSPENDIDO")}`, t: "warn" },
    ]
    if (hoja === "padron") return [
      { l: `Padrón ${ciclo}`, v: String(todasFilas.length) },
      { l: "Validados", v: cuenta("validacion", "VALIDADO"), t: "ok" },
      { l: "Pendientes", v: cuenta("validacion", "PENDIENTE"), t: "warn", s: `${cuenta("titulo", "VERIFICADO")} títulos verificados` },
    ]
    return [
      { l: "Pericias del Colegio", v: String(todasFilas.length) },
      { l: "Asignadas", v: cuenta("estatus", "ASIGNADA"), t: "ok" },
      { l: "Vacantes", v: cuenta("estatus", "VACANTE"), t: "warn" },
    ]
  })()

  const conAcciones = !plana || hoja === "coordinadores"
  const totalAncho = 46 + cols.reduce((s, c) => s + c.ancho, 0) + (conAcciones ? 44 : 0)
  const refCelda = sel && colSel ? `${letra(sel.col)}${numeroFila.get(sel.filaId) ?? ""}` : ""
  const peritoSel = filtro !== TODOS ? peritos.find(p => p.id === filtro) : null
  const claseCol = (c: Columna) => [
    c.tipo === "dinero" || c.key === "saldo" ? "r" : "",
    c.tipo === "bool" || esSituacion(hoja, c) ? "c" : "",
  ].join(" ")

  /** Contenido de una celda sin editar. */
  function celda(c: Columna, f: Fila) {
    if (esSituacion(hoja, c)) { const s = situacion(f as any); return <span className={`xp-sit ${s.tone}`}>{s.label}</span> }
    if (c.tipo === "bool") return <span className={`hp-bool ${f[c.key] ? "si" : "no"}`}>{f[c.key] ? "Sí" : "No"}</span>
    if (c.tipo === "opcion" && plana && f[c.key]) return <span className={`xp-sit ${tono(f[c.key])}`}>{String(f[c.key]).replace("_", " ")}</span>
    if (hoja === "peritos" && c.key === "numeroHoja") return <span className="mono hp-hoja" title={etiquetaHoja(f.numeroHoja)}>{etiquetaHoja(f.numeroHoja).replace("PERITO ", "P-")}</span>
    return <span className={c.key === "saldo" && Number(f.saldo) > 0 ? "hp-deuda" : undefined}>{mostrar(hoja, c, f)}</span>
  }

  /** Fila de la cuadrícula (compartida por hojas agrupadas y planas). */
  function filaGrid(peritoId: string, f: Fila) {
    return (
      <tr key={f.id} className={`hp-fila ${hoja === "movimientos" && !f.contabilizar ? "ref" : ""} ${sel?.filaId === f.id ? "sel" : ""} ${hoja === "peritos" && f.estado === "SUSPENDIDO" ? "baja" : ""}`}>
        <td className="hp-n">{numeroFila.get(f.id)}</td>
        {cols.map((c, ci) => {
          const activa = sel?.filaId === f.id && sel.col === ci
          const cls = [claseCol(c), c.tipo === "dinero" || c.key === "saldo" ? "mono" : "", c.tipo === "calculado" ? "calc" : "", activa ? "act" : ""].join(" ")
          return (
            <td key={c.key} className={cls} data-cell={`${f.id}:${ci}`}
              onMouseDown={() => { if (!activa) { confirmarEdicion(0, 0, false); setSel({ peritoId, filaId: f.id, col: ci }) } }}
              onDoubleClick={() => empezarEdicion()}>
              {activa && edit !== null ? (
                c.tipo === "opcion" ? (
                  <select ref={el => { inputRef.current = el }} className="hp-in" value={edit}
                    onChange={e => { cambiarEdicion(e.target.value); confirmarEdicion(0, 0) }}
                    onBlur={() => confirmarEdicion(0, 0, false)}
                    onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); cancelarEdicion() } }}>
                    {!c.requerido && <option value="">—</option>}
                    {c.opciones!.map(o => <option key={o} value={o}>{o.replace("_", " ")}</option>)}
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
              ) : celda(c, f)}
            </td>
          )
        })}
        {conAcciones && (
          <td className="hp-del">
            <button type="button" className="hp-ico bad" title="Eliminar fila" onClick={() => eliminarFila(peritoId, f)}><Trash2 size={13} /></button>
          </td>
        )}
      </tr>
    )
  }

  const etiquetaAgregar = hoja === "peritos" ? "Agregar perito" : hoja === "coordinadores" ? "Agregar pericia" : null

  return (
    <div className="hp">
      {/* ── Encabezado ── */}
      <div className="hp-top">
        <div className="hp-title">
          <span className="hp-title__ico"><Sheet size={20} /></span>
          <div>
            <h1>Hoja de Peritos</h1>
            <p>El libro de expedientes en un solo lugar: captura, corrige, agrega y elimina. Cada cambio se guarda al instante y el perito lo ve en su expediente.</p>
          </div>
        </div>
        <div className="hp-top__acts">
          <button className="btn" onClick={() => setHistorial(true)}><History size={15} /> Historial</button>
          {peritoSel && <Link className="btn" href={`/tesorero/cobranza-peritos/${peritoSel.id}`}><ScrollText size={15} /> Ver expediente</Link>}
          <a className="btn" href={`/api/tesoreria/peritos/excel?${new URLSearchParams({ ...(peritoSel ? { perito: peritoSel.id } : {}), ...(ciclo !== vigente ? { ciclo: String(ciclo) } : {}) })}`} download>
            <FileSpreadsheet size={15} /> Descargar Excel
          </a>
          <button className="btn" onClick={() => setAlta(true)}><UserPlus size={15} /> Agregar perito</button>
          <button className="btn gold" onClick={() => setPago({ peritoId: peritoSel?.id ?? null })}><Wallet size={15} /> Registrar pago</button>
        </div>
      </div>

      {/* ── Barra de herramientas ── */}
      <div className="hp-tools">
        {hoja !== "coordinadores" && (
          <label className="hp-select">
            <span className="sr-only">Perito</span>
            <select className="input" value={filtro} onChange={e => setFiltro(e.target.value)}>
              <option value={TODOS}>Todos los peritos ({peritos.length})</option>
              {peritos.map(p => <option key={p.id} value={p.id}>{etiquetaHoja(p.numeroHoja).replace("PERITO ", "P-")} · {p.nombre}</option>)}
            </select>
          </label>
        )}
        {(filtro === TODOS || hoja === "coordinadores") && (
          <label className="hp-search">
            <Search size={15} />
            <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder={hoja === "coordinadores" ? "Buscar pericia o coordinador…" : "Buscar perito por nombre…"} />
            {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpiar búsqueda"><X size={14} /></button>}
          </label>
        )}
        {conAnio && aniosHoja.length > 0 && (
          <label className="hp-anio">
            <span>Año</span>
            <select className="input" value={anio} onChange={e => setAnio(e.target.value)}>
              <option value="">Todos</option>
              {aniosHoja.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        )}
        {porCiclo(hoja) && <SelectorCiclo ciclos={ciclos} actual={ciclo} vigente={vigente} />}
        {!plana && filtro === TODOS && (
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
          {filaSel && colSel ? (esSituacion(hoja, colSel) ? situacion(filaSel as any).label : mostrar(hoja, colSel, filaSel)) : ""}
          {colSel?.ayuda && <i title={colSel.ayuda}><Info size={13} /> {colSel.ayuda}</i>}
        </span>
      </div>

      {/* ── Cuadrícula ── */}
      <div className="hp-grid" ref={gridRef} tabIndex={0} onKeyDown={onKeyGrid} aria-label={`Hoja ${def.titulo}`} role="grid">
        <table style={{ width: totalAncho, minWidth: "100%" }}>
          <colgroup>
            <col style={{ width: 46 }} />
            {cols.map(c => <col key={c.key} style={{ width: c.ancho }} />)}
            {conAcciones && <col style={{ width: 44 }} />}
          </colgroup>
          <thead>
            <tr className="hp-letras">
              <th aria-hidden />
              {cols.map((c, i) => <th key={c.key} className={sel?.col === i ? "on" : ""}>{letra(i)}</th>)}
              {conAcciones && <th aria-hidden />}
            </tr>
            <tr className="hp-heads">
              <th>#</th>
              {cols.map(c => <th key={c.key} className={claseCol(c)} title={c.ayuda}>{c.label}</th>)}
              {conAcciones && <th aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {plana ? (
              <>
                {filasPlana.map(f => filaGrid(f.id, f))}
                {etiquetaAgregar && (
                  <tr className="hp-add">
                    <td />
                    <td colSpan={cols.length + (conAcciones ? 1 : 0)}>
                      <button type="button" onClick={() => agregarFila(null)}><Plus size={13} /> {etiquetaAgregar}</button>
                    </td>
                  </tr>
                )}
                {!filasPlana.length && (
                  <tr><td colSpan={cols.length + 2} className="hp-vacio">{busca ? `Nada coincide con «${busca}».` : "Sin registros todavía."}</td></tr>
                )}
              </>
            ) : (
              <>
                {visibles.map(p => {
                  const filas = filasDe(p)
                  const cerrado = contraidos.has(p.id)
                  return (
                    <Fragment key={p.id}>
                      <tr className="hp-grupo">
                        <td colSpan={cols.length + 2}>
                          <div className="hp-grupo__in">
                            <button type="button" className="hp-grupo__tg" onClick={() => toggleGrupo(p.id)} aria-expanded={!cerrado}>
                              {cerrado ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                              <span className="hp-grupo__hoja mono">{etiquetaHoja(p.numeroHoja).replace("PERITO ", "P-")}</span>
                              <b>{p.nombre}</b>
                            </button>
                            <span className="hp-grupo__meta">
                              {p.estado !== "VIGENTE" && <span className={`xp-sit ${p.estado === "SUSPENDIDO" ? "bad" : "warn"}`}>{p.estado.replace("_", " ")}</span>}
                              {filas.length} fila{filas.length !== 1 ? "s" : ""}{anio && conAnio ? ` en ${anio}` : ""}
                            </span>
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
                      {!cerrado && filas.map(f => filaGrid(p.id, f))}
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
              </>
            )}
          </tbody>
          {!plana && cols.some(c => c.suma) && visibles.length > 1 && (
            <tfoot>
              <tr>
                <td />
                {cols.map((c, i) => (
                  <td key={c.key} className={c.suma ? "r mono" : ""}>
                    {c.suma ? dinero(sumar(hoja, todasFilas, c.key)) : i === 0 ? (anio && conAnio ? `TOTAL ${anio}` : "TOTAL GENERAL") : ""}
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
        <span className="hp-tabs__sep" aria-hidden />
        {HOJA_PLANA_IDS.map(h => (
          <button key={h} role="tab" aria-selected={h === hoja} className={`plana ${h === hoja ? "on" : ""}`} onClick={() => setHoja(h)}>
            {HOJAS_PLANAS[h].corto}
            <small>{planas[h].length}</small>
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

      {alta && (
        <AltaPerito
          onCerrar={() => setAlta(false)}
          onCreado={n => {
            setPeritos(prev => [...prev, { id: n.id, nombre: n.nombre, numeroPerito: n.numeroPerito, numeroHoja: n.numeroHoja, estado: n.estado, filas: { movimientos: [], adeudos: [], cursos: [], pericias: [] } }])
            setPlanas(prev => ({
              ...prev,
              peritos: [...prev.peritos, n],
              padron: [...prev.padron, { id: n.id, nombre: n.nombre, titulo: "PENDIENTE DE VERIFICAR", cedula: "PENDIENTE DE VERIFICAR", validacion: "PENDIENTE", notas: null }],
            }))
            setAlta(false)
            setFiltro(n.id)
            setAviso({ tono: "ok", texto: `${n.nombre} dado de alta como ${etiquetaHoja(n.numeroHoja)}` })
          }}
        />
      )}

      {historial && (
        <HistorialCambios peritoId={peritoSel?.id ?? null} peritoNombre={peritoSel?.nombre} onCerrar={() => setHistorial(false)} />
      )}

      {aviso && (
        <div className={`hp-toast ${aviso.tono}`} role="status">
          {aviso.tono === "ok" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{aviso.texto}
          {aviso.deshacer && <button type="button" className="hp-toast__undo" onClick={aviso.deshacer}><Undo2 size={14} /> Deshacer</button>}
        </div>
      )}
    </div>
  )
}
