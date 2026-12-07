import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import {
  GraduationCap, Award, CreditCard, CalendarDays, ArrowRight, ChevronRight,
  CheckCircle2, AlertCircle, BookOpen, Mail, MonitorPlay, Layers,
} from "lucide-react"
import AvisosCarousel from "@/components/AvisosCarousel"
import CimeLogo3D from "@/components/CimeLogo3D"
import Tilt3D from "@/components/Tilt3D"
import HeroParallax from "@/components/HeroParallax"
import CountUp from "@/components/CountUp"

/** Chispas doradas del encabezado: posición, retraso, duración y tamaño fijos (sin aleatoriedad en el render). */
const CHISPAS = [
  [6, 0, 7, 3], [14, 2.6, 9, 2], [23, 5.1, 8, 3], [31, 1.2, 10, 2], [42, 3.9, 7.5, 2], [51, 6.3, 9.5, 3],
  [58, .6, 8.5, 2], [66, 4.4, 7, 3], [73, 2.1, 10.5, 2], [79, 5.8, 8, 2], [86, 1.7, 9, 3], [93, 3.3, 7.8, 2],
] as const

export const dynamic = "force-dynamic"

const TZ = "America/Mexico_City"

/** Portada de la tarjeta de curso: degradado profundo por área. */
function portadaArea(area: string): React.CSSProperties {
  const a = area.toLowerCase()
  const [c1, c2] = a.startsWith("ele") ? ["#0B1D57", "#2259C9"]
    : a.startsWith("mec") ? ["#22134F", "#5B3FB0"]
    : a.startsWith("sol") || a.startsWith("ren") ? ["#06352E", "#138567"]
    : ["#101F45", "#2C5A9A"]
  return { ["--c1" as any]: c1, ["--c2" as any]: c2 }
}
const AREA_LABEL: Record<string, string> = { ELE: "Eléctrica", MEC: "Mecánica", SOL: "Solar y renovables" }
const etiquetaArea = (a: string) => {
  const s = AREA_LABEL[a] ?? a
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

const ESTADO: Record<string, { label: string; tone: "ok" | "warn" | "bad" }> = {
  VIGENTE: { label: "Vigente", tone: "ok" },
  POR_RENOVAR: { label: "Por renovar", tone: "warn" },
  SUSPENDIDO: { label: "Suspendido", tone: "bad" },
}

const AVISO_TONO: Record<string, string> = {
  Urgente: "var(--bad)", Importante: "var(--warn)", Informativo: "var(--info)", Convocatoria: "var(--ok)",
}

const sinTitulo = (n: string) => n.replace(/^(Ing\.|Lic\.|Dr\.|Dra\.|Mtro\.|Mtra\.|Arq\.)\s*/i, "")
const iniciales = (n: string) => sinTitulo(n).split(/\s+/).slice(0, 2).map(w => w[0] ?? "").join("").toUpperCase()

function Encabezado({ titulo, href, enlace = "Ver todo", n }: { titulo: string; href?: string; enlace?: string; n?: number }) {
  return (
    <div className="hm-sec__h">
      <h2>{titulo}{n !== undefined && <span className="hm-count">{n}</span>}</h2>
      {href && <Link href={href} className="hm-more">{enlace} <ChevronRight size={15} /></Link>}
    </div>
  )
}

export default async function DashboardPage() {
  const session = await auth()
  const userId = (session?.user as any)?.id

  const [usuario, inscripciones, eventos, avisos, pagos, directorio, avisosCarousel] = await Promise.all([
    prisma.usuario.findUnique({
      where: { id: userId },
      select: {
        nombre: true, numeroColegiado: true, especialidad: true,
        alta: true, cedula: true, vigencia: true, ciudad: true,
        horas: true, horasMeta: true, estado: true,
      },
    }),
    prisma.inscripcionCurso.findMany({
      where: { usuarioId: userId },
      include: { curso: { include: { modulos: { select: { id: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.evento.findMany({ where: { fecha: { gte: new Date() } }, orderBy: { fecha: "asc" }, take: 4 }),
    prisma.aviso.findMany({ orderBy: [{ fijado: "desc" }, { createdAt: "desc" }], take: 5 }),
    prisma.pago.findMany({ where: { usuarioId: userId }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.directorioMiembro.findMany({ orderBy: [{ area: "asc" }, { orden: "asc" }] }),
    prisma.aviso.findMany({ orderBy: [{ fijado: "desc" }, { createdAt: "desc" }], take: 8 }),
  ])

  if (!usuario) return <p className="hm-empty-session">No encontramos los datos de tu sesión. Vuelve a iniciar sesión.</p>

  const enCurso = inscripciones.filter(i => i.estado !== "COMPLETADO")
  const completados = inscripciones.filter(i => i.estado === "COMPLETADO")
  const meta = usuario.horasMeta || 1
  const pct = Math.min(100, Math.round((usuario.horas / meta) * 100))
  const faltanH = Math.max(0, usuario.horasMeta - usuario.horas)
  const pagosPend = pagos.filter(p => ["PENDIENTE", "VENCIDO"].includes(p.estado.toUpperCase()))
  const est = ESTADO[usuario.estado] ?? ESTADO.VIGENTE

  const ahora = new Date()
  const hora = Number(new Intl.DateTimeFormat("es-MX", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(ahora))
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches"
  const anio = new Intl.DateTimeFormat("es-MX", { year: "numeric", timeZone: TZ }).format(ahora)
  const hoy = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(ahora)
  const nombre = usuario.nombre.split(" ").slice(0, 3).join(" ")

  const resumen = [
    { href: "/dashboard/cursos", icon: GraduationCap, n: enCurso.length, label: enCurso.length === 1 ? "Curso en progreso" : "Cursos en progreso", tono: "blue" },
    { href: "/dashboard/constancias", icon: Award, n: completados.length, label: completados.length === 1 ? "Constancia obtenida" : "Constancias obtenidas", tono: "gold" },
    { href: "/dashboard/calendario", icon: CalendarDays, n: eventos.length, label: eventos.length === 1 ? "Evento próximo" : "Eventos próximos", tono: "teal" },
    { href: "/dashboard/pagos", icon: CreditCard, n: pagosPend.length, label: pagosPend.length === 1 ? "Pago pendiente" : "Pagos pendientes", tono: pagosPend.length > 0 ? "warn" : "ok" },
  ]

  return (
    <div className="hm">
      {/* ── Encabezado 3D: identidad, meta anual y logo CIME en pedestal ── */}
      <HeroParallax className="hx">
        <div className="hx-bg" aria-hidden>
          <span className="hx-floor" />
          <span className="hx-glow a" />
          <span className="hx-glow b" />
          {CHISPAS.map(([x, d, t, z], i) => (
            <span key={i} className="hx-spark" style={{ left: `${x}%`, animationDelay: `${d}s`, animationDuration: `${t}s`, width: z, height: z }} />
          ))}
          <span className="hx-shine" />
        </div>

        <div className="hx-copy">
          <p className="hx-eyebrow"><span className="hx-live" />Portal del Colegiado · {hoy}</p>
          <h1>{saludo},<br /><span>{nombre}</span></h1>
          <ul className="hx-chips">
            {usuario.numeroColegiado && <li className="gold hm-num">CIME-VER-{usuario.numeroColegiado}</li>}
            <li className={`st ${est.tone}`}>{est.label}</li>
            {usuario.especialidad && <li>{usuario.especialidad}</li>}
            {usuario.ciudad && <li>{usuario.ciudad}</li>}
          </ul>

          <div className="hx-goal" aria-label={`Actualización profesional ${anio}: ${usuario.horas} de ${usuario.horasMeta} horas`}>
            <div className="hx-ring" style={{ ["--p" as any]: pct }}>
              <svg viewBox="0 0 72 72" aria-hidden>
                <defs>
                  <linearGradient id="hxRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#F5D77A" /><stop offset="1" stopColor="#C8952A" />
                  </linearGradient>
                </defs>
                <circle cx="36" cy="36" r="30" className="trk" />
                <circle cx="36" cy="36" r="30" className="val" pathLength={100} strokeDasharray={`${pct} 100`} />
              </svg>
              <b><CountUp value={pct} duration={1200} /><small>%</small></b>
            </div>
            <div className="hx-goal__txt">
              <small>Actualización profesional {anio}</small>
              <p><strong><CountUp value={usuario.horas} duration={1200} /></strong> de {usuario.horasMeta} horas</p>
              <span>{faltanH > 0 ? <>Te faltan <b>{faltanH} h</b> para tu meta</> : <>Meta anual cumplida</>}{usuario.vigencia && <> · Vigencia {usuario.vigencia}</>}</span>
            </div>
          </div>
        </div>

        <div className="hx-stage">
          <span className="hx-orbit o1" aria-hidden />
          <span className="hx-orbit o2" aria-hidden />
          <span className="hx-plinth" aria-hidden />
          <CimeLogo3D size={196} spin glow float shadow priority alt="Logotipo de CIME Veracruz" className="hx-logo" />
        </div>
      </HeroParallax>

      {pagosPend.length > 0 && (
        <Link href="/dashboard/pagos" className="hm-alert">
          <AlertCircle size={18} />
          <span><b>{pagosPend.length === 1 ? "Tienes un pago pendiente." : `Tienes ${pagosPend.length} pagos pendientes.`}</b> Consulta el detalle y mantén tu registro al corriente.</span>
          <span className="hm-alert__go">Ir a pagos <ArrowRight size={14} /></span>
        </Link>
      )}

      {/* ── Resumen: fichas 3D, cada una lleva a su sección ────────────── */}
      <nav className="hx-stats" aria-label="Resumen de tu cuenta">
        {resumen.map((s, i) => (
          <Tilt3D key={s.href} className={`hx-tile ${s.tono}`}>
            <Link href={s.href} className="hx-tile__in">
              <span className="hx-tile__ico"><s.icon size={20} /></span>
              <b aria-label={String(s.n)}><CountUp value={s.n} delay={200 + i * 90} /></b>
              <small>{s.label}</small>
              <span className="hx-tile__go">Abrir <ArrowRight size={13} /></span>
            </Link>
          </Tilt3D>
        ))}
      </nav>

      <AvisosCarousel
        avisos={avisosCarousel.map(a => ({
          id: a.id, tipo: a.tipo, categoria: a.categoria,
          titulo: a.titulo, contenido: a.contenido,
          fijado: a.fijado, imagen: a.imagen,
          createdAt: a.createdAt.toISOString(),
        }))}
        titulo="Avisos del Colegio"
      />

      <div className="hm-grid">
        <div className="hm-main">
          {/* ── Mis cursos ───────────────────────────────────────────── */}
          <section className="hm-sec">
            <Encabezado titulo="Mis cursos" href="/dashboard/cursos" enlace="Ver todos" n={enCurso.length} />
            {enCurso.length > 0 ? (
              <div className="hm-courses">
                {enCurso.slice(0, 4).map(insc => {
                  const c = insc.curso
                  const p = Math.round(insc.progreso)
                  const mods = c.modulos.length
                  const fin = new Date(c.fechaFin).toLocaleDateString("es-MX", { month: "short", year: "numeric", timeZone: TZ }).replace(".", "")
                  return (
                    <Tilt3D key={insc.id} className="hx-course" max={5}>
                      <Link href={`/dashboard/cursos/${c.id}`}>
                        <div className="hx-course__cover" style={portadaArea(c.area)}>
                          <span className="hx-course__grid" aria-hidden />
                          <span className="hx-course__art" aria-hidden>{c.tipo === "AULA" ? <MonitorPlay size={64} strokeWidth={1.2} /> : <Layers size={64} strokeWidth={1.2} />}</span>
                          <span className="hx-pill">{etiquetaArea(c.area)}</span>
                          <span className="hx-pill ghost">{c.tipo === "AULA" ? "Aula virtual" : "Autogestionado"}</span>
                        </div>
                        <div className="hx-course__body">
                          <h3>{c.titulo}</h3>
                          <p className="hm-course__meta">
                            {c.instructor} · {c.horas} h{c.tipo !== "AULA" && mods > 0 ? ` · ${mods} ${mods === 1 ? "módulo" : "módulos"}` : ""}
                          </p>
                          <div className="hm-course__prog">
                            <div className={`hm-bar sm${p >= 100 ? " done" : ""}`}><i style={{ width: `${p}%` }} /></div>
                            <span>{p}%</span>
                          </div>
                          <div className="hm-course__foot">
                            <span>Termina en {fin}</span>
                            <span className="hm-go">{p > 0 ? "Continuar" : "Empezar"} <ArrowRight size={14} /></span>
                          </div>
                        </div>
                      </Link>
                    </Tilt3D>
                  )
                })}
              </div>
            ) : (
              <div className="hm-empty">
                <span className="hm-empty__ico"><GraduationCap size={22} /></span>
                <div>
                  <h3>No tienes cursos en progreso</h3>
                  <p>Inscríbete en un curso del catálogo para sumar horas de actualización profesional.</p>
                </div>
                <Link href="/dashboard/cursos" className="btn primary"><BookOpen size={15} /> Ver catálogo</Link>
              </div>
            )}
          </section>

          {/* ── Constancias ──────────────────────────────────────────── */}
          {completados.length > 0 && (
            <section className="hm-sec">
              <Encabezado titulo="Constancias obtenidas" href="/dashboard/constancias" enlace="Ver todas" n={completados.length} />
              <ul className="hm-list">
                {completados.slice(0, 4).map(insc => (
                  <li key={insc.id}>
                    <Link href="/dashboard/constancias" className="hm-row">
                      <span className="hm-row__ico ok"><CheckCircle2 size={17} /></span>
                      <span className="hm-row__txt">
                        <b>{insc.curso.titulo}</b>
                        <small>{[etiquetaArea(insc.curso.area), `${insc.curso.horas} h acreditadas`, insc.folio].filter(Boolean).join(" · ")}</small>
                      </span>
                      <ChevronRight size={16} className="hm-row__go" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Próximos eventos ─────────────────────────────────────── */}
          {eventos.length > 0 && (
            <section className="hm-sec">
              <Encabezado titulo="Próximos eventos" href="/dashboard/calendario" enlace="Ver calendario" />
              <ul className="hm-list">
                {eventos.map(ev => {
                  const f = new Date(ev.fecha)
                  const dia = f.toLocaleDateString("es-MX", { day: "numeric", timeZone: TZ })
                  const mes = f.toLocaleDateString("es-MX", { month: "short", timeZone: TZ }).replace(".", "")
                  return (
                    <li key={ev.id}>
                      <Link href="/dashboard/calendario" className="hm-row">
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
            </section>
          )}
        </div>

        <aside className="hm-side">
          {/* ── Avisos ───────────────────────────────────────────────── */}
          <section className="hm-panel">
            <Encabezado titulo="Avisos del Colegio" href="/dashboard/avisos" enlace="Ver todos" />
            {avisos.length === 0 ? (
              <p className="hm-panel__empty">No hay avisos recientes.</p>
            ) : (
              <ul className="hm-notices">
                {avisos.map(av => (
                  <li key={av.id}>
                    <Link href="/dashboard/avisos">
                      <i style={{ background: AVISO_TONO[av.tipo] ?? "var(--info)" }} />
                      <span>
                        <b>{av.titulo}</b>
                        <small>{[av.tipo, av.categoria, av.fijado ? "Fijado" : null].filter(Boolean).join(" · ")}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ── Mi perfil ────────────────────────────────────────────── */}
          <section className="hm-panel">
            <Encabezado titulo="Mi perfil" href="/dashboard/perfil" enlace="Editar" />
            <dl className="hm-dl">
              <div><dt>Número de colegiado</dt><dd className="hm-num">{usuario.numeroColegiado ? `CIME-VER-${usuario.numeroColegiado}` : "Sin asignar"}</dd></div>
              <div><dt>Especialidad</dt><dd>{usuario.especialidad ?? "—"}</dd></div>
              <div><dt>Ciudad</dt><dd>{usuario.ciudad ?? "—"}</dd></div>
              <div><dt>Cédula profesional</dt><dd className="hm-num">{usuario.cedula ?? "—"}</dd></div>
              <div><dt>Alta en el Colegio</dt><dd>{usuario.alta ? String(usuario.alta) : "—"}</dd></div>
            </dl>
          </section>
        </aside>
      </div>

      {/* ── Mesa Directiva ─────────────────────────────────────────────── */}
      {directorio.length > 0 && (
        <section className="hm-sec">
          <Encabezado titulo="Mesa Directiva" href="/dashboard/directorio" enlace={directorio.length > 6 ? `Ver directorio (${directorio.length})` : "Ver directorio"} />
          <ul className="hm-board">
            {directorio.slice(0, 6).map(m => {
              const foto = (() => { try { return m.foto ? (JSON.parse(m.foto) as { url: string }).url : null } catch { return null } })()
              return (
                <li key={m.id}>
                  {foto
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={foto} alt={`Fotografía de ${m.nombre}`} className="hm-board__img" />
                    : <span className="hm-board__img" aria-hidden>{iniciales(m.nombre)}</span>}
                  <span className="hm-board__txt">
                    <b>{m.nombre}</b>
                    <small>{m.cargo}{m.area ? ` · ${m.area}` : ""}</small>
                    {m.email && <a href={`mailto:${m.email}`}><Mail size={12} /> {m.email}</a>}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
