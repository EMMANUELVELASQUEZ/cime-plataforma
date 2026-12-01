"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Search, Download, ArrowUpDown, ArrowUp, ArrowDown, X, Loader2 } from "lucide-react"
import type { Columna, Fila, Valor } from "@/lib/libroPeritos"
import { tono } from "@/lib/tonoEstado"

const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

function celda(c: Columna, v: Valor) {
  if (v === null || v === undefined || v === "") return <span className="lb-nil">—</span>
  switch (c.tipo) {
    case "dinero": return <span className="lb-num">{money(Number(v))}</span>
    case "entero": return <span className="lb-num">{Number(v).toLocaleString("es-MX")}</span>
    case "anio": return <span className="lb-num">{v}</span>
    case "fecha": return <span className="lb-num">{new Date(String(v) + "T12:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })}</span>
    case "chip": return <span className={`xp-sit ${tono(v)}`}>{String(v)}</span>
    case "multilinea": return <span className="lb-multi">{String(v)}</span>
    default: return String(v)
  }
}

const derecha = (c: Columna) => c.tipo === "dinero" || c.tipo === "entero"

export default function HojaTabla({
  columnas, filas: inicial, archivo, titulo, agrupar, porPagina = 60, notaTotales,
}: {
  columnas: Columna[]
  filas: Fila[]
  archivo: string
  titulo: string
  agrupar?: boolean
  porPagina?: number
  notaTotales?: string
}) {
  const [filas, setFilas] = useState(inicial)
  const [q, setQ] = useState("")
  const [filtros, setFiltros] = useState<Record<string, string>>({})
  const [orden, setOrden] = useState<{ k: string; dir: 1 | -1 } | null>(null)
  const [limite, setLimite] = useState(porPagina)
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const opciones = useMemo(() => {
    const o: Record<string, string[]> = {}
    for (const c of columnas.filter(c => c.filtro)) {
      o[c.k] = Array.from(new Set(filas.map(f => f[c.k]).filter(v => v !== null && v !== "").map(String)))
        .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
    }
    return o
  }, [columnas, filas])

  const vista = useMemo(() => {
    const nq = norm(q)
    let r = filas.filter(f =>
      (!nq || columnas.some(c => norm(f[c.k]).includes(nq))) &&
      Object.entries(filtros).every(([k, v]) => !v || String(f[k] ?? "") === v))
    if (orden) {
      const c = columnas.find(c => c.k === orden.k)
      const num = c && ["dinero", "entero", "anio"].includes(c.tipo ?? "")
      r = [...r].sort((a, b) => {
        const x = a[orden.k], y = b[orden.k]
        const d = num ? (Number(x ?? -Infinity) - Number(y ?? -Infinity)) : String(x ?? "").localeCompare(String(y ?? ""), "es", { numeric: true })
        return d * orden.dir
      })
    }
    return r
  }, [filas, q, filtros, orden, columnas])

  const totales = useMemo(() => {
    const t: Record<string, number> = {}
    for (const c of columnas.filter(c => c.total)) t[c.k] = vista.reduce((s, f) => s + (Number(f[c.k]) || 0), 0)
    return t
  }, [vista, columnas])

  const activos = Object.values(filtros).filter(Boolean).length + (q ? 1 : 0)

  async function guardar(f: Fila, c: Columna, valor: string) {
    if (!c.edit) return
    const clave = `${f._id ?? f._num}-${f._eval ?? ""}-${c.k}`
    const anterior = f[c.k]
    const actualizar = (v: Valor) => setFilas(fs => fs.map(x => (x === f || (x._id === f._id && x._eval === f._eval && x._num === f._num)) ? { ...x, [c.k]: v } : x))
    actualizar(valor); setGuardando(clave); setError(null)
    try {
      const { api, campo } = c.edit
      const url = api === "coordinador" ? "/api/tesoreria/peritos/coordinadores" : `/api/tesoreria/peritos/${f._id}`
      const body = api === "coordinador" ? { numero: f._num, [campo]: valor }
        : api === "evaluacion" ? { tipo: "evaluacion", id: f._eval, [campo]: valor }
        : { tipo: "validacion", [campo]: valor }
      const r = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "No se pudo guardar el cambio.")
    } catch (e: any) {
      actualizar(anterior); setError(e.message)
    } finally { setGuardando(null) }
  }

  async function exportar() {
    const XLSX = await import("xlsx")
    const aoa: (string | number | null)[][] = [[`CIME VERACRUZ  |  ${titulo.toUpperCase()}`], [], columnas.map(c => c.t)]
    for (const f of vista) aoa.push(columnas.map(c => f[c.k] ?? null))
    if (columnas.some(c => c.total)) aoa.push(columnas.map((c, i) => (i === 0 ? "TOTAL" : c.total ? totales[c.k] : null)))
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws["!cols"] = columnas.map(c => ({ wch: Math.min(60, Math.max(c.t.length + 2, (c.min ?? 100) / 7)) }))
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: columnas.length - 1 } }]
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ r: 2, c: 0 }, { r: 2 + vista.length, c: columnas.length - 1 }) }
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31))
    XLSX.writeFile(wb, `${archivo}_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const ordenar = (k: string) => setOrden(o => (!o || o.k !== k ? { k, dir: 1 } : o.dir === 1 ? { k, dir: -1 } : null))
  const visibles = vista.slice(0, limite)

  // Encabezados de grupo (p. ej. pericia en Evaluaciones)
  type Grupo = { __g: true; grupo: string; n: number }
  const filasRender: (Grupo | Fila)[] = []
  if (agrupar && !orden) {
    let actual = ""
    for (const f of visibles) {
      const g = String(f._grupo ?? "")
      if (g !== actual) { actual = g; filasRender.push({ __g: true, grupo: g, n: vista.filter(x => x._grupo === g).length }) }
      filasRender.push(f)
    }
  } else filasRender.push(...visibles)

  return (
    <div className="lb-hoja">
      <div className="lb-tools">
        <div className="xp-search">
          <Search size={15} />
          <input className="input" value={q} onChange={e => { setQ(e.target.value); setLimite(porPagina) }} placeholder="Buscar en esta hoja…" aria-label="Buscar en esta hoja" />
        </div>
        {columnas.filter(c => c.filtro).map(c => (
          <label key={c.k} className="lb-filter">
            <span>{c.t}</span>
            <select className="input" value={filtros[c.k] ?? ""} onChange={e => { setFiltros(f => ({ ...f, [c.k]: e.target.value })); setLimite(porPagina) }}>
              <option value="">Todos</option>
              {opciones[c.k].map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        ))}
        {activos > 0 && <button className="btn sm ghost" onClick={() => { setQ(""); setFiltros({}) }}><X size={13} /> Limpiar</button>}
        <span className="lb-count">{vista.length.toLocaleString("es-MX")} de {filas.length.toLocaleString("es-MX")} registros</span>
        <button className="btn sm" onClick={exportar} title="Descarga en Excel lo que ves con los filtros aplicados"><Download size={14} /> Exportar hoja</button>
      </div>

      {error && <div className="xp-alert bad" role="alert" style={{ marginBottom: 10 }}>{error}</div>}

      <div className="lb-scroll">
        <table className="lb-table">
          <thead>
            <tr>
              {columnas.map(c => (
                <th key={c.k} className={derecha(c) ? "r" : undefined} style={c.min ? { minWidth: c.min } : undefined} aria-sort={orden?.k === c.k ? (orden.dir === 1 ? "ascending" : "descending") : undefined}>
                  <button className="lb-th" onClick={() => ordenar(c.k)}>
                    {c.t}
                    {orden?.k === c.k ? (orden.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : <ArrowUpDown size={12} className="lb-th-ico" />}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!vista.length && (
              <tr><td colSpan={columnas.length} className="lb-empty">
                {filas.length ? "Ningún registro coincide con la búsqueda o los filtros." : "Esta hoja aún no tiene datos. Importa el libro de Excel desde el botón «Importar Excel»."}
              </td></tr>
            )}
            {filasRender.map((f, i) => "__g" in f ? (
              <tr key={`g${i}`} className="lb-group"><td colSpan={columnas.length}>{(f as Grupo).grupo}<small>{(f as Grupo).n} {(f as Grupo).n === 1 ? "registro" : "registros"}</small></td></tr>
            ) : (
              <tr key={i}>
                {columnas.map(c => {
                  const row = f as Fila
                  const v = row[c.k]
                  const clave = `${row._id ?? row._num}-${row._eval ?? ""}-${c.k}`
                  return (
                    <td key={c.k} className={derecha(c) ? "r" : undefined}>
                      {c.edit ? (
                        <span className="lb-edit">
                          <select className={`lb-select ${tono(v)}`} value={String(v ?? "")} disabled={guardando === clave} onChange={e => guardar(row, c, e.target.value)} aria-label={`${c.t} de ${row.ingeniero ?? row.pericia ?? ""}`}>
                            {(c.edit.opciones.includes(String(v)) ? c.edit.opciones : [String(v), ...c.edit.opciones]).map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                          {guardando === clave && <Loader2 size={13} className="spin" />}
                        </span>
                      ) : c.tipo === "enlace" && row._href ? (
                        <Link className="lb-link" href={String(row._href)}>{String(v ?? "—")}</Link>
                      ) : celda(c, v)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          {columnas.some(c => c.total) && vista.length > 0 && (
            <tfoot>
              <tr>
                {columnas.map((c, i) => (
                  <td key={c.k} className={derecha(c) ? "r" : undefined}>
                    {i === 0 ? <>TOTAL{activos ? " (filtrado)" : ""}</> : c.total ? (c.tipo === "dinero" ? money(totales[c.k]) : totales[c.k].toLocaleString("es-MX")) : null}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {notaTotales && <p className="lb-note">{notaTotales}</p>}
      {vista.length > limite && (
        <button className="xp-add" onClick={() => setLimite(l => l + porPagina * 2)}>Mostrar más ({(vista.length - limite).toLocaleString("es-MX")} restantes)</button>
      )}
    </div>
  )
}
