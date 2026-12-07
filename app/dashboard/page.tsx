import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import {
  GraduationCap, Award, CreditCard, CalendarDays, ArrowRight, ChevronRight,
  CheckCircle2, AlertCircle, BookOpen, Mail, MonitorPlay, Layers,
} from "lucide-react"
import AvisosCarousel from "@/components/AvisosCarousel"
import Tilt3D from "@/components/Tilt3D"
import { HeroInicio, FichasInicio, saludoActual, fechaHoy, type Ficha } from "@/components/inicio/Inicio3D"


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

  const saludo = saludoActual()
  const anio = new Intl.DateTimeFormat("es-MX", { year: "numeric", timeZone: TZ }).format(new Date())
  const hoy = fechaHoy()
  const nombre = usuario.nombre.split(" ").slice(0, 3).join(" ")

  const resumen: Ficha[] = [
    { href: "/dashboard/cursos", icon: GraduationCap, valor: enCurso.length, label: enCurso.length === 1 ? "Curso en progreso" : "Cursos en progreso", tono: "blue" },
    { href: "/dashboard/constancias", icon: Award, valor: completados.length, label: completados.length === 1 ? "Constancia obtenida" : "Constancias obtenidas", tono: "gold" },
    { href: "/dashboard/calendario", icon: CalendarDays, valor: eventos.length, label: eventos.length === 1 ? "Evento próximo" : "Eventos próximos", tono: "teal" },
    { href: "/dashboard/pagos", icon: CreditCard, valor: pagosPend.length, label: pagosPend.length === 1 ? "Pago pendiente" : "Pagos pendientes", tono: pagosPend.length > 0 ? "warn" : "ok" },
  ]

  return (
    <div className="hm">
      {/* ── Encabezado 3D: identidad, meta anual y logo CIME en pedestal ── */}
      <HeroInicio
        eyebrow={`Portal del Colegiado · ${hoy}`}
        saludo={saludo}
        nombre={nombre}
        chips={[
          ...(usuario.numeroColegiado ? [{ texto: `CIME-VER-${usuario.numeroColegiado}`, tipo: "gold" as const }] : []),
          { texto: est.label, tipo: est.tone },
          ...(usuario.especialidad ? [{ texto: usuario.especialidad }] : []),
          ...(usuario.ciudad ? [{ texto: usuario.ciudad }] : []),
        ]}
        panel={{
          etiqueta: `Actualización profesional ${anio}`,
          valor: usuario.horas,
          unidad: `de ${usuario.horasMeta} horas`,
          anillo: pct,
          nota: <>{faltanH > 0 ? <>Te faltan <b>{faltanH} h</b> para tu meta</> : <>Meta anual cumplida</>}{usuario.vigencia && <> · Vigencia {usuario.vigencia}</>}</>,
        }}
      />

      {pagosPend.length > 0 && (
        <Link href="/dashboard/pagos" className="hm-alert">
          <AlertCircle size={18} />
          <span><b>{pagosPend.length === 1 ? "Tienes un pago pendiente." : `Tienes ${pagosPend.length} pagos pendientes.`}</b> Consulta el detalle y mantén tu registro al corriente.</span>
          <span className="hm-alert__go">Ir a pagos <ArrowRight size={14} /></span>
        </Link>
      )}

      {/* ── Resumen: fichas 3D, cada una lleva a su sección ────────────── */}
      {avisosCarousel.length > 0 ? (
        <div className="hx-split">
          <FichasInicio items={resumen} etiqueta="Resumen de tu cuenta" vertical titulo="Tu resumen" />
          <AvisosCarousel
            avisos={avisosCarousel.map(a => ({
              id: a.id, tipo: a.tipo, categoria: a.categoria,
              titulo: a.titulo, contenido: a.contenido,
              fijado: a.fijado, imagen: a.imagen,
              createdAt: a.createdAt.toISOString(),
            }))}
            titulo="Avisos del Colegio"
            href="/dashboard/avisos"
          />
        </div>
      ) : (
        <FichasInicio items={resumen} etiqueta="Resumen de tu cuenta" />
      )}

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
