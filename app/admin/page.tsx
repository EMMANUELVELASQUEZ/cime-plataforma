import { plural } from "@/lib/texto"
import { auth }   from "@/lib/auth"
import { prisma }  from "@/lib/prisma"
import Link        from "next/link"
import AvisosCarousel from "@/components/AvisosCarousel"
import {
  Users, AlertTriangle, GraduationCap, CreditCard, MessageCircle, Bell,
  UserCog, BookOpen, Calendar, Megaphone, FileText, ChevronRight,
  TrendingUp, Shield, UserPlus, ArrowRight, Clock,
} from "lucide-react"
import { HeroInicio, FichasInicio, saludoActual, fechaHoy, type Ficha } from "@/components/inicio/Inicio3D"

export const dynamic = "force-dynamic"

function initials(name: string) {
  return name.replace(/^(Ing\.|Lic\.|Dr\.|Mtro\.|Mtra\.)\s*/i, "")
    .split(/\s+/).slice(0, 2).map(w => w[0] ?? "").join("").toUpperCase()
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n)
}

const ESTC_CFG: Record<string, { label: string; color: string; bg: string }> = {
 VIGENTE:     { label: "Vigente",     color: "#10b981", bg: "rgba(16,185,129,.12)" },
 POR_RENOVAR: { label: "Por renovar", color: "#f59e0b", bg: "rgba(245,158,11,.12)" },
 SUSPENDIDO:  { label: "Suspendido",  color: "#ef4444", bg: "rgba(239,68,68,.12)" },
}

const EV_CFG: Record<string, { color: string; bg: string }> = {
 Asamblea:    { color: "#4F46E5", bg: "#EEF2FF" },
 Taller:      { color: "#0284C7", bg: "#E0F2FE" },
 Conferencia: { color: "#7C3AED", bg: "#F3E8FF" },
 Evaluación:  { color: "#059669", bg: "#D1FAE5" },
 Cuota:       { color: "#D97706", bg: "#FEF3C7" },
}
const evCfg = (t: string) => EV_CFG[t] ?? { color: "#1D4ED8", bg: "#DBEAFE" }

export default async function AdminDashboard() {
  const session = await auth()
  const userId  = (session?.user as any)?.id

  const [
    adminUser,
    conteoPadron,
    pagosPendientesData,
    mensajesSinLeer,
    totalCursos, cursosActivos,
    totalAvisos,
    eventos,
    ultimosMiembros,
    solicitudesPendientes,
    avisosCarousel,
  ] = await Promise.all([
    prisma.usuario.findUnique({ where: { id: userId }, select: { nombre: true, correo: true } }),

    // Un solo query para todo el padrón (antes eran 7 conteos separados)
    prisma.usuario.groupBy({
      by: ["rol", "estado"],
      where: { rol: { in: ["COLEGIADO", "PERITO"] } },
      _count: { _all: true },
    }),

    prisma.pago.aggregate({
      where: { estado: { in: ["PENDIENTE", "pendiente", "VENCIDO", "vencido"] } },
      _count: true,
      _sum: { monto: true },
    }),

    prisma.mensaje.count({ where: { deAdmin: false, leido: false } }),

    prisma.curso.count(),
    prisma.curso.count({ where: { estado: { in: ["ABIERTO", "EN_CURSO"] } } }),

    prisma.aviso.count(),

    prisma.evento.findMany({
      where: { fecha: { gte: new Date() } },
      orderBy: { fecha: "asc" },
      take: 4,
    }),

    prisma.usuario.findMany({
      where: { rol: { in: ["COLEGIADO", "PERITO"] } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, nombre: true, rol: true, especialidad: true, estado: true, numeroColegiado: true, numeroPerito: true, alta: true, createdAt: true },
    }),

    prisma.solicitudPlan.count({ where: { estado: "PENDIENTE" } }),

    prisma.aviso.findMany({
      orderBy: [{ fijado: "desc" }, { createdAt: "desc" }],
      take: 8,
    }),
  ])

  const cuenta = (rol: string, estado?: string) =>
    conteoPadron
      .filter((g: { rol: string; estado: string }) => g.rol === rol && (!estado || g.estado === estado))
      .reduce((n: number, g: { _count: { _all: number } }) => n + g._count._all, 0)
  const totalColegiados = cuenta("COLEGIADO")
  const vigentesC       = cuenta("COLEGIADO", "VIGENTE")
  const porRenovarC     = cuenta("COLEGIADO", "POR_RENOVAR")
  const suspendidosC    = cuenta("COLEGIADO", "SUSPENDIDO")
  const totalPeritos    = cuenta("PERITO")
  const vigentesP       = cuenta("PERITO", "VIGENTE")
  const porRenovarP     = cuenta("PERITO", "POR_RENOVAR")

  const nombre   = adminUser?.nombre ?? session?.user?.name ?? "Administración"
  const saludo   = saludoActual()

  const pagosPendCount = pagosPendientesData._count
  const pagosPendMonto = pagosPendientesData._sum.monto ?? 0

  const pct = (a: number, b: number) => b > 0 ? Math.round(a / b * 100) : 0

  const fichas: Ficha[] = [
    { href: "/admin/colegiados", icon: Users, valor: totalColegiados, label: "Colegiados", nota: `${plural(vigentesC, "vigente")} · ${pct(vigentesC, totalColegiados)}%`, tono: "blue" },
    { href: "/admin/peritos", icon: Shield, valor: totalPeritos, label: "Peritos registrados", nota: plural(vigentesP, "vigente"), tono: "teal" },
    { href: "/admin/pagos", icon: CreditCard, valor: pagosPendCount, label: pagosPendCount === 1 ? "Pago pendiente" : "Pagos pendientes", nota: pagosPendCount > 0 ? `${fmtMoney(pagosPendMonto)} por cobrar` : "Sin adeudos", tono: pagosPendCount > 0 ? "warn" : "ok" },
    { href: "/admin/mensajes", icon: MessageCircle, valor: mensajesSinLeer, label: mensajesSinLeer === 1 ? "Mensaje sin responder" : "Mensajes sin responder", nota: mensajesSinLeer > 0 ? "Requieren atención" : "Al día", tono: mensajesSinLeer > 0 ? "bad" : "blue" },
    { href: "/admin/cursos", icon: GraduationCap, valor: cursosActivos, label: "Cursos activos", nota: `${totalCursos} en catálogo`, tono: "violet" },
    { href: "/admin/avisos", icon: Bell, valor: totalAvisos, label: "Avisos publicados", nota: "Comunicados del Colegio", tono: "gold" },
  ]

  return (
    <>
      <HeroInicio
        eyebrow={`Panel del Colegio · ${fechaHoy()}`}
        saludo={saludo}
        nombre={nombre.split(" ").slice(0, 3).join(" ")}
        chips={[
          { texto: "Administración", tipo: "gold" },
          { texto: "CIME Veracruz" },
          ...(solicitudesPendientes > 0 ? [{ texto: `${solicitudesPendientes} ${solicitudesPendientes === 1 ? "solicitud pendiente" : "solicitudes pendientes"}`, tipo: "warn" as const }] : []),
          ...(mensajesSinLeer > 0 ? [{ texto: `${mensajesSinLeer} ${mensajesSinLeer === 1 ? "mensaje nuevo" : "mensajes nuevos"}`, tipo: "warn" as const }] : []),
        ]}
        panel={{
          etiqueta: "Padrón activo",
          valor: totalColegiados + totalPeritos,
          unidad: "miembros",
          anillo: pct(vigentesC + vigentesP, totalColegiados + totalPeritos),
          nota: <><b>{vigentesC + vigentesP}</b> {vigentesC + vigentesP === 1 ? "vigente" : "vigentes"} · {plural(totalColegiados, "colegiado")} · {plural(totalPeritos, "perito")}</>,
        }}
      />

      {avisosCarousel.length > 0 ? (
        <div className="hx-split">
          <FichasInicio etiqueta="Resumen del Colegio" items={fichas} vertical titulo="Resumen del Colegio" />
          <AvisosCarousel
            avisos={avisosCarousel.map(a => ({ ...a, createdAt: a.createdAt.toISOString() }))}
            titulo="Comunicados del Colegio"
            href="/admin/avisos"
          />
        </div>
      ) : (
        <FichasInicio etiqueta="Resumen del Colegio" items={fichas} />
      )}

      {/* MAIN GRID  */}
      <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: 24, alignItems: "start" }}>

        {/* COLUMNA IZQUIERDA 8/12  */}
        <div className="lg:col-span-8" style={{ display: "flex", flexDirection: "column", gap: 24 }}>

          {/* Últimos miembros registrados */}
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "16px 20px", borderBottom: "1px solid var(--line)",
            }}>
              <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                <UserPlus size={16} strokeWidth={2} style={{ color: "#1D4ED8" }} />
 Últimas altas al padrón
              </h2>
              <div style={{ display: "flex", gap: 8 }}>
                <Link href="/admin/colegiados" style={{ fontSize: ".75rem", fontWeight: 600, color: "var(--brand)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
 Colegiados <ChevronRight size={12} strokeWidth={2.5} />
                </Link>
                <Link href="/admin/peritos" style={{ fontSize: ".75rem", fontWeight: 600, color: "#059669", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
 Peritos <ChevronRight size={12} strokeWidth={2.5} />
                </Link>
              </div>
            </div>
            <div>
              {ultimosMiembros.map((m, idx) => {
                const esColegiado = m.rol === "COLEGIADO"
                const est = ESTC_CFG[m.estado] ?? ESTC_CFG.VIGENTE
                const hue = (m.nombre.charCodeAt(0) * 47) % 360
                const profileHref = esColegiado ? `/admin/colegiados/${m.id}` : `/admin/peritos/${m.id}`
                const num = esColegiado
                  ? (m.numeroColegiado ? `CIME-VER-${m.numeroColegiado}` : "—")
                  : (m.numeroPerito   ? `CIME-PER-${m.numeroPerito}` : "—")
                return (
                  <div key={m.id} style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "12px 20px",
                    borderBottom: idx < ultimosMiembros.length - 1 ? "1px solid var(--line)" : undefined,
                  }}>
                    {/* Avatar */}
                    <div style={{
                      width: 42, height: 42, borderRadius: "50%", flexShrink: 0,
                      background: `hsl(${hue} 38% 34%)`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "#fff", fontWeight: 700, fontSize: ".9rem",
                      border: "2px solid var(--line)",
                    }}>
                      {initials(m.nombre)}
                    </div>
                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: ".87rem", color: "var(--fg)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.nombre}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{
                          fontFamily: "var(--f-data)", fontSize: ".58rem", fontWeight: 700,
                          letterSpacing: ".08em", textTransform: "uppercase",
                          padding: "1px 6px", borderRadius: 3,
                          background: esColegiado ? "rgba(29,78,216,.1)" : "rgba(5,150,105,.1)",
                          color: esColegiado ? "#1D4ED8" : "#059669",
                        }}>
                          {esColegiado ? "Colegiado" : "Perito"}
                        </span>
                        <span style={{ fontFamily: "var(--f-mono)", fontSize: ".7rem", color: "var(--muted-2)" }}>{num}</span>
                        {m.especialidad && (
                          <span style={{ fontFamily: "var(--f-data)", fontSize: ".67rem", color: "var(--muted)" }}>{m.especialidad}</span>
                        )}
                      </div>
                    </div>
                    {/* Estado */}
                    <span style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      fontFamily: "var(--f-data)", fontSize: ".62rem", fontWeight: 700,
                      letterSpacing: ".05em", textTransform: "uppercase",
                      padding: "3px 10px", borderRadius: 99,
                      background: est.bg, color: est.color, flexShrink: 0,
                    }}>
                      <span style={{ width: 5, height: 5, borderRadius: "50%", background: est.color, flexShrink: 0 }} />
                      {est.label}
                    </span>
                    {/* Link */}
                    <Link href={profileHref} aria-label={`Ver expediente de ${m.nombre}`} title="Ver expediente" style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                      background: "var(--surface-raised)", border: "1px solid var(--line)",
                      color: "var(--muted)", textDecoration: "none",
                    }}>
                      <ChevronRight size={14} strokeWidth={2.5} />
                    </Link>
                  </div>
                )
              })}
              {ultimosMiembros.length === 0 && (
                <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--muted)", fontSize: ".85rem" }}>
 Sin miembros registrados aún
                </div>
              )}
            </div>
          </div>

          {/* Estado del padrón — barras dobles */}
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
              <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                <TrendingUp size={16} strokeWidth={2} style={{ color: "#059669" }} />
 Salud del padrón
              </h2>
            </div>
            <div style={{ padding: "20px 24px", display: "grid", gap: 20 }}>

              {/* Colegiados */}
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span style={{ fontFamily: "var(--f-data)", fontSize: ".7rem", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#1D4ED8" }}>
 Colegiados · {totalColegiados}
                  </span>
                  <span style={{ fontFamily: "var(--f-data)", fontSize: ".7rem", color: "var(--muted)" }}>{pct(vigentesC, totalColegiados)}% vigentes</span>
                </div>
                {[
                  { label: "Vigente",     count: vigentesC,    total: totalColegiados, color: "#10b981" },
                  { label: "Por renovar", count: porRenovarC,  total: totalColegiados, color: "#f59e0b" },
                  { label: "Suspendido",  count: suspendidosC, total: totalColegiados, color: "#ef4444" },
                ].map(row => (
                  <div key={row.label} style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: ".78rem", marginBottom: 4 }}>
                      <span style={{ color: "var(--fg-2)" }}>{row.label}</span>
                      <strong style={{ fontFamily: "var(--f-mono)", color: row.color }}>{row.count}</strong>
                    </div>
                    <div style={{ height: 7, borderRadius: 99, background: "var(--surface-raised)", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct(row.count, row.total)}%`, background: row.color, borderRadius: 99 }} />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ height: 1, background: "var(--line)" }} />

              {/* Peritos */}
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span style={{ fontFamily: "var(--f-data)", fontSize: ".7rem", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#059669" }}>
 Peritos · {totalPeritos}
                  </span>
                  <span style={{ fontFamily: "var(--f-data)", fontSize: ".7rem", color: "var(--muted)" }}>{pct(vigentesP, totalPeritos)}% vigentes</span>
                </div>
                {[
                  { label: "Vigente",     count: vigentesP,                           total: totalPeritos, color: "#10b981" },
                  { label: "Por renovar", count: porRenovarP,                          total: totalPeritos, color: "#f59e0b" },
                  { label: "Suspendido",  count: totalPeritos - vigentesP - porRenovarP, total: totalPeritos, color: "#ef4444" },
                ].map(row => (
                  <div key={row.label} style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: ".78rem", marginBottom: 4 }}>
                      <span style={{ color: "var(--fg-2)" }}>{row.label}</span>
                      <strong style={{ fontFamily: "var(--f-mono)", color: row.color }}>{row.count}</strong>
                    </div>
                    <div style={{ height: 7, borderRadius: 99, background: "var(--surface-raised)", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct(row.count, row.total)}%`, background: row.color, borderRadius: 99 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SIDEBAR DERECHO 4/12  */}
        <div className="lg:col-span-4" style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Acciones rápidas */}
          <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
            <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: ".9rem", fontWeight: 700 }}>Acciones rápidas</h3>
            </div>
            <div style={{ padding: "12px 14px", display: "grid", gap: 7 }}>
              {[
                { href: "/admin/colegiados/nuevo", icon: <UserPlus   size={15} strokeWidth={2}    />, label: "Alta de colegiado",  color: "#1D4ED8", bg: "#DBEAFE" },
                { href: "/admin/peritos/nuevo",    icon: <UserPlus   size={15} strokeWidth={2}    />, label: "Alta de perito",     color: "#059669", bg: "#D1FAE5" },
                { href: "/admin/colegiados",       icon: <UserCog    size={15} strokeWidth={1.75} />, label: "Gestionar padrón",   color: "#7C3AED", bg: "#EDE9FE" },
                { href: "/admin/peritos",          icon: <Shield     size={15} strokeWidth={1.75} />, label: "Gestionar peritos",  color: "#0284C7", bg: "#E0F2FE" },
                { href: "/admin/cursos",           icon: <BookOpen   size={15} strokeWidth={1.75} />, label: "Gestionar cursos",   color: "#6D28D9", bg: "#F5F3FF" },
                { href: "/admin/avisos",           icon: <Megaphone  size={15} strokeWidth={1.75} />, label: "Publicar aviso",     color: "#D97706", bg: "#FEF3C7" },
                { href: "/admin/mensajes",         icon: <MessageCircle size={15} strokeWidth={1.75} />, label: mensajesSinLeer > 0 ? `Mensajes (${mensajesSinLeer})` : "Mensajes", color: mensajesSinLeer > 0 ? "#BE123C" : "#1D4ED8", bg: mensajesSinLeer > 0 ? "#FFE4E6" : "#DBEAFE" },
                { href: "/admin/comunicados",      icon: <FileText   size={15} strokeWidth={1.75} />, label: "Enviar comunicado",  color: "#0F766E", bg: "#CCFBF1" },
                { href: "/admin/expedientes",      icon: <FileText   size={15} strokeWidth={1.75} />, label: "Expedientes",        color: "#854D0E", bg: "#FEF3C7" },
                { href: "/admin/eventos",          icon: <Calendar   size={15} strokeWidth={1.75} />, label: "Gestionar eventos",  color: "#1D4ED8", bg: "#DBEAFE" },
              ].map(a => (
                <Link key={a.href} href={a.href} style={{
                  display: "flex", alignItems: "center", gap: 11,
                  padding: "10px 12px", borderRadius: 8, textDecoration: "none",
                  background: "var(--surface-raised)", border: "1px solid var(--line)",
                  transition: "background .15s",
                }}>
                  <div style={{ width: 30, height: 30, borderRadius: 7, flexShrink: 0, display: "grid", placeItems: "center", background: a.bg, color: a.color }}>
                    {a.icon}
                  </div>
                  <span style={{ fontSize: ".83rem", fontWeight: 600, color: "var(--fg)", flex: 1 }}>{a.label}</span>
                  <ChevronRight size={13} strokeWidth={2.5} style={{ color: "var(--muted-2)", flexShrink: 0 }} />
                </Link>
              ))}
            </div>
          </div>

          {/* Próximos eventos */}
          {eventos.length > 0 && (
            <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", borderBottom: "1px solid var(--line)" }}>
                <h3 style={{ margin: 0, fontSize: ".9rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}>
                  <Calendar size={14} strokeWidth={2} style={{ color: "var(--brand)" }} />
 Próximos eventos
                </h3>
                <Link href="/admin/eventos" style={{ fontSize: ".72rem", fontWeight: 600, color: "var(--brand)", textDecoration: "none" }}>
 Gestionar
                </Link>
              </div>
              <div>
                {eventos.map((ev, idx) => {
                  const fecha = new Date(ev.fecha)
                  const d   = fecha.getDate()
                  const mes = fecha.toLocaleDateString("es-MX", { month: "short" }).replace(".", "").toUpperCase()
                  const cfg = evCfg(ev.tipo)
                  return (
                    <div key={ev.id} style={{
                      display: "flex", alignItems: "center", gap: 12, padding: "11px 18px",
                      borderBottom: idx < eventos.length - 1 ? "1px solid var(--line)" : undefined,
                    }}>
                      <div style={{
                        width: 42, height: 44, borderRadius: 8, flexShrink: 0,
                        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                        background: cfg.bg,
                      }}>
                        <span style={{ fontWeight: 800, fontSize: ".95rem", lineHeight: 1, color: cfg.color }}>{d}</span>
                        <span style={{ fontWeight: 700, fontSize: ".5rem", letterSpacing: ".1em", color: cfg.color }}>{mes}</span>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: ".84rem", color: "var(--fg)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {ev.titulo}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <span style={{ fontFamily: "var(--f-data)", fontSize: ".58rem", fontWeight: 700, padding: "1px 6px", borderRadius: 3, background: cfg.bg, color: cfg.color, letterSpacing: ".07em", textTransform: "uppercase" }}>
                            {ev.tipo}
                          </span>
                          {ev.hora && (
                            <span style={{ display: "flex", alignItems: "center", gap: 3, fontFamily: "var(--f-data)", fontSize: ".65rem", color: "var(--muted)" }}>
                              <Clock size={9} strokeWidth={2} /> {ev.hora}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
                <Link href="/admin/eventos" style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                  padding: "10px 16px", fontSize: ".75rem", fontWeight: 600,
                  color: "var(--brand)", textDecoration: "none", borderTop: "1px solid var(--line)",
                  background: "var(--surface-raised)",
                }}>
 Ver todos los eventos <ChevronRight size={12} strokeWidth={2.5} />
                </Link>
              </div>
            </div>
          )}

          {/* Alerta solicitudes pendientes */}
          {solicitudesPendientes > 0 && (
            <Link href="/admin/planes" style={{
              display: "flex", alignItems: "center", gap: 14, padding: "16px 18px",
              textDecoration: "none", borderRadius: 12,
              background: "linear-gradient(135deg, #FFFBEB, #FEF3C7)",
              border: "1px solid #FDE68A",
              boxShadow: "var(--shadow-sm)",
            }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, flexShrink: 0, display: "grid", placeItems: "center", background: "#FDE68A", color: "#B45309" }}>
                <AlertTriangle size={20} strokeWidth={2} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: ".87rem", color: "#78350F", marginBottom: 2 }}>
                  {solicitudesPendientes} solicitud{solicitudesPendientes !== 1 ? "es" : ""} pendiente{solicitudesPendientes !== 1 ? "s" : ""}
                </div>
                <div style={{ fontFamily: "var(--f-data)", fontSize: ".7rem", color: "#B45309" }}>
 Planes de pago por revisar
                </div>
              </div>
              <ArrowRight size={16} strokeWidth={2.5} style={{ color: "#B45309", flexShrink: 0 }} />
            </Link>
          )}
        </div>
      </div>
    </>
  )
}
