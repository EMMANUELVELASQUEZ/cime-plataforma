import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import {
  TrendingUp, Wallet, Hourglass, Users, CalendarClock,
  CreditCard, PieChart, Receipt, MessageCircle, ClipboardPen, CalendarDays,
} from "lucide-react"
import { TesTile } from "@/components/tesoreria/TesUI"
import { HeroInicio, FichasInicio, saludoActual, fechaHoy } from "@/components/inicio/Inicio3D"

export const dynamic = "force-dynamic"

export default async function TesoreronPage() {
  const session = await auth()
  if (!session) redirect("/login")

  const hoy = new Date()
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)

  const [
    totalColegiados, totalPeritos,
    pagosCount, pagosPendientes,
    ingresosMes, ingresoTotal,
    ultimosPagos,
    porVencer,
  ] = await Promise.all([
    prisma.usuario.count({ where: { rol: "COLEGIADO" } }),
    prisma.usuario.count({ where: { rol: "PERITO" } }),
    prisma.pago.count(),
    prisma.pago.count({ where: { estado: "PENDIENTE" } }),
    prisma.pago.aggregate({ where: { estado: "PAGADO", createdAt: { gte: inicioMes } }, _sum: { monto: true } }),
    prisma.pago.aggregate({ where: { estado: "PAGADO" }, _sum: { monto: true } }),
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
  ])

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
          valor: fmt(ingresosMes._sum.monto ?? 0),
          anillo: pctPagados,
          nota: <><b>{pctPagados}%</b> de los pagos registrados ya está cobrado</>,
        }}
      />

      <FichasInicio etiqueta="Resumen de tesorería" items={[
        { href: "/tesorero/reportes", icon: TrendingUp, valor: fmt(ingresosMes._sum.monto ?? 0), label: "Ingresos del mes", nota: "Pagos confirmados", tono: "ok" },
        { href: "/tesorero/reportes", icon: Wallet, valor: fmt(ingresoTotal._sum.monto ?? 0), label: "Total recaudado", nota: "Histórico acumulado", tono: "gold" },
        { href: "/tesorero/cobranza", icon: Hourglass, valor: pagosPendientes, label: pagosPendientes === 1 ? "Pago pendiente" : "Pagos pendientes", nota: `${pctPagados}% cobrado`, tono: pagosPendientes > 10 ? "bad" : "warn" },
        { href: "/tesorero/pagos", icon: Users, valor: totalColegiados + totalPeritos, label: "Miembros", nota: `${totalColegiados} colegiados · ${totalPeritos} peritos`, tono: "blue" },
        { href: "/tesorero/cobranza", icon: CalendarClock, valor: porVencer, label: "Por renovar", nota: "Vigencia próxima a vencer", tono: porVencer > 0 ? "warn" : "teal" },
      ]} />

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
    </>
  )
}
