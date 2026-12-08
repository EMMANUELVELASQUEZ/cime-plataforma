"use client"

/**
 * Motor de hoja tipo Excel reutilizable (Libro de Pagos, Libro de Facturas…).
 * Selección con flechas/Tab, edición con Enter/doble clic o tecleando, Esc cancela, Supr vacía,
 * barra de fórmula, letras de columna, totales y validación con `interpretar`.
 * El componente padre guarda los cambios (onCelda) y decide qué columnas calculadas son editables por lista (selectores).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Info, Trash2 } from "lucide-react"
import { interpretar, fechaMx, type Columna } from "@/lib/hojaPeritos"
import { tono } from "@/lib/tonoEstado"

export type FilaX = Record<string, any> & { id: string }
export type Opcion = { value: string; label: string }

const dinero = (n: number | null | undefined) =>
  n === null || n === undefined || n === ("" as any) ? "" : Number(n).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const letra = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(39 + i)}`)

/** Texto plano de una celda (barra de fórmula y valor inicial de edición). */
function textoCelda(c: Columna, f: FilaX) {
  const v = f[c.key]
  if (v === null || v === undefined || v === "") return ""
  if (c.tipo === "dinero") return dinero(v)
  if (c.tipo === "fecha") return fechaMx(v)
  if (c.tipo === "bool") return v ? "Sí" : "No"
  if (c.tipo === "opcion" && c.etiquetas?.[v]) return `${v} · ${c.etiquetas[v]}`
  return String(v)
}

type Sel = { filaId: string; col: number }

export default function HojaExcel({
  columnas, filas, onCelda, onEliminar, onAviso, celda, selectores, acciones, anchoAcciones = 44, filaClase, vacio, etiqueta, pie,
}: {
  columnas: Columna[]
  filas: FilaX[]
  /** Guarda un valor ya validado. Devuelve false si el servidor lo rechazó. */
  onCelda: (fila: FilaX, col: Columna, valor: unknown) => Promise<boolean | void>
  onEliminar?: (fila: FilaX) => void
  onAviso: (texto: string) => void
  /** Contenido personalizado para mostrar una celda (chips, enlaces…). Devuelve undefined para el formato normal. */
  celda?: (col: Columna, fila: FilaX) => ReactNode | undefined
  /** Columnas calculadas que se editan eligiendo de una lista (p. ej. «Pago ligado»). */
  selectores?: Record<string, Opcion[]>
  acciones?: (fila: FilaX) => ReactNode
  anchoAcciones?: number
  filaClase?: (fila: FilaX) => string
  vacio?: ReactNode
  etiqueta: string
  /** Fila de totales personalizada; por omisión suma las columnas con `suma`. */
  pie?: boolean
}) {
  const [sel, setSel] = useState<Sel | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null)
  const editRef = useRef<{ s: Sel; val: string } | null>(null)
  const seleccionarTodo = useRef(true)

  const indice = useMemo(() => new Map(filas.map((f, i) => [f.id, i])), [filas])
  const filaSel = sel ? filas[indice.get(sel.filaId) ?? -1] : undefined
  const colSel = sel ? columnas[sel.col] : undefined
  const conAcciones = !!(acciones || onEliminar)
  const editable = (c: Columna) => c.tipo !== "calculado" || !!selectores?.[c.key]

  // Si la fila seleccionada desaparece (filtro, borrado), se limpia la selección
  useEffect(() => { if (sel && !indice.has(sel.filaId)) { setSel(null); setEdit(null); editRef.current = null } }, [indice, sel])

  const guardar = useCallback(async (s: Sel, crudo: unknown) => {
    const c = columnas[s.col]
    const f = filas[indice.get(s.filaId) ?? -1]
    if (!c || !f) return true
    if (c.tipo === "calculado") {
      const v = crudo === "" ? null : crudo
      if ((v ?? null) === (f[c.key + "Id"] ?? f[c.key] ?? null)) return true
      return (await onCelda(f, c, v)) !== false
    }
    const v = interpretar(c, crudo)
    if (!v.ok) { onAviso(v.error); return false }
    const actual = f[c.key]
    if (v.valor === actual || (v.valor === null && (actual === null || actual === undefined || actual === ""))) return true
    return (await onCelda(f, c, v.valor)) !== false
  }, [columnas, filas, indice, onCelda, onAviso])

  const mover = useCallback((dF: number, dC: number) => {
    setSel(cur => {
      if (!filas.length) return null
      if (!cur) return { filaId: filas[0].id, col: 0 }
      const i = Math.min(filas.length - 1, Math.max(0, (indice.get(cur.filaId) ?? 0) + dF))
      return { filaId: filas[i].id, col: Math.min(columnas.length - 1, Math.max(0, cur.col + dC)) }
    })
  }, [filas, indice, columnas.length])

  const empezar = useCallback((inicial?: string) => {
    if (!sel || !filaSel || !colSel) return
    if (!editable(colSel)) { onAviso(`«${colSel.label}» se calcula automáticamente.`); return }
    if (colSel.tipo === "bool") { guardar(sel, !filaSel[colSel.key]); return }
    const v = colSel.tipo === "calculado" ? (filaSel[colSel.key + "Id"] ?? "") : filaSel[colSel.key]
    const texto = inicial ?? (v === null || v === undefined ? "" : colSel.tipo === "fecha" ? fechaMx(v) : String(v))
    seleccionarTodo.current = inicial === undefined
    editRef.current = { s: sel, val: texto }
    setEdit(texto)
  }, [sel, filaSel, colSel, guardar, onAviso]) // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (val: string) => { if (editRef.current) editRef.current.val = val; setEdit(val) }
  const cancelar = () => { editRef.current = null; setEdit(null); gridRef.current?.focus() }

  async function confirmar(dF: number, dC: number, enfocar = true) {
    const cur = editRef.current
    if (!cur) return
    editRef.current = null
    setEdit(null)
    if (dF || dC) mover(dF, dC)
    if (enfocar) gridRef.current?.focus()
    const ok = await guardar(cur.s, cur.val)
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

  useEffect(() => {
    if (!sel) return
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${sel.filaId}:${sel.col}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [sel])

  function onKey(e: React.KeyboardEvent) {
    if (edit !== null) {
      // Lo que se escribe dentro del cuadro de edición lo maneja el propio cuadro
      if (e.target !== e.currentTarget) return
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); cambiar(edit + e.key) }
      return
    }
    if (e.target !== e.currentTarget && (e.target as HTMLElement).closest("button, a, input, select")) return
    if (!sel) { if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter"].includes(e.key)) { e.preventDefault(); mover(0, 0) } return }
    const k = e.key
    if (k === "ArrowDown") { e.preventDefault(); mover(1, 0) }
    else if (k === "ArrowUp") { e.preventDefault(); mover(-1, 0) }
    else if (k === "ArrowRight" || (k === "Tab" && !e.shiftKey)) { e.preventDefault(); mover(0, 1) }
    else if (k === "ArrowLeft" || (k === "Tab" && e.shiftKey)) { e.preventDefault(); mover(0, -1) }
    else if (k === "Enter" || k === "F2") { e.preventDefault(); empezar() }
    else if ((k === "Delete" || k === "Backspace") && colSel && editable(colSel)) {
      e.preventDefault()
      if (colSel.requerido) onAviso(`«${colSel.label}» no puede quedar vacío.`)
      else guardar(sel, "")
    }
    else if (k === "Escape") setSel(null)
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && colSel && ["texto", "entero", "dinero", "fecha"].includes(colSel.tipo)) { e.preventDefault(); empezar(k) }
  }

  const ancho = 46 + columnas.reduce((s, c) => s + c.ancho, 0) + (conAcciones ? anchoAcciones : 0)
  const alinear = (c: Columna) => (c.tipo === "dinero" ? "r" : c.tipo === "bool" ? "c" : "")
  const ref = sel && colSel ? `${letra(sel.col)}${(indice.get(sel.filaId) ?? 0) + 1}` : ""

  function mostrar(c: Columna, f: FilaX): ReactNode {
    const propio = celda?.(c, f)
    if (propio !== undefined) return propio
    const v = f[c.key]
    if (c.tipo === "opcion" && v) return <span className={`xp-sit ${tono(v)}`} title={c.etiquetas?.[v]}>{String(v).replace("_", " ")}</span>
    if (c.tipo === "bool") return <span className={`hp-bool ${v ? "si" : "no"}`}>{v ? "Sí" : "No"}</span>
    if (c.tipo === "dinero") return dinero(v)
    if (c.tipo === "fecha") return fechaMx(v)
    return v === null || v === undefined ? "" : String(v)
  }

  return (
    <>
      <div className="hp-fx">
        <span className="hp-fx__ref mono">{ref || "—"}</span>
        <span className="hp-fx__lbl">{colSel ? colSel.label : "Selecciona una celda"}</span>
        <span className="hp-fx__val">
          {filaSel && colSel ? textoCelda(colSel, filaSel) : ""}
          {colSel?.ayuda && <i title={colSel.ayuda}><Info size={13} /> {colSel.ayuda}</i>}
        </span>
      </div>
      <div className="hp-grid lx-grid" ref={gridRef} tabIndex={0} onKeyDown={onKey} aria-label={etiqueta} role="grid">
        <table style={{ width: ancho, minWidth: "100%" }}>
          <colgroup>
            <col style={{ width: 46 }} />
            {columnas.map(c => <col key={c.key} style={{ width: c.ancho }} />)}
            {conAcciones && <col style={{ width: anchoAcciones }} />}
          </colgroup>
          <thead>
            <tr className="hp-letras">
              <th aria-hidden />
              {columnas.map((c, i) => <th key={c.key} className={sel?.col === i ? "on" : ""}>{letra(i)}</th>)}
              {conAcciones && <th aria-hidden />}
            </tr>
            <tr className="hp-heads">
              <th>#</th>
              {columnas.map(c => <th key={c.key} className={alinear(c)} title={c.ayuda}>{c.label}</th>)}
              {conAcciones && <th aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, ri) => (
              <tr key={f.id} className={`hp-fila ${sel?.filaId === f.id ? "sel" : ""} ${filaClase?.(f) ?? ""}`}>
                <td className="hp-n">{ri + 1}</td>
                {columnas.map((c, ci) => {
                  const activa = sel?.filaId === f.id && sel.col === ci
                  const opciones: Opcion[] | null = c.tipo === "opcion" ? c.opciones!.map(o => ({ value: o, label: c.etiquetas?.[o] ? `${o} · ${c.etiquetas[o]}` : o.replace("_", " ") })) : selectores?.[c.key] ?? null
                  return (
                    <td key={c.key} data-cell={`${f.id}:${ci}`}
                      className={[alinear(c), c.tipo === "dinero" ? "mono" : "", c.tipo === "calculado" && !editable(c) ? "calc" : "", activa ? "act" : ""].join(" ")}
                      onMouseDown={e => { if ((e.target as HTMLElement).closest("a, button")) return; if (!activa) { confirmar(0, 0, false); setSel({ filaId: f.id, col: ci }) } }}
                      onDoubleClick={e => { if (!(e.target as HTMLElement).closest("a, button")) empezar() }}>
                      {activa && edit !== null ? (
                        opciones ? (
                          <select ref={el => { inputRef.current = el }} className="hp-in" value={edit}
                            onChange={e => { cambiar(e.target.value); confirmar(0, 0) }}
                            onBlur={() => confirmar(0, 0, false)}
                            onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); cancelar() } }}>
                            {(!c.requerido) && <option value="">—</option>}
                            {opciones.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        ) : (
                          <input ref={el => { inputRef.current = el }} className={`hp-in ${c.tipo === "dinero" ? "r" : ""}`} value={edit}
                            inputMode={c.tipo === "dinero" ? "decimal" : c.tipo === "entero" ? "numeric" : undefined}
                            placeholder={c.tipo === "fecha" ? "dd/mm/aaaa" : undefined}
                            onChange={e => cambiar(e.target.value)}
                            onBlur={() => confirmar(0, 0, false)}
                            onKeyDown={e => {
                              if (e.key === "Enter") { e.preventDefault(); confirmar(1, 0) }
                              else if (e.key === "Tab") { e.preventDefault(); confirmar(0, e.shiftKey ? -1 : 1) }
                              else if (e.key === "Escape") { e.preventDefault(); cancelar() }
                            }} />
                        )
                      ) : mostrar(c, f)}
                    </td>
                  )
                })}
                {conAcciones && (
                  <td className="hp-del lx-acts">
                    {acciones?.(f)}
                    {onEliminar && <button type="button" className="hp-ico bad" title="Eliminar fila" onClick={() => onEliminar(f)}><Trash2 size={13} /></button>}
                  </td>
                )}
              </tr>
            ))}
            {!filas.length && <tr><td colSpan={columnas.length + 2} className="hp-vacio">{vacio ?? "Sin registros."}</td></tr>}
          </tbody>
          {pie !== false && filas.length > 0 && columnas.some(c => c.suma) && (
            <tfoot>
              <tr>
                <td />
                {columnas.map((c, i) => (
                  <td key={c.key} className={c.suma ? "r mono" : ""}>
                    {c.suma ? dinero(filas.reduce((s, f) => s + Number(f[c.key] ?? 0), 0)) : i === 0 ? `TOTAL (${filas.length})` : ""}
                  </td>
                ))}
                {conAcciones && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  )
}
