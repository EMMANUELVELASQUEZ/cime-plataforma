import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { PieChart, Wallet, Hourglass, Scale, ArrowDownCircle } from "lucide-react"
import { TesHero, TesKpi } from "@/components/tesoreria/TesUI"
import CortePanel from "@/components/tesoreria/CortePanel"
import { flujoPorMes, ymd, inicioDia, MESES, MESES_CORTOS, TZ } from "@/lib/tesoreria"

export const dynamic = "force-dynamic"

const fmt = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
const compacto = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toLocaleString("es-MX", { maximumFractionDigits: 1 })}k` : `$${Math.round(n)}`)

export default async function ReportesTesoreriaPage({ searchParams }: { searchParams: { anio?: string } }) {
  const hoy = ymd(new Date())
  const anioHoy = Number(hoy.slice(0, 4))

  // Ejercicios con movimientos (pagos, libro de peritos o egresos) + el año en curso
  const [aPagos, aEgresos, aMovs] = await Promise.all([
    prisma.$queryRaw<{ a: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ})::int AS a FROM "Pago"`,
    prisma.$queryRaw<{ a: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "fecha" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ})::int AS a FROM "Egreso"`,
    prisma.movimientoPerito.findMany({ distinct: ["anio"], select: { anio: true } }),
  ])
  const anios = Array.from(new Set([anioHoy, ...aPagos.map(r => r.a), ...aEgresos.map(r => r.a), ...aMovs.map(m => m.anio)])).filter(a => a >= 2000 && a <= 2100).sort((a, b) => b - a)
  const pedido = Number(searchParams.anio)
  const anio = anios.includes(pedido) ? pedido : anioHoy
  const gte = inicioDia(`${anio}-01-01`), lt = inicioDia(`${anio + 1}-01-01`)

  const [flujo, topConceptos, porCategoria, pendiente, vencido] = await Promise.all([
    flujoPorMes(anio),
    prisma.pago.groupBy({ by: ["concepto"], where: { estado: "PAGADO", createdAt: { gte, lt } }, _sum: { monto: true }, _count: { id: true }, orderBy: { _sum: { monto: "desc" } }, take: 8 }),
    prisma.egreso.groupBy({ by: ["categoria"], where: { estado: "PAGADO", fecha: { gte, lt } }, _sum: { total: true }, _count: { id: true }, orderBy: { _sum: { total: "desc" } } }),
    prisma.pago.aggregate({ where: { estado: "PENDIENTE" }, _sum: { monto: true }, _count: { id: true } }),
    prisma.pago.aggregate({ where: { estado: "VENCIDO" }, _sum: { monto: true }, _count: { id: true } }),
  ])

  const sinMes = flujo.ingresos[`${anio}-00`] ?? 0
  const meses = Array.from({ length: 12 }, (_, i) => {
    const k = `${anio}-${String(i + 1).padStart(2, "0")}`
    const ing = flujo.ingresos[k] ?? 0, egr = flujo.egresos[k] ?? 0
    return { i, ing, egr, bal: ing - egr }
  })
  let acumulado = sinMes
  const filas = meses.map(m => ({ ...m, acum: (acumulado += m.bal) }))
  const totIng = meses.reduce((s, m) => s + m.ing, 0) + sinMes
  const totEgr = meses.reduce((s, m) => s + m.egr, 0)
  const balance = totIng - totEgr
  const maxBar = Math.max(1, ...meses.flatMap(m => [m.ing, m.egr]))
  const mesHoy = anio === anioHoy ? Number(hoy.slice(5, 7)) - 1 : -1
  const porCobrar = (pendiente._sum.monto ?? 0) + (vencido._sum.monto ?? 0)
  const totConceptos = topConceptos.reduce((s, c) => s + (c._sum.monto ?? 0), 0)

  return (
    <>
      <TesHero
        eyebrow={`Tesorería · Ejercicio ${anio}`}
        title="Reportes"
        highlight="financieros"
        sub={`Ingresos, egresos y balance del ejercicio ${anio}. Los ingresos suman pagos cobrados y el libro de peritos; los egresos, los gastos pagados.`}
        icon={<PieChart size={26} strokeWidth={1.6} />}
        figure={fmt(balance)}
        figureLabel={`Balance ${anio}`}
      />

      <nav className="rep-anios" aria-label="Ejercicio">
        <span>Ejercicio</span>
        {anios.map(a => <Link key={a} href={a === anioHoy ? "?" : `?anio=${a}`} className={a === anio ? "on" : ""} scroll={false} aria-current={a === anio ? "page" : undefined}>{a}</Link>)}
      </nav>

      <div className="tes-kpis">
        <TesKpi label={`Ingresos ${anio}`} value={fmt(totIng)} sub={sinMes ? `incluye ${fmt(sinMes)} de peritos sin mes` : "Pagos cobrados + peritos"} tone="ok" icon={<Wallet size={17} strokeWidth={1.9} />} />
        <TesKpi label={`Egresos ${anio}`} value={fmt(totEgr)} sub={`${porCategoria.reduce((s, c) => s + c._count.id, 0)} gastos pagados`} tone={totEgr ? "bad" : "mute"} icon={<ArrowDownCircle size={17} strokeWidth={1.9} />} />
        <TesKpi label="Balance" value={fmt(balance)} sub={balance >= 0 ? "Superávit del ejercicio" : "Déficit del ejercicio"} tone={balance >= 0 ? "gold" : "bad"} icon={<Scale size={17} strokeWidth={1.9} />} />
        <TesKpi label="Por cobrar (hoy)" value={fmt(porCobrar)} sub={`${pendiente._count.id + vencido._count.id} pagos pendientes o vencidos`} tone={porCobrar ? "warn" : "mute"} icon={<Hourglass size={17} strokeWidth={1.9} />} />
      </div>

      <CortePanel hoy={hoy} />

      <section className="card rep-flujo">
        <header className="rep-h">
          <div><h2>Ingresos y egresos por mes · {anio}</h2><p>Barras: ingresos (azul) y egresos (rojo). La tabla muestra el balance mensual y el acumulado.</p></div>
          <div className="rep-leyenda"><span className="i">Ingresos</span><span className="e">Egresos</span></div>
        </header>
        <div className="rep-barras" role="img" aria-label={`Ingresos y egresos por mes de ${anio}`}>
          {meses.map(m => (
            <div key={m.i} className={`rep-mes ${m.i === mesHoy ? "hoy" : ""}`} title={`${MESES[m.i]}: ingresos ${fmt(m.ing)} · egresos ${fmt(m.egr)} · balance ${fmt(m.bal)}`}>
              <div className="rep-par">
                <i className="i" style={{ height: `${(m.ing / maxBar) * 100}%` }} />
                <i className="e" style={{ height: `${(m.egr / maxBar) * 100}%` }} />
              </div>
              <b className={m.bal < 0 ? "neg" : ""}>{m.ing || m.egr ? compacto(m.bal) : ""}</b>
              <span>{MESES_CORTOS[m.i].replace(".", "")}</span>
            </div>
          ))}
        </div>
        <div className="table-wrap">
          <table className="xp-table rep-tabla">
            <thead><tr><th>Mes</th><th className="r">Ingresos</th><th className="r">Egresos</th><th className="r">Balance</th><th className="r">Acumulado</th></tr></thead>
            <tbody>
              {sinMes > 0 && <tr className="muted"><td>Peritos sin mes asignado</td><td className="r xp-num">{fmt(sinMes)}</td><td className="r xp-num">—</td><td className="r xp-num">{fmt(sinMes)}</td><td className="r xp-num">{fmt(sinMes)}</td></tr>}
              {filas.map(f => (
                <tr key={f.i} className={f.i === mesHoy ? "hoy" : ""}>
                  <td>{MESES[f.i]}</td>
                  <td className="r xp-num">{f.ing ? fmt(f.ing) : "—"}</td>
                  <td className="r xp-num">{f.egr ? fmt(f.egr) : "—"}</td>
                  <td className={`r xp-num ${f.bal < 0 ? "neg" : ""}`}><b>{f.ing || f.egr ? fmt(f.bal) : "—"}</b></td>
                  <td className={`r xp-num ${f.acum < 0 ? "neg" : ""}`}>{fmt(f.acum)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>Total {anio}</td><td className="r xp-num">{fmt(totIng)}</td><td className="r xp-num">{fmt(totEgr)}</td><td className={`r xp-num ${balance < 0 ? "neg" : ""}`}>{fmt(balance)}</td><td /></tr></tfoot>
          </table>
        </div>
      </section>

      <div className="tes-split rep-dos">
        <section className="card">
          <header className="rep-h"><div><h2>Ingresos por concepto</h2><p>Pagos cobrados en {anio}</p></div></header>
          <ul className="rep-lista">
            {topConceptos.map(c => {
              const pct = totConceptos ? Math.round(((c._sum.monto ?? 0) / totConceptos) * 100) : 0
              return (
                <li key={c.concepto}>
                  <div><span title={c.concepto}>{c.concepto}</span><b className="xp-num">{fmt(c._sum.monto ?? 0)}</b></div>
                  <i className="rep-meter"><i style={{ width: `${pct}%` }} /></i>
                  <small>{c._count.id} pago{c._count.id !== 1 ? "s" : ""} · {pct}%</small>
                </li>
              )
            })}
            {!topConceptos.length && <li className="empty">Sin pagos cobrados en {anio}.</li>}
          </ul>
        </section>
        <section className="card">
          <header className="rep-h"><div><h2>Egresos por categoría</h2><p>Gastos pagados en {anio}</p></div><Link className="btn sm" href={`/tesorero/egresos?anio=${anio}`}>Ver libro</Link></header>
          <ul className="rep-lista e">
            {porCategoria.map(c => {
              const pct = totEgr ? Math.round(((c._sum.total ?? 0) / totEgr) * 100) : 0
              return (
                <li key={c.categoria}>
                  <div><span>{c.categoria}</span><b className="xp-num">{fmt(c._sum.total ?? 0)}</b></div>
                  <i className="rep-meter"><i style={{ width: `${pct}%` }} /></i>
                  <small>{c._count.id} gasto{c._count.id !== 1 ? "s" : ""} · {pct}%</small>
                </li>
              )
            })}
            {!porCategoria.length && <li className="empty">Sin gastos registrados en {anio}. <Link href="/tesorero/egresos">Registrar en el Libro de Egresos</Link></li>}
          </ul>
        </section>
      </div>
    </>
  )
}
