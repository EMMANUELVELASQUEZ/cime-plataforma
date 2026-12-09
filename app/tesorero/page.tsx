import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { flujoPorMes, ymd } from "@/lib/tesoreria"
import { plural } from "@/lib/texto"
import Link from "next/link"
import {
  TrendingUp, Wallet, Hourglass, Users, CalendarClock,
  CreditCard, PieChart, Receipt, MessageCircle, ClipboardPen, CalendarDays, ChevronRight,
} from "lucide-react"
import AvisosCarousel from "@/components/AvisosCarousel"
import { TesTile } from "@/components/tesoreria/TesUI"
import { HeroInicio, FichasInicio, saludoActual, fechaHoy, type Ficha } from "@/components/inicio/Inicio3D"

export const dynamic = "force-dynamic"

export default async function TesoreronPage() {
  const session = await auth()
  if (!session) redirect("/login")

  const hoy = new Date()
  const mesKey = ymd(hoy).slice(0, 7), anioKey = mesKey.slice(0, 4)

  const [
    totalColegiados, totalPeritos,
    pagosCount, pagosPendientes,
    flujo,
    ultimosPagos,
    porVencer,
    avisosCarousel,
    eventos,
  ] = await Promise.all([
    prisma.usuario.count({ where: { rol: "COLEGIADO" } }),
    prisma.usuario.count({ where: { rol: "PERITO" } }),
    prisma.pago.count(),
    prisma.pago.count({ where: { estado: "PENDIENTE" } }),
    flujoPorMes(Number(anioKey)),
    prisma.pago.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true, folio: true, concepto: true, monto: true, estado: true, createdAt: true,
        usuario: { select: { nombre: true, numeroColegiado: true, numeroPerito: true } },
      },
    }),
    prisma.usuario.count({
      where: {
        vigencia: { not: null },
        estado: "POR_RENOVAR",
      },
    }),
    prisma.aviso.findMany({ orderBy: [{ fijado: "desc" }, { createdAt: "desc" }], take: 8 }),
    prisma.evento.findMany({ where: { fecha: { gte: new Date() } }, orderBy: { fecha: "asc" }, take: 4 }),
  ])

  // Ingresos = pagos cobrados + movimientos contables del libro de peritos; egresos = gastos pagados (igual que Reportes)
  const sumaAnio = (o: Record<string, number>) => Object.entries(o).reduce((t, [k, v]) => (k.startsWith(anioKey) ? t + v : t), 0)
  const ingresosMes = flujo.ingresos[mesKey] ?? 0, egresosMes = flujo.egresos[mesKey] ?? 0
  const balanceAnio = Math.round((sumaAnio(flujo.ingresos) - sumaAnio(flujo.egresos)) * 100) / 100
  const pagosPagados = pagosCount - pagosPendientes
  const pctPagados = pagosCount > 0 ? Math.round(pagosPagados / pagosCount * 100) : 0

  function fmt(n: number) {
    return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
  }

  const ESTADO_COLOR: Record<string, string> = {
 PAGADO:    "ok",
 PENDIENTE: "warn",
 VENCIDO:   "bad",
 CANCELADO: "",
  }

  const nombre = (session.user?.name ?? "").split(" ").slice(0, 2).join(" ")
  const ico = { size: 17, strokeWidth: 1.9 } as const

  const fichas: Ficha[] = [
    { href: "/tesorero/reportes", icon: TrendingUp, valor: fmt(ingresosMes), label: "Ingresos del mes", nota: egresosMes ? `Egresos del mes: ${fmt(egresosMes)}` : "Pagos y peritos", tono: "ok" },
    { href: "/tesorero/reportes", icon: Wallet, valor: fmt(balanceAnio), label: `Balance ${anioKey}`, nota: "Ingresos − egresos del año", tono: balanceAnio < 0 ? "bad" : "gold" },
    { href: "/tesorero/cobranza", icon: Hourglass, valor: pagosPendientes, label: pagosPendientes === 1 ? "Pago pendiente" : "Pagos pendientes", nota: `${pctPagados}% cobrado`, tono: pagosPendientes > 10 ? "bad" : "warn" },
    { href: "/tesorero/pagos", icon: Users, valor: totalColegiados + totalPeritos, label: "Miembros", nota: `${plural(totalColegiados, "colegiado")} · ${plural(totalPeritos, "perito")}`, tono: "blue" },
    { href: "/tesorero/cobranza", icon: CalendarClock, valor: porVencer, label: "Por renovar", nota: "Vigencia próxima a vencer", tono: porVencer > 0 ? "warn" : "teal" },
  ]

  return (
    <>
      <HeroInicio
        eyebrow={`Tesorería · ${fechaHoy()}`}
        saludo={saludoActual()}
        nombre={nombre || "Tesorería"}
        chips={[
          { texto: "Contador · Tesorero", tipo: "gold" },
          { texto: "CIME Veracruz" },
          ...(pagosPendientes > 0 ? [{ texto: `${pagosPendientes} ${pagosPendientes === 1 ? "pago pendiente" : "pagos pendientes"}`, tipo: "warn" as const }] : [{ texto: "Cobranza al día", tipo: "ok" as const }]),
        ]}
        panel={{
          etiqueta: `Ingresos de ${hoy.toLocaleDateString("es-MX", { month: "long", timeZone: "America/Mexico_City" })}`,
          valor: fmt(ingresosMes),
          anillo: pctPagados,
          nota: <><b>{pctPagados}%</b> de los pagos registrados ya está cobrado</>,
        }}
      />

      {avisosCarousel.length > 0 ? (
        <div className="hx-split">
          <FichasInicio etiqueta="Resumen de tesorería" items={fichas} vertical titulo="Resumen de tesorería" />
          <AvisosCarousel
            avisos={avisosCarousel.map(a => ({ ...a, createdAt: a.createdAt.toISOString() }))}
            titulo="Avisos del Colegio"
            href="/tesorero/avisos"
          />
        </div>
      ) : (
        <FichasInicio etiqueta="Resumen de tesorería" items={fichas} />
      )}

      <div className="tes-tiles">
        <TesTile href="/tesorero/captura"          label="Captura de ingresos" desc="Registrar cantidades por lote"   icon={<ClipboardPen {...ico} />} />
        <TesTile href="/tesorero/calendario"       label="Calendario"         desc="Cobros, vencimientos y eventos"   icon={<CalendarDays {...ico} />} />
        <TesTile href="/tesorero/pagos"            label="Registro de pagos"  desc="Tabla completa de pagos"          icon={<CreditCard {...ico} />} />
        <TesTile href="/tesorero/cobranza"         label="Cobranza pendiente" desc="Miembros con saldo abierto"       icon={<TrendingUp {...ico} />} />
        <TesTile href="/tesorero/cobranza-peritos" label="Cobranza peritos"   desc="Cursos y cuotas de peritos"       icon={<Wallet {...ico} />} />
        <TesTile href="/tesorero/reportes"         label="Reportes"           desc="Resumen financiero y análisis"    icon={<PieChart {...ico} />} />
        <TesTile href="/tesorero/facturas"         label="Facturas"           desc="Comprobantes y facturas emitidas" icon={<Receipt {...ico} />} />
        <TesTile href="/tesorero/mensajes"         label="Mensajes"           desc="Comunicación con miembros"        icon={<MessageCircle {...ico} />} />
      </div>

      <div className="tes-bottom">
      {/* Recent payments */}
      <div className="card">
        <div style={{ padding: "16px 24px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="font-montserrat" style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--fg)" }}>Pagos recientes</h2>
          <Link href="/tesorero/pagos" className="btn sm">Ver todos →</Link>
        </div>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table>
            <thead>
              <tr>
                <th>Folio</th>
                <th>Miembro</th>
                <th>Concepto</th>
                <th style={{ textAlign: "right" }}>Monto</th>
                <th>Estado</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {ultimosPagos.map(p => (
                <tr key={p.id}>
                  <td className="mono" style={{ fontSize: ".78rem" }}>{p.folio}</td>
                  <td style={{ fontSize: ".87rem" }}>{p.usuario.nombre}</td>
                  <td style={{ fontSize: ".87rem", color: "var(--muted)" }}>{p.concepto}</td>
                  <td className="tes-money" style={{ textAlign: "right" }}>
                    {fmt(p.monto)}
                  </td>
                  <td><span className={`chip nodot ${ESTADO_COLOR[p.estado] ?? ""}`}>{p.estado}</span></td>
                  <td style={{ fontSize: ".8rem", color: "var(--muted)" }}>
                    {new Date(p.createdAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })}
                  </td>
                </tr>
              ))}
              {ultimosPagos.length === 0 && (
                <tr><td colSpan={6}><div className="empty">Sin pagos registrados aún.</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Próximos eventos */}
      <section className="hm-sec tes-events">
        <div className="hm-sec__h">
          <h2>Próximos eventos</h2>
          <Link href="/tesorero/calendario" className="hm-more">Ver calendario <ChevronRight size={15} /></Link>
        </div>
        {eventos.length > 0 ? (
          <ul className="hm-list">
            {eventos.map(ev => {
              const f = new Date(ev.fecha)
              const dia = f.toLocaleDateString("es-MX", { day: "numeric", timeZone: "America/Mexico_City" })
              const mes = f.toLocaleDateString("es-MX", { month: "short", timeZone: "America/Mexico_City" }).replace(".", "")
              return (
                <li key={ev.id}>
                  <Link href="/tesorero/calendario" className="hm-row">
                    <span className="hm-date-chip"><b>{dia}</b><small>{mes}</small></span>
                    <span className="hm-row__txt">
                      <b>{ev.titulo}</b>
                      <small>{[ev.tipo, ev.hora, ev.lugar].filter(Boolean).join(" · ")}</small>
                    </span>
                    <ChevronRight size={16} className="hm-row__go" />
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="hm-list tes-events__empty">
            <CalendarDays size={22} />
            <b>Sin eventos próximos</b>
            <span>Cuando el Colegio programe uno, aparecerá aquí.</span>
          </div>
        )}
      </section>
      </div>
    </>
  )
}
