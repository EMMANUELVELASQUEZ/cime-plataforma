"use client"

import { useState } from "react"
import { FileSpreadsheet, BookOpen, Download } from "lucide-react"

/** Descarga del corte de tesorería en Excel por periodo, con atajos. */
export default function CortePanel({ hoy }: { hoy: string }) {
  const [y, m] = hoy.split("-").map(Number)
  const pad = (n: number) => String(n).padStart(2, "0")
  const fin = (yy: number, mm: number) => `${yy}-${pad(mm)}-${pad(new Date(Date.UTC(yy, mm, 0)).getUTCDate())}`
  const pm = m === 1 ? [y - 1, 12] : [y, m - 1]
  const tri = Math.floor((m - 1) / 3) * 3 + 1
  const atajos: { l: string; d: string; h: string }[] = [
    { l: "Hoy", d: hoy, h: hoy },
    { l: "Este mes", d: `${y}-${pad(m)}-01`, h: fin(y, m) },
    { l: "Mes anterior", d: `${pm[0]}-${pad(pm[1])}-01`, h: fin(pm[0], pm[1]) },
    { l: "Trimestre", d: `${y}-${pad(tri)}-01`, h: fin(y, tri + 2) },
    { l: `Año ${y}`, d: `${y}-01-01`, h: `${y}-12-31` },
  ]
  const [desde, setDesde] = useState(atajos[1].d)
  const [hasta, setHasta] = useState(atajos[1].h)
  const valido = !!desde && !!hasta && desde <= hasta

  return (
    <section className="card corte">
      <div className="corte__intro">
        <span className="corte__ico"><FileSpreadsheet size={22} /></span>
        <div>
          <h2>Corte de tesorería en Excel</h2>
          <p>Resumen ejecutivo, ingresos por mes y por concepto, pagos de colegiados, movimientos de peritos y calendario diario, listo para imprimir y firmar.</p>
        </div>
      </div>
      <div className="corte__form">
        <div className="xp-seg" role="group" aria-label="Periodos rápidos">
          {atajos.map(a => (
            <button key={a.l} type="button" aria-pressed={desde === a.d && hasta === a.h} onClick={() => { setDesde(a.d); setHasta(a.h) }}>{a.l}</button>
          ))}
        </div>
        <label>Desde<input type="date" className="input" value={desde} onChange={e => setDesde(e.target.value)} /></label>
        <label>Hasta<input type="date" className="input" value={hasta} onChange={e => setHasta(e.target.value)} /></label>
        <a className={`btn gold${valido ? "" : " is-disabled"}`} aria-disabled={!valido} href={valido ? `/api/tesoreria/corte?desde=${desde}&hasta=${hasta}` : undefined}>
          <Download size={15} /> Descargar corte
        </a>
        <a className="btn" href="/api/tesoreria/peritos/excel"><BookOpen size={15} /> Libro de peritos</a>
      </div>
    </section>
  )
}
