import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import {
  ChevronRight, GraduationCap, User, Clock, MonitorPlay, MapPin, CalendarDays, Users, Layers, BookOpen, PlayCircle,
  CheckCircle2, Circle, Lock, Video, FileText, Image as ImageIcon, Link2, AlignLeft, Megaphone, AlertTriangle, Award,
  Download, Pin, Radio, ExternalLink, Sparkles, FolderOpen, RotateCcw, Hourglass, Trophy, ClipboardList, FileCheck2,
} from "lucide-react"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { temaCurso } from "@/lib/cursoTema"
import { PLATAFORMAS, TIPOS_AVISO, fechaHora, type Plataforma, type TipoAviso } from "@/lib/avisosCurso"
import InscribirBtn from "../InscribirBtn"
import { MarcarAvisosLeidos, Copiar } from "./ClienteCurso"
import { TrabajoClase, MisCalificaciones, CertificadoOficial, type PubAlumno } from "./AulaAlumno"
import { TIPOS_PUBLICACION, enlacesDe } from "@/lib/aula"

export const dynamic = "force-dynamic"

const TZ = "America/Mexico_City"
const fecha = (d: Date) => d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: TZ })
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })
const dos = (n: number) => String(n).padStart(2, "0")

const TABS = [
  { id: "resumen", label: "Resumen", icon: Sparkles },
  { id: "contenido", label: "Contenido", icon: Layers },
  { id: "avisos", label: "Avisos", icon: Megaphone },
  { id: "recursos", label: "Recursos", icon: FolderOpen },
  { id: "constancia", label: "Constancia", icon: Award },
] as const
/** Cursos tipo «Aula virtual» (estilo Classroom). */
const TABS_AULA = [
  { id: "resumen", label: "Resumen", icon: Sparkles },
  { id: "avisos", label: "Tablón", icon: Megaphone },
  { id: "trabajo", label: "Trabajo de clase", icon: ClipboardList },
  { id: "calificaciones", label: "Calificaciones", icon: FileCheck2 },
  { id: "constancia", label: "Certificado", icon: Award },
] as const
type Tab = (typeof TABS)[number]["id"] | (typeof TABS_AULA)[number]["id"]

const RECURSO: Record<string, { icon: React.ElementType; label: string }> = {
  VIDEO_LINK: { icon: Video, label: "Video" },
  DOCUMENTO: { icon: FileText, label: "Documento" },
  IMAGEN: { icon: ImageIcon, label: "Imagen" },
  TEXTO: { icon: AlignLeft, label: "Lectura" },
  LINK_EXTERNO: { icon: Link2, label: "Enlace" },
}
const ESTADO_INSC: Record<string, { label: string; tono: string }> = {
  INSCRITO: { label: "Inscrito", tono: "info" },
  EN_CURSO: { label: "En curso", tono: "info" },
  COMPLETADO: { label: "Acreditado", tono: "ok" },
  BLOQUEADO: { label: "Acceso suspendido", tono: "bad" },
}

function Anillo({ pct, color }: { pct: number; color: string }) {
  const r = 46, c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 110 110" className="cu-ring" role="img" aria-label={`${pct}% completado`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="9" />
      <circle cx="55" cy="55" r={r} fill="none" stroke={pct === 100 ? "#3DB87A" : color} strokeWidth="9" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 55 55)" />
      <text x="55" y="53" textAnchor="middle" className="cu-ring__v">{pct}%</text>
      <text x="55" y="70" textAnchor="middle" className="cu-ring__l">{pct === 100 ? "completado" : "avance"}</text>
    </svg>
  )
}

export default async function CursoHomePage({ params, searchParams }: { params: { id: string }; searchParams: { tab?: string } }) {
  const session = await auth()
  const userId = (session?.user as any)?.id
  if (!userId) redirect("/login")

  const curso = await prisma.curso.findUnique({
    where: { id: params.id },
    include: {
      modulos: {
        orderBy: { orden: "asc" },
        include: { lecciones: { orderBy: { orden: "asc" }, include: { recursos: { orderBy: { orden: "asc" }, select: { id: true, tipo: true, titulo: true } } } } },
      },
      _count: { select: { inscritos: true } },
    },
  })
  if (!curso) notFound()

  const insc = await prisma.inscripcionCurso.findUnique({
    where: { usuarioId_cursoId: { usuarioId: userId, cursoId: curso.id } },
    include: { leccionesCompletadas: { select: { leccionId: true } } },
  })
  const acceso = !!insc && insc.estado !== "BLOQUEADO"

  const avisos = acceso
    ? await prisma.avisoCurso.findMany({
        where: { cursoId: curso.id },
        orderBy: [{ fijado: "desc" }, { createdAt: "desc" }],
        include: { lecturas: { where: { usuarioId: userId }, select: { id: true } } },
      })
    : []
  const noLeidos = avisos.filter(a => !a.lecturas.length).length

  const esAula = curso.tipo === "AULA"
  const tabsCurso: readonly { id: Tab; label: string; icon: React.ElementType }[] = esAula ? TABS_AULA : TABS
  const pedida = (tabsCurso.find(t => t.id === searchParams.tab)?.id ?? "resumen") as Tab
  const tab: Tab = !acceso && pedida !== "resumen" && pedida !== "contenido" ? "resumen" : pedida

  const certificado = acceso && insc
    ? await prisma.certificadoCurso.findUnique({ where: { inscripcionId: insc.id }, select: { nombre: true, bytes: true, tipo: true, nota: true, createdAt: true } })
    : null
  const pubs: PubAlumno[] = esAula && acceso
    ? (await prisma.publicacionAula.findMany({
        where: { cursoId: curso.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true, tipo: true, titulo: true, tema: true, puntos: true, fechaEntrega: true, createdAt: true, enlaces: true,
          _count: { select: { archivos: true } },
          entregas: { where: { usuarioId: userId }, select: { entregada: true, entregadaAt: true, calificacion: true, comentario: true } },
        },
      })).map(p => ({ ...p, nArchivos: p._count.archivos, nEnlaces: enlacesDe(p.enlaces).length, entrega: p.entregas[0] ?? null }))
    : []
  const evaluables = pubs.filter(p => TIPOS_PUBLICACION[p.tipo].evaluable)
  const entregadas = evaluables.filter(p => p.entrega?.entregada).length

  // Avance
  const hechas = new Set(insc?.leccionesCompletadas.map(l => l.leccionId) ?? [])
  const lecciones = curso.modulos.flatMap((m, mi) => m.lecciones.map((l, li) => ({ ...l, num: `${mi + 1}.${li + 1}`, modulo: m.titulo })))
  const totalRecursos = lecciones.reduce((s, l) => s + l.recursos.length, 0)
  const siguiente = lecciones.find(l => !hechas.has(l.id)) ?? null
  const pct = lecciones.length ? Math.round((lecciones.filter(l => hechas.has(l.id)).length / lecciones.length) * 100) : insc?.estado === "COMPLETADO" ? 100 : 0
  const completado = insc?.estado === "COMPLETADO" || (!esAula && lecciones.length > 0 && pct === 100)
  const avance = esAula ? (insc?.estado === "COMPLETADO" ? 100 : insc?.progreso ?? 0) : pct
  const tema = temaCurso(curso.area)
  const aula = (l?: string) => `/dashboard/cursos/${curso.id}/aula${l ? `?l=${l}` : ""}`
  const tabHref = (t: Tab) => (t === "resumen" ? "?" : `?tab=${t}`)

  // Próxima sesión en vivo (en curso o futura)
  const ahora = Date.now()
  const sesiones = avisos
    .filter(a => a.tipo === "REUNION" && a.fechaReunion && a.enlace)
    .map(a => ({ a, ini: a.fechaReunion!.getTime(), fin: a.fechaReunion!.getTime() + (a.duracionMin ?? 60) * 60000 }))
  const proxima = sesiones.filter(s => s.fin >= ahora).sort((x, y) => x.ini - y.ini)[0] ?? null
  const enVivo = proxima && proxima.ini - 15 * 60000 <= ahora

  const cupoLleno = curso.estado === "LLENO" || curso._count.inscritos >= curso.cupo
  const cta = !insc
    ? null
    : !acceso ? null
    : esAula ? { href: "?tab=trabajo", label: evaluables.length - entregadas > 0 ? `Trabajo de clase · ${evaluables.length - entregadas} pendiente${evaluables.length - entregadas > 1 ? "s" : ""}` : "Ir al trabajo de clase", icon: ClipboardList }
    : completado ? { href: aula(), label: "Repasar el curso", icon: RotateCcw }
    : hechas.size === 0 ? { href: aula(siguiente?.id), label: "Comenzar curso", icon: PlayCircle }
    : { href: aula(siguiente?.id), label: `Continuar · Lección ${siguiente?.num ?? ""}`, icon: PlayCircle }

  return (
    <div className="cu">
      <nav className="cu-crumbs" aria-label="Ruta">
        <Link href="/dashboard/cursos">Mis cursos</Link><ChevronRight size={13} /><span>{curso.titulo}</span>
      </nav>

      {/* Portada */}
      <header className="cu-hero" style={{ ["--c" as any]: tema.color, ["--g1" as any]: tema.desde, ["--g2" as any]: tema.hasta }}>
        <div className="cu-hero__main">
          <div className="cu-hero__tags">
            <span className="cu-tag">{curso.area || "General"}</span>
            <span className="cu-code">{curso.codigo}</span>
            {insc && <span className={`cu-state ${ESTADO_INSC[insc.estado]?.tono ?? "info"}`}>{ESTADO_INSC[insc.estado]?.label ?? insc.estado}</span>}
          </div>
          <h1>{curso.titulo}</h1>
          {curso.descripcion && <p className="cu-hero__desc">{curso.descripcion}</p>}
          <ul className="cu-hero__meta">
            <li><User size={14} /> {curso.instructor}</li>
            <li><Clock size={14} /> {curso.horas} horas con valor curricular</li>
            <li><MonitorPlay size={14} /> {curso.modalidad}</li>
            <li><CalendarDays size={14} /> {fecha(curso.fechaInicio)} – {fecha(curso.fechaFin)}</li>
          </ul>
          <div className="cu-hero__cta">
            {cta && <Link className="btn lg cu-btn" href={cta.href}><cta.icon size={17} /> {cta.label}</Link>}
            {!insc && (cupoLleno ? <span className="cu-state bad">Cupo lleno</span> : <InscribirBtn cursoId={curso.id} titulo={curso.titulo} />)}
            {insc?.estado === "BLOQUEADO" && <span className="cu-hero__note">Tu acceso a este curso está suspendido. Escribe a la administración desde Mensajes.</span>}
            {acceso && completado && insc?.folio && <a className="btn lg cu-btn ghost" href={`/api/constancias/${insc.id}`} download><Download size={16} /> Constancia</a>}
          </div>
        </div>
        <aside className="cu-hero__side">
          {acceso ? <>
            <Anillo pct={avance} color={tema.color} />
            {esAula ? (
              <dl>
                <div><dt>Entregados</dt><dd>{entregadas}/{evaluables.length}</dd></div>
                <div><dt>Materiales</dt><dd>{pubs.length - evaluables.length}</dd></div>
                <div><dt>Horas</dt><dd>{curso.horas}</dd></div>
              </dl>
            ) : (
            <dl>
              <div><dt>Lecciones</dt><dd>{hechas.size}/{lecciones.length}</dd></div>
              <div><dt>Módulos</dt><dd>{curso.modulos.length}</dd></div>
              <div><dt>Horas</dt><dd>{curso.horas}</dd></div>
            </dl>
            )}
          </> : <>
            <span className="cu-hero__price">{money(curso.precio)}</span>
            <span className="cu-hero__pl">Inversión</span>
            <dl>
              <div><dt>Módulos</dt><dd>{curso.modulos.length}</dd></div>
              <div><dt>Lecciones</dt><dd>{lecciones.length}</dd></div>
              <div><dt>Cupo</dt><dd>{curso._count.inscritos}/{curso.cupo}</dd></div>
            </dl>
          </>}
        </aside>
      </header>

      {/* Sesión en vivo */}
      {proxima && (() => {
        const a = proxima.a, plat = PLATAFORMAS[(a.plataforma ?? "OTRA") as Plataforma] ?? PLATAFORMAS.OTRA
        return (
          <section className={`cu-live${enVivo ? " is-live" : ""}`} style={{ ["--p" as any]: plat.color }} aria-label="Próxima sesión en vivo">
            <span className="cu-live__ico">{enVivo ? <Radio size={22} /> : <Video size={22} />}</span>
            <div className="cu-live__body">
              <span className="cu-live__eyebrow">{enVivo ? "En vivo ahora" : "Próxima sesión en vivo"} · {plat.label}</span>
              <b>{a.titulo}</b>
              <span>{fechaHora(a.fechaReunion!)}{a.duracionMin ? ` · ${a.duracionMin} min` : ""}</span>
              {(a.idReunion || a.codigoAcceso) && (
                <span className="cu-live__ids">
                  {a.idReunion && <>ID <code>{a.idReunion}</code><Copiar valor={a.idReunion} etiqueta="ID" /></>}
                  {a.codigoAcceso && <>Código <code>{a.codigoAcceso}</code><Copiar valor={a.codigoAcceso} etiqueta="código" /></>}
                </span>
              )}
            </div>
            <div className="cu-live__acts">
              <a className="btn cu-join" href={a.enlace!} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Unirme a la reunión</a>
              <Copiar valor={a.enlace!} etiqueta="Copiar enlace" />
            </div>
          </section>
        )
      })()}

      {/* Pestañas */}
      <nav className="cu-tabs" aria-label="Secciones del curso">
        {tabsCurso.filter(t => acceso || t.id === "resumen" || t.id === "contenido").map(t => (
          <Link key={t.id} href={tabHref(t.id)} scroll={false} className="cu-tab" aria-current={t.id === tab ? "page" : undefined}>
            <t.icon size={15} /> {t.label}
            {t.id === "avisos" && noLeidos > 0 && <em>{noLeidos}</em>}
          </Link>
        ))}
      </nav>

      {/* ── Resumen ── */}
      {tab === "resumen" && (
        <div className="cu-cols">
          <div className="cu-stack">
            <section className="card cu-card">
              <h2>Acerca del curso</h2>
              <p className="cu-text">{curso.descripcion || `Curso de ${curso.area || "formación general"} impartido por ${curso.instructor}, con ${curso.horas} horas de valor curricular para la actualización profesional de los colegiados del CIME Veracruz.`}</p>
            </section>

            {!esAula && curso.modulos.length > 0 && (
              <section className="card cu-card">
                <h2>Lo que vas a aprender</h2>
                <ul className="cu-learn">
                  {curso.modulos.map((m, i) => (
                    <li key={m.id}><CheckCircle2 size={16} /><span><b>Módulo {dos(i + 1)}</b> {m.titulo}</span></li>
                  ))}
                </ul>
              </section>
            )}

            {acceso && avisos.length > 0 && (
              <section className="card cu-card">
                <div className="cu-card__h"><h2>Últimos avisos</h2><Link href={tabHref("avisos")} scroll={false} className="btn sm ghost">Ver todos <ChevronRight size={13} /></Link></div>
                {avisos.slice(0, 2).map(a => <AvisoCard key={a.id} a={a} nuevo={!a.lecturas.length} compacto />)}
              </section>
            )}
          </div>

          <div className="cu-stack">
            <section className="card cu-card">
              <h2>Detalles</h2>
              <dl className="cu-facts">
                <div><dt><User size={14} /> Instructor</dt><dd>{curso.instructor}</dd></div>
                <div><dt><MonitorPlay size={14} /> Modalidad</dt><dd>{curso.modalidad}</dd></div>
                <div><dt><MapPin size={14} /> Lugar</dt><dd>{curso.lugar}</dd></div>
                <div><dt><CalendarDays size={14} /> Inicio</dt><dd>{fecha(curso.fechaInicio)}</dd></div>
                <div><dt><CalendarDays size={14} /> Término</dt><dd>{fecha(curso.fechaFin)}</dd></div>
                <div><dt><Clock size={14} /> Duración</dt><dd>{curso.horas} horas</dd></div>
                {esAula
                  ? <div><dt><Layers size={14} /> Formato</dt><dd>Aula virtual · clases en vivo, tareas y exámenes</dd></div>
                  : <div><dt><Layers size={14} /> Estructura</dt><dd>{curso.modulos.length} módulos · {lecciones.length} lecciones · {totalRecursos} recursos</dd></div>}
                <div><dt><Users size={14} /> Inscritos</dt><dd>{curso._count.inscritos} de {curso.cupo}</dd></div>
              </dl>
            </section>

            {!esAula && acceso && curso.modulos.length > 0 && (
              <section className="card cu-card">
                <h2>Tu avance por módulo</h2>
                <div className="cu-mods">
                  {curso.modulos.map((m, i) => {
                    const t = m.lecciones.length, h = m.lecciones.filter(l => hechas.has(l.id)).length
                    const p = t ? Math.round((h / t) * 100) : 0
                    return (
                      <div key={m.id} className="cu-mod">
                        <div><span>{dos(i + 1)} · {m.titulo}</span><b>{h}/{t}</b></div>
                        <div className="lms-progress-track"><div className="lms-progress-fill" style={{ width: `${p}%`, background: p === 100 ? "var(--ok)" : tema.color }} /></div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ── Contenido ── */}
      {tab === "contenido" && (
        <section className="cu-syllabus">
          {!curso.modulos.length && <div className="card cu-empty"><BookOpen size={30} /><p>El temario de este curso se publicará pronto.</p></div>}
          {curso.modulos.map((m, mi) => {
            const t = m.lecciones.length, h = m.lecciones.filter(l => hechas.has(l.id)).length
            const listo = t > 0 && h === t
            return (
              <details key={m.id} className={`card cu-module${listo ? " is-done" : ""}`} open={!listo || mi === 0}>
                <summary>
                  <span className="cu-module__n" style={{ ["--c" as any]: tema.color }}>{listo ? <CheckCircle2 size={18} /> : dos(mi + 1)}</span>
                  <span className="cu-module__t"><small>Módulo {mi + 1}</small>{m.titulo}</span>
                  <span className="cu-module__s">{acceso ? `${h}/${t} lecciones` : `${t} lecciones`}</span>
                  <ChevronRight size={16} className="cu-module__chev" />
                </summary>
                <ol className="cu-lessons">
                  {m.lecciones.map((l, li) => {
                    const done = hechas.has(l.id), next = acceso && siguiente?.id === l.id
                    const tipos = Array.from(new Set(l.recursos.map(r => r.tipo)))
                    const Estado = !acceso ? Lock : done ? CheckCircle2 : next ? PlayCircle : Circle
                    const fila = (
                      <>
                        <Estado size={18} className={`cu-lesson__st${done ? " ok" : next ? " next" : ""}`} />
                        <span className="cu-lesson__n">{mi + 1}.{li + 1}</span>
                        <span className="cu-lesson__t">{l.titulo}{l.descripcion && <small>{l.descripcion}</small>}</span>
                        <span className="cu-lesson__r">{tipos.map(tp => { const R = RECURSO[tp] ?? RECURSO.TEXTO; return <R.icon key={tp} size={14} aria-label={R.label} /> })}</span>
                        {acceso && <span className="cu-lesson__go">{done ? "Repasar" : next ? "Continuar" : "Abrir"} <ChevronRight size={13} /></span>}
                      </>
                    )
                    return (
                      <li key={l.id} className={next ? "is-next" : undefined}>
                        {acceso ? <Link href={aula(l.id)} className="cu-lesson">{fila}</Link> : <div className="cu-lesson is-locked">{fila}</div>}
                      </li>
                    )
                  })}
                  {!t && <li className="cu-lessons__empty">Lecciones por publicar.</li>}
                </ol>
              </details>
            )
          })}
          {!acceso && curso.modulos.length > 0 && <p className="cu-note"><Lock size={13} /> Inscríbete para abrir las lecciones y sus materiales.</p>}
        </section>
      )}

      {/* ── Avisos ── */}
      {tab === "avisos" && acceso && (
        <section className="cu-stack">
          <MarcarAvisosLeidos cursoId={curso.id} pendientes={noLeidos} />
          {avisos.map(a => <AvisoCard key={a.id} a={a} nuevo={!a.lecturas.length} />)}
          {!avisos.length && <div className="card cu-empty"><Megaphone size={30} /><p>No hay avisos por ahora. Aquí aparecerán las reuniones en línea y comunicados del curso.</p></div>}
        </section>
      )}

      {/* ── Recursos ── */}
      {tab === "recursos" && acceso && (
        <section className="cu-stack">
          {curso.modulos.filter(m => m.lecciones.some(l => l.recursos.length)).map(m => (
            <section key={m.id} className="card cu-card">
              <h2 className="cu-res__h"><span>Módulo {dos(curso.modulos.indexOf(m) + 1)}</span>{m.titulo}</h2>
              <ul className="cu-res">
                {m.lecciones.flatMap(l => l.recursos.map(r => {
                  const R = RECURSO[r.tipo] ?? RECURSO.TEXTO
                  return (
                    <li key={r.id}>
                      <Link href={aula(l.id)}>
                        <span className={`cu-res__ico t-${r.tipo}`}><R.icon size={16} /></span>
                        <span className="cu-res__t"><b>{r.titulo}</b><small>{R.label} · Lección {lecciones.find(x => x.id === l.id)?.num} · {l.titulo}</small></span>
                        <ChevronRight size={15} />
                      </Link>
                    </li>
                  )
                }))}
              </ul>
            </section>
          ))}
          {!totalRecursos && <div className="card cu-empty"><FolderOpen size={30} /><p>Este curso aún no tiene materiales publicados.</p></div>}
        </section>
      )}

      {/* ── Aula virtual ── */}
      {tab === "trabajo" && acceso && <TrabajoClase cursoId={curso.id} pubs={pubs} />}
      {tab === "calificaciones" && acceso && <MisCalificaciones cursoId={curso.id} pubs={pubs} />}

      {/* ── Certificado subido por la coordinación (ambos formatos) ── */}
      {tab === "constancia" && acceso && insc && certificado && <CertificadoOficial inscripcionId={insc.id} cert={certificado} />}

      {/* ── Aula: aún sin certificado ── */}
      {tab === "constancia" && acceso && insc && esAula && !certificado && (
        <section className={`card cu-cert${completado ? " is-ok" : ""}`}>
          <span className="cu-cert__ico">{completado ? <Trophy size={30} /> : <Hourglass size={30} />}</span>
          <div className="cu-cert__body">
            {completado ? <>
              <h2>¡Curso concluido!</h2>
              <p>La coordinación dio por concluido tu curso <b>{curso.titulo}</b> ({curso.horas} horas de valor curricular). Tu certificado se publicará aquí en cuanto esté listo.</p>
            </> : <>
              <h2>Tu certificado te espera</h2>
              <p>Entrega tus tareas y exámenes. Cuando la coordinación concluya el curso, tu certificado aparecerá aquí para descargarlo.</p>
              <div className="cu-cert__bar"><div className="lms-progress-track"><div className="lms-progress-fill" style={{ width: `${avance}%`, background: tema.color }} /></div><b>{entregadas}/{evaluables.length} entregados</b></div>
              {cta && <Link className="btn lg navy" href={cta.href}><cta.icon size={16} /> {cta.label}</Link>}
            </>}
          </div>
        </section>
      )}

      {/* ── Constancia ── */}
      {tab === "constancia" && acceso && insc && !esAula && (
        <section className={`card cu-cert${completado ? " is-ok" : ""}`}>
          <span className="cu-cert__ico">{completado ? <Trophy size={30} /> : <Hourglass size={30} />}</span>
          <div className="cu-cert__body">
            {completado ? <>
              <h2>¡Curso acreditado!</h2>
              <p>Concluiste las {lecciones.length} lecciones de <b>{curso.titulo}</b>, con {curso.horas} horas de valor curricular.</p>
              <dl className="cu-facts inline">
                {insc.folio && <div><dt>Folio</dt><dd className="mono">{insc.folio}</dd></div>}
                {insc.calificacion !== null && <div><dt>Calificación</dt><dd>{insc.calificacion.toFixed(1)}</dd></div>}
                <div><dt>Horas</dt><dd>{curso.horas}</dd></div>
              </dl>
              {insc.folio
                ? <a className="btn lg navy" href={`/api/constancias/${insc.id}`} download><Download size={16} /> Descargar constancia (PDF)</a>
                : <span className="chip warn nodot">Tu constancia está en emisión. Te avisaremos cuando tenga folio.</span>}
            </> : <>
              <h2>Tu constancia te espera</h2>
              <p>Completa las {lecciones.length - hechas.size} lección{lecciones.length - hechas.size !== 1 ? "es" : ""} restante{lecciones.length - hechas.size !== 1 ? "s" : ""} para acreditar el curso y obtener tu constancia con {curso.horas} horas de valor curricular.</p>
              <div className="cu-cert__bar"><div className="lms-progress-track"><div className="lms-progress-fill" style={{ width: `${pct}%`, background: tema.color }} /></div><b>{pct}%</b></div>
              {cta && <Link className="btn lg navy" href={cta.href}><cta.icon size={16} /> {cta.label}</Link>}
            </>}
          </div>
        </section>
      )}
    </div>
  )
}

function AvisoCard({ a, nuevo, compacto }: {
  a: { id: string; tipo: string; titulo: string; mensaje: string; plataforma: string | null; enlace: string | null; fechaReunion: Date | null; duracionMin: number | null; idReunion: string | null; codigoAcceso: string | null; fijado: boolean; autor: string | null; createdAt: Date }
  nuevo: boolean; compacto?: boolean
}) {
  const tipo = (a.tipo in TIPOS_AVISO ? a.tipo : "AVISO") as TipoAviso
  const plat = a.plataforma ? PLATAFORMAS[a.plataforma as Plataforma] ?? PLATAFORMAS.OTRA : null
  const fin = a.fechaReunion ? a.fechaReunion.getTime() + (a.duracionMin ?? 60) * 60000 : null
  const pasada = tipo === "REUNION" && fin !== null && fin < Date.now()
  const Icon = tipo === "REUNION" ? Video : tipo === "IMPORTANTE" ? AlertTriangle : Megaphone
  return (
    <article className={`cu-aviso ${TIPOS_AVISO[tipo].tono}${compacto ? " compact" : " card"}${pasada ? " is-past" : ""}`}>
      <span className="cu-aviso__ico"><Icon size={18} /></span>
      <div className="cu-aviso__body">
        <div className="cu-aviso__top">
          <span className="cu-aviso__k">{TIPOS_AVISO[tipo].label}</span>
          {a.fijado && <span className="cu-aviso__pin"><Pin size={11} /> Fijado</span>}
          {nuevo && <span className="cu-aviso__new">Nuevo</span>}
          {pasada && <span className="cu-aviso__k mute">Finalizada</span>}
          <time>{a.createdAt.toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: TZ })}</time>
        </div>
        <h3>{a.titulo}</h3>
        {!compacto && <p>{a.mensaje}</p>}
        {(a.fechaReunion || a.enlace) && (
          <div className="cu-aviso__meet" style={plat ? { ["--p" as any]: plat.color } : undefined}>
            {a.fechaReunion && <span><CalendarDays size={13} /> {fechaHora(a.fechaReunion)}{a.duracionMin ? ` · ${a.duracionMin} min` : ""}</span>}
            {!compacto && a.idReunion && <span>ID <code>{a.idReunion}</code></span>}
            {!compacto && a.codigoAcceso && <span>Código <code>{a.codigoAcceso}</code></span>}
            {a.enlace && !pasada && (
              <a className="btn sm cu-join" href={a.enlace} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> {tipo === "REUNION" ? `Unirme por ${plat?.label ?? "enlace"}` : "Abrir enlace"}</a>
            )}
          </div>
        )}
        {!compacto && a.autor && <small className="cu-aviso__by">Publicado por {a.autor}</small>}
      </div>
    </article>
  )
}
