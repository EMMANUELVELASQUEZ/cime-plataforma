"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Search, FileSpreadsheet, Upload, ChevronRight, ArrowUpDown } from "lucide-react"
import ImportarExcel from "./ImportarExcel"

type Situacion = "AL_DIA" | "SALDO_MENOR" | "CON_SALDO" | "SIN_REGISTROS"
export interface FilaPerito {
  id: string; hoja: string; nombre: string; numeroPerito: string | null
  inv2025: number; inv2026: number; acumulado: number; movimientos: number
  esperado: number; registrado: number; saldo: number; pendientes: number; conceptos: number
  situacion: Situacion; validacion: string | null; pericias: number
}

const SIT: Record<Situacion, { label: string; tone: string }> = {
  AL_DIA: { label: "AL DÍA", tone: "ok" }, SALDO_MENOR: { label: "SALDO MENOR", tone: "warn" },
  CON_SALDO: { label: "CON SALDO", tone: "bad" }, SIN_REGISTROS: { label: "SIN DATOS", tone: "mute" },
}
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })
type Orden = "nombre" | "acumulado" | "saldo"

export default function ConcentradoPeritos({ filas }: { filas: FilaPerito[] }) {
  const router = useRouter()
  const [q, setQ] = useState("")
  const [filtro, setFiltro] = useState<"todos" | "saldo" | "aldia" | "sindatos">("todos")
  const [orden, setOrden] = useState<Orden>("nombre")
  const [importar, setImportar] = useState(false)

  const vista = useMemo(() => {
    const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    const k = n(q.trim())
    return filas
      .filter(f => !k || n(f.nombre).includes(k) || f.hoja.toLowerCase().includes(k) || (f.numeroPerito ?? "").includes(k))
      .filter(f => filtro === "todos" || (filtro === "saldo" && f.saldo > 0) || (filtro === "aldia" && f.situacion === "AL_DIA") || (filtro === "sindatos" && f.situacion === "SIN_REGISTROS"))
      .sort((a, b) => orden === "nombre" ? a.nombre.localeCompare(b.nombre, "es") : (b[orden] - a[orden]))
  }, [filas, q, filtro, orden])

  const tot = vista.reduce((a, f) => ({ i25: a.i25 + f.inv2025, i26: a.i26 + f.inv2026, ac: a.ac + f.acumulado, mv: a.mv + f.movimientos, es: a.es + f.esperado, re: a.re + f.registrado, sa: a.sa + f.saldo }),
    { i25: 0, i26: 0, ac: 0, mv: 0, es: 0, re: 0, sa: 0 })
  const cuenta = (k: typeof filtro) => filas.filter(f => k === "todos" || (k === "saldo" && f.saldo > 0) || (k === "aldia" && f.situacion === "AL_DIA") || (k === "sindatos" && f.situacion === "SIN_REGISTROS")).length

  const Th = ({ k, children, className }: { k?: Orden; children: React.ReactNode; className?: string }) => (
    <th className={className}>
      {k ? <button onClick={() => setOrden(k)} style={{ all: "unset", cursor: "pointer", display: "inline-flex", gap: 4, alignItems: "center", color: orden === k ? "#E8C060" : "inherit" }}>{children}<ArrowUpDown size={11} /></button> : children}
    </th>
  )

  return (
    <>
      <div className="xp-bar">
        <div className="xp-bar__left">
          <label className="xp-search">
            <Search size={15} />
            <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar perito, hoja o número…" aria-label="Buscar perito" />
          </label>
          <div className="xp-seg" role="group" aria-label="Filtrar">
            {([["todos", "Todos"], ["saldo", "Con saldo"], ["aldia", "Al día"], ["sindatos", "Sin datos"]] as const).map(([k, l]) => (
              <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{l} · {cuenta(k)}</button>
            ))}
          </div>
        </div>
        <div className="xp-bar__right">
          <button className="btn" onClick={() => setImportar(true)}><Upload size={15} /> Importar Excel</button>
          <a className="btn gold" href="/api/tesoreria/peritos/excel" download><FileSpreadsheet size={15} /> Descargar Excel</a>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="xp-sec">
          <h3>Concentrado ejecutivo</h3>
          <small>{vista.length} de {filas.length} peritos · clic en un perito para abrir su expediente</small>
        </div>
        <div className="xp-scroll">
          <table className="xp-table">
            <thead>
              <tr>
                <th className="c">Hoja</th>
                <Th k="nombre">Ingeniero</Th>
                <th className="r">Inversión 2025</th>
                <th className="r">Inversión 2026</th>
                <Th k="acumulado" className="r">Acumulado</Th>
                <th className="c">Movs.</th>
                <th className="r">Esperado</th>
                <th className="r">Registrado</th>
                <Th k="saldo" className="r">Saldo</Th>
                <th className="c">Situación</th>
                <th className="c">Refrendo</th>
                <th aria-label="Abrir" />
              </tr>
            </thead>
            <tbody>
              {vista.map(f => (
                <tr key={f.id} className="xp-link" onClick={() => router.push(`/tesorero/cobranza-peritos/${f.id}`)}>
                  <td className="c mono" style={{ fontSize: ".72rem", color: "var(--muted)" }}>{f.hoja.replace("PERITO ", "P-")}</td>
                  <td className="xp-name"><b>{f.nombre}</b></td>
                  <td className="r xp-num">{money(f.inv2025)}</td>
                  <td className="r xp-num">{money(f.inv2026)}</td>
                  <td className="r xp-num"><b>{money(f.acumulado)}</b></td>
                  <td className="c xp-num">{f.movimientos}</td>
                  <td className="r xp-num">{money(f.esperado)}</td>
                  <td className="r xp-num" style={{ color: "var(--ok)" }}>{money(f.registrado)}</td>
                  <td className="r xp-num" style={{ color: f.saldo > 0 ? "var(--bad)" : "var(--muted)", fontWeight: 700 }} title={`${f.pendientes} de ${f.conceptos} conceptos pendientes`}>{money(f.saldo)}{f.pendientes > 0 && <div style={{ fontSize: ".68rem", fontWeight: 500, color: "var(--muted)" }}>{f.pendientes} pend.</div>}</td>
                  <td className="c" style={{ whiteSpace: "nowrap" }}><span className={`xp-sit ${SIT[f.situacion].tone}`}>{SIT[f.situacion].label}</span></td>
                  <td className="c" style={{ fontSize: ".72rem" }}>{f.validacion ? <span className={`xp-sit ${f.validacion === "VALIDADO" ? "ok" : "warn"}`}>{f.validacion}</span> : <span className="xp-muted">—</span>}</td>
                  <td><ChevronRight size={16} style={{ color: "var(--muted)" }} /></td>
                </tr>
              ))}
              {!vista.length && <tr><td colSpan={12} className="xp-muted" style={{ textAlign: "center", padding: 28 }}>No hay peritos que coincidan con la búsqueda.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td /><td>TOTAL ({vista.length})</td>
                <td className="r xp-num">{money(tot.i25)}</td><td className="r xp-num">{money(tot.i26)}</td><td className="r xp-num">{money(tot.ac)}</td>
                <td className="c xp-num">{tot.mv}</td><td className="r xp-num">{money(tot.es)}</td><td className="r xp-num">{money(tot.re)}</td>
                <td className="r xp-num">{money(tot.sa)}</td><td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {importar && <ImportarExcel onClose={() => setImportar(false)} onDone={() => router.refresh()} />}
    </>
  )
}
