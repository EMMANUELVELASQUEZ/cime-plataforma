import Link from "next/link"
import {
  CalendarDays, ChevronLeft, ChevronRight, FileSpreadsheet, ClipboardPen, Wallet, Hourglass, Award, Clock, MapPin, ArrowDownCircle,
} from "lucide-react"
import { TesHero, TesKpi } from "@/components/tesoreria/TesUI"
import { cargarCorte, limitesMes, money, ymd, sumarDias, fechaLarga, MESES, esYmd } from "@/lib/tesoreria"

export const dynamic = "force-dynamic"

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
const compacto = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toLocaleString("es-MX", { maximumFractionDigits: n >= 100000 ? 0 : 1 })}k` : `$${Math.round(n)}`

export default async function CalendarioTesoreriaPage({ searchParams }: { searchParams: { mes?: string; dia?: string } }) {
  const hoy = ymd(new Date())
  const mes = /^\d{4}-\d{2}$/.test(searchParams.mes ?? "") ? searchParams.mes! : hoy.slice(0, 7)
  const { desde, hasta } = limitesMes(mes)
  const dia = esYmd(searchParams.dia) && searchParams.dia!.startsWith(mes) ? searchParams.dia! : null
  const c = await cargarCorte(desde, hasta)

  const [y, m] = mes.split("-").map(Number)
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`

  // Índice por día
  type Dia = { cobrado: number; nCobrado: number; pendiente: number; vence: number; nVence: number; eventos: number; gasto: number }
  const porDia = new Map<string, Dia>()
  const get = (k: string) => porDia.get(k) ?? (porDia.set(k, { cobrado: 0, nCobrado: 0, pendiente: 0, vence: 0, nVence: 0, eventos: 0, gasto: 0 }), porDia.get(k)!)
  for (const p of c.pagos) {
    const d = get(ymd(p.createdAt))
    if (p.estado === "PAGADO") { d.cobrado += p.monto; d.nCobrado++ } else d.pendiente += p.monto
  }
  for (const p of c.vencimientos) if (p.vencimiento) { const d = get(ymd(p.vencimiento)); d.vence += p.monto; d.nVence++ }
  for (const e of c.eventos) get(ymd(e.fecha)).eventos++
  for (const e of c.egresos) if (e.estado === "PAGADO") get(ymd(e.fecha)).gasto += e.total
  const maxDia = Math.max(1, ...Array.from(porDia.values()).map(d => d.cobrado))

  // Retícula lunes-domingo
  const primerDow = (new Date(`${desde}T12:00:00Z`).getUTCDay() + 6) % 7
  const celdas: (string | null)[] = Array.from({ length: primerDow }, () => null)
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) celdas.push(d)
  while (celdas.length % 7) celdas.push(null)

  const t = c.totales
  const sel = dia ? {
    pagos: c.pagos.filter(p => ymd(p.createdAt) === dia),
    vencen: c.vencimientos.filter(p => p.vencimiento && ymd(p.vencimiento) === dia),
    eventos: c.eventos.filter(e => ymd(e.fecha) === dia),
    egresos: c.egresos.filter(e => ymd(e.fecha) === dia),
  } : null
  const href = (q: Record<string, string>) => `?${new URLSearchParams(q).toString()}`
  const excel = dia ? `/api/tesoreria/corte?desde=${dia}&hasta=${dia}` : `/api/tesoreria/corte?desde=${desde}&hasta=${hasta}`

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Calendario"
        title="Calendario"
        highlight="financiero"
        sub="Cobros por día, vencimientos de pagos pendientes y eventos del Colegio. Selecciona un día para ver el detalle o descarga el corte en Excel."
        icon={<CalendarDays size={26} strokeWidth={1.6} />}
        figure={money(t.ingresos)}
        figureLabel={`Ingresos de ${MESES[m - 1].toLowerCase()}`}
      />

      <div className="tes-kpis">
        <TesKpi label="Cobrado en el mes" value={money(t.cobrado)} sub={`${t.operacionesCobradas} pago${t.operacionesCobradas !== 1 ? "s" : ""}`} tone="ok" icon={<Wallet size={17} strokeWidth={1.9} />} />
        <TesKpi label="Peritos (libro)" value={money(t.peritos)} sub={`${t.movimientosPeritos} movimiento${t.movimientosPeritos !== 1 ? "s" : ""}`} tone="gold" icon={<Award size={17} strokeWidth={1.9} />} />
        <TesKpi label="Vence este mes" value={money(t.porVencer)} sub={`${c.vencimientos.length} pago${c.vencimientos.length !== 1 ? "s" : ""} por cobrar`} tone={c.vencimientos.length ? "warn" : "mute"} icon={<Hourglass size={17} strokeWidth={1.9} />} />
        <TesKpi label="Egresos del mes" value={money(t.egresos)} sub={`Balance ${money(t.balance)}`} tone={t.egresos ? "bad" : "mute"} icon={<ArrowDownCircle size={17} strokeWidth={1.9} />} />
      </div>

      <div className="cal-layout">
        <section className="card cal">
          <header className="cal-bar">
            <div className="cal-nav">
              <Link className="xp-icon" href={href({ mes: prev })} aria-label="Mes anterior" scroll={false}><ChevronLeft size={16} /></Link>
              <h2>{MESES[m - 1]} <span>{y}</span></h2>
              <Link className="xp-icon" href={href({ mes: next })} aria-label="Mes siguiente" scroll={false}><ChevronRight size={16} /></Link>
              {mes !== hoy.slice(0, 7) && <Link className="btn sm ghost" href="?" scroll={false}>Hoy</Link>}
            </div>
            <div className="cal-legend">
              <span><i className="ok" />Cobrado</span><span><i className="warn" />Vence</span><span><i className="info" />Evento</span><span><i className="bad" />Gasto</span>
            </div>
          </header>

          <div className="cal-grid" role="grid" aria-label={`${MESES[m - 1]} ${y}`}>
            {DIAS.map(d => <div key={d} className="cal-dow" role="columnheader">{d}</div>)}
            {celdas.map((d, i) => {
              if (!d) return <div key={`v${i}`} className="cal-cell is-out" aria-hidden="true" />
              const info = porDia.get(d)
              const intensidad = info?.cobrado ? 0.08 + 0.32 * (info.cobrado / maxDia) : 0
              return (
                <Link
                  key={d} href={href(dia === d ? { mes } : { mes, dia: d })} scroll={false} role="gridcell"
                  className={`cal-cell${d === hoy ? " is-today" : ""}${d === dia ? " is-sel" : ""}${i % 7 >= 5 ? " is-we" : ""}`}
                  style={intensidad ? { ["--heat" as any]: intensidad } : undefined}
                  aria-label={`${fechaLarga(d)}${info?.cobrado ? `, cobrado ${money(info.cobrado)}` : ""}${info?.nVence ? `, ${info.nVence} vencimientos` : ""}`}
                >
                  <span className="cal-d">{Number(d.slice(8))}</span>
                  {info?.cobrado ? <span className="cal-amt">{compacto(info.cobrado)}<small>{info.nCobrado} pago{info.nCobrado !== 1 ? "s" : ""}</small></span> : null}
                  <span className="cal-tags">
                    {info?.nVence ? <em className="warn">{info.nVence} vence</em> : null}
                    {info?.pendiente ? <em className="mute">{compacto(info.pendiente)} pend.</em> : null}
                    {info?.eventos ? <em className="info">{info.eventos} evento{info.eventos !== 1 ? "s" : ""}</em> : null}
                    {info?.gasto ? <em className="bad">−{compacto(info.gasto)}</em> : null}
                  </span>
                </Link>
              )
            })}
          </div>
        </section>

        <aside className="card cal-side">
          <header className="cal-side__head">
            <span>{dia ? "Detalle del día" : "Resumen del mes"}</span>
            <h3>{dia ? fechaLarga(dia) : `${MESES[m - 1]} ${y}`}</h3>
          </header>

          <div className="cal-side__acts">
            <a className="btn sm gold" href={excel}><FileSpreadsheet size={14} /> {dia ? "Excel del día" : "Excel del mes"}</a>
            <Link className="btn sm" href="/tesorero/captura"><ClipboardPen size={14} /> Capturar</Link>
          </div>

          {sel ? (
            <div className="cal-list">
              <h4>Cobros y registros <b>{money(sel.pagos.filter(p => p.estado === "PAGADO").reduce((s, p) => s + p.monto, 0))}</b></h4>
              {sel.pagos.map(p => (
                <div key={p.id} className="cal-item">
                  <div><b>{p.usuario.nombre}</b><span>{p.concepto} · <span className="mono">{p.folio}</span></span></div>
                  <div className="r"><b className={p.estado === "PAGADO" ? "ok" : "warn"}>{money(p.monto)}</b><span>{p.estado.toLowerCase()}</span></div>
                </div>
              ))}
              {!sel.pagos.length && <p className="cal-empty">Sin pagos registrados este día.</p>}

              <h4>Vencimientos <b className="warn">{money(sel.vencen.reduce((s, p) => s + p.monto, 0))}</b></h4>
              {sel.vencen.map(p => (
                <div key={p.id} className="cal-item">
                  <div><b>{p.usuario.nombre}</b><span>{p.concepto}</span></div>
                  <div className="r"><b className="warn">{money(p.monto)}</b><span>{p.estado.toLowerCase()}</span></div>
                </div>
              ))}
              {!sel.vencen.length && <p className="cal-empty">Nada vence este día.</p>}

              <h4>Gastos <b className="bad">{money(sel.egresos.filter(e => e.estado === "PAGADO").reduce((s, e) => s + e.total, 0))}</b></h4>
              {sel.egresos.map(e => (
                <Link key={e.id} href="/tesorero/egresos" className="cal-item link">
                  <div><b>{e.proveedor}</b><span>{e.concepto} · {e.categoria}</span></div>
                  <div className="r"><b className="bad">{money(e.total)}</b><span>{e.estado.toLowerCase()}</span></div>
                </Link>
              ))}
              {!sel.egresos.length && <p className="cal-empty">Sin gastos este día.</p>}

              <h4>Eventos</h4>
              {sel.eventos.map(e => (
                <div key={e.id} className="cal-item">
                  <div><b>{e.titulo}</b><span><Clock size={11} /> {e.hora} · <MapPin size={11} /> {e.lugar}</span></div>
                  <div className="r"><span className="chip nodot info">{e.tipo}</span></div>
                </div>
              ))}
              {!sel.eventos.length && <p className="cal-empty">Sin eventos.</p>}
            </div>
          ) : (
            <div className="cal-list">
              <h4>Próximos vencimientos</h4>
              {c.vencimientos.slice(0, 8).map(p => (
                <Link key={p.id} href={href({ mes, dia: ymd(p.vencimiento!) })} scroll={false} className="cal-item link">
                  <div><b>{p.usuario.nombre}</b><span>{p.concepto}</span></div>
                  <div className="r"><b className="warn">{money(p.monto)}</b><span>{Number(ymd(p.vencimiento!).slice(8))} {MESES[m - 1].slice(0, 3).toLowerCase()}</span></div>
                </Link>
              ))}
              {!c.vencimientos.length && <p className="cal-empty">Sin vencimientos este mes.</p>}

              <h4>Movimientos de peritos <b>{money(t.peritos)}</b></h4>
              {c.movimientos.slice(0, 8).map(x => (
                <Link key={x.id} href={`/tesorero/cobranza-peritos/${x.usuario.id}`} className="cal-item link">
                  <div><b>{x.usuario.nombre}</b><span>{x.concepto.split("\n")[0]}</span></div>
                  <div className="r"><b>{x.total !== null ? money(x.total) : "—"}</b><span>{x.contabilizar ? "suma" : "referencia"}</span></div>
                </Link>
              ))}
              {c.movimientos.length > 8 && <p className="cal-empty">y {c.movimientos.length - 8} más en el Excel del mes.</p>}
              {!c.movimientos.length && <p className="cal-empty">Sin movimientos de peritos este mes.</p>}

              <h4>Gastos del mes <b className="bad">{money(t.egresos)}</b></h4>
              {c.egresos.slice(0, 6).map(e => (
                <Link key={e.id} href={href({ mes, dia: ymd(e.fecha) })} scroll={false} className="cal-item link">
                  <div><b>{e.proveedor}</b><span>{e.concepto}</span></div>
                  <div className="r"><b className="bad">{money(e.total)}</b><span>{Number(ymd(e.fecha).slice(8))} {MESES[m - 1].slice(0, 3).toLowerCase()}</span></div>
                </Link>
              ))}
              {c.egresos.length > 6 && <p className="cal-empty">y {c.egresos.length - 6} más en el Libro de Egresos.</p>}
              {!c.egresos.length && <p className="cal-empty">Sin gastos este mes.</p>}

              <h4>Eventos del mes</h4>
              {c.eventos.slice(0, 6).map(e => (
                <Link key={e.id} href={href({ mes, dia: ymd(e.fecha) })} scroll={false} className="cal-item link">
                  <div><b>{e.titulo}</b><span>{e.hora} · {e.lugar}</span></div>
                  <div className="r"><span>{Number(ymd(e.fecha).slice(8))} {MESES[m - 1].slice(0, 3).toLowerCase()}</span></div>
                </Link>
              ))}
              {!c.eventos.length && <p className="cal-empty">Sin eventos este mes.</p>}
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
