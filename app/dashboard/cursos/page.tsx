import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import InscribirBtn from "./InscribirBtn"
import Link from "next/link"
import { GraduationCap, Check, Clock, User, CalendarDays, BookOpen, Award, Megaphone, ArrowRight } from "lucide-react"

export const dynamic = "force-dynamic"

const PALETTE_COLORS = ["#0ea5e9","#10b981","#f59e0b","#6366f1","#ec4899","#14b8a6","#f97316","#8b5cf6","#06b6d4","#84cc16"]
const PALETTE_GRADS  = [
  "linear-gradient(140deg,#052233 0%,#0e4a6e 100%)",
  "linear-gradient(140deg,#05231a 0%,#0a5c3a 100%)",
  "linear-gradient(140deg,#231a05 0%,#7a5000 100%)",
  "linear-gradient(140deg,#14102e 0%,#312e81 100%)",
  "linear-gradient(140deg,#1a0520 0%,#831843 100%)",
  "linear-gradient(140deg,#042021 0%,#0d4f52 100%)",
  "linear-gradient(140deg,#1e1005 0%,#7c3608 100%)",
  "linear-gradient(140deg,#140e22 0%,#3730a3 100%)",
  "linear-gradient(140deg,#042030 0%,#0e7490 100%)",
  "linear-gradient(140deg,#0f1a04 0%,#365314 100%)",
]
function areaHash(area: string): number {
  let h = 0
  for (let i = 0; i < area.length; i++) h = (h * 31 + area.charCodeAt(i)) & 0xffff
  return h
}
function areaColor(area: string) { return PALETTE_COLORS[areaHash(area) % PALETTE_COLORS.length] }
function areaGrad(area: string)  { return PALETTE_GRADS[areaHash(area)  % PALETTE_GRADS.length]  }

const money = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

export default async function CursosPage() {
  const session = await auth()
  const userId  = (session?.user as any)?.id

  const inscripciones = await prisma.inscripcionCurso.findMany({
    where: { usuarioId: userId },
    include: { curso: { include: { modulos: { orderBy: { orden: "asc" } } } } },
    orderBy: { createdAt: "desc" },
  })

  const cursosAbiertos = await prisma.curso.findMany({
    where: { estado: { in: ["ABIERTO", "LLENO"] } },
    include: { modulos: true, inscritos: true },
    orderBy: { fechaInicio: "asc" },
  })

  const inscritosIds = new Set(inscripciones.map(i => i.cursoId))
  const pendientes = inscripciones.length
    ? await prisma.avisoCurso.groupBy({
        by: ["cursoId"],
        where: { cursoId: { in: Array.from(inscritosIds) }, lecturas: { none: { usuarioId: userId } } },
        _count: { _all: true },
      })
    : []
  const avisosNuevos = new Map(pendientes.map(p => [p.cursoId, p._count._all]))
  const enCurso      = inscripciones.filter(i => i.estado !== "COMPLETADO")
  const completados  = inscripciones.filter(i => i.estado === "COMPLETADO")

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Mis cursos</h1>
          <p>Formación continua con valor curricular · CIME Veracruz 2026</p>
        </div>
      </div>

      {/* Cursos en progreso  */}
      {enCurso.length > 0 && (
        <section>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--fg)" }}>En progreso</h2>
            <span className="chip nodot info">{enCurso.length}</span>
          </div>
          <div className="lms-course-grid">
            {enCurso.map(i => {
              const c     = i.curso
              const color = areaColor(c.area ?? "General")
              const grad  = areaGrad(c.area ?? "General")
              const p     = Math.round(i.progreso)
              return (
                <div key={i.id} className="lms-course">
                  <div className="lms-course-banner" style={{ background: grad }}>
                    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", width: "100%" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="subject-tag" style={{ background: `${color}22`, color, borderColor: `${color}44`, display: "inline-block", marginBottom: 5 }}>
                          {c.area || "General"}
                        </span>
                        <Link href={`/dashboard/cursos/${c.id}`} className="lms-course-link" style={{ fontSize: ".9rem", fontWeight: 700, color: "#fff", lineHeight: 1.3, paddingRight: 8, display: "block" }}>{c.titulo}</Link>
                        {avisosNuevos.get(c.id) ? (
                          <Link href={`/dashboard/cursos/${c.id}?tab=avisos`} className="lms-aviso-badge"><Megaphone size={11} /> {avisosNuevos.get(c.id)} aviso{avisosNuevos.get(c.id)! > 1 ? "s" : ""} nuevo{avisosNuevos.get(c.id)! > 1 ? "s" : ""}</Link>
                        ) : null}
                      </div>
                      <div style={{ width: 38, height: 38, borderRadius: 8, background: `${color}22`, border: `1px solid ${color}44`, display: "grid", placeItems: "center", flexShrink: 0 }}>
                        <GraduationCap size={18} strokeWidth={1.75} color={color} />
                      </div>
                    </div>
                  </div>
                  <div className="lms-course-body">
                    <div style={{ fontSize: ".76rem", color: "var(--muted)", display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}><User size={12} strokeWidth={2} />{c.instructor}</span>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}><Clock size={12} strokeWidth={2} />{c.horas} horas</span>
                    </div>
                    <div>
                      <div className="lms-progress-label">
                        <span>Módulo {i.moduloActual + 1} de {c.modulos.length}</span>
                        <b style={{ color, fontFamily: "var(--f-mono)" }}>{p}%</b>
                      </div>
                      <div className="lms-progress-track">
                        <div className="lms-progress-fill" style={{ width: `${p}%`, background: color }} />
                      </div>
                    </div>
                  </div>
                  <div className="lms-course-footer">
                    <span style={{ fontSize: ".72rem", color: "var(--muted)", display: "flex", alignItems: "center", gap: 4 }}>
                      <CalendarDays size={12} strokeWidth={2} />
 Termina {new Date(c.fechaFin).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                    <span style={{ display: "flex", gap: 6 }}>
                      <Link href={`/dashboard/cursos/${i.curso.id}`} className="btn sm" style={{ fontSize: ".78rem", height: 30, padding: "0 12px" }}>Ver curso</Link>
                      <Link href={`/dashboard/cursos/${i.curso.id}/aula`} className="btn sm primary" style={{ fontSize: ".78rem", height: 30, padding: "0 12px" }}>Continuar →</Link>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Catálogo  */}
      <section>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--fg)" }}>Catálogo de cursos</h2>
            <span className="chip nodot" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
              {cursosAbiertos.length} disponibles
            </span>
          </div>
        </div>

        {cursosAbiertos.length === 0 ? (
          <div className="card" style={{ padding: "40px 24px", textAlign: "center" }}>
            <BookOpen size={36} strokeWidth={1.25} style={{ margin: "0 auto 12px", color: "var(--muted)" }} />
            <p style={{ color: "var(--muted)", fontSize: ".88rem" }}>Sin cursos disponibles en este momento</p>
          </div>
        ) : (
          <div className="lms-course-grid">
            {cursosAbiertos.map(c => {
              const yaInscrito = inscritosIds.has(c.id)
              const lleno      = c.estado === "LLENO" || c.inscritos.length >= c.cupo
              const color      = areaColor(c.area ?? "General")
              const grad       = areaGrad(c.area ?? "General")
              const pctCupo    = Math.round(c.inscritos.length / c.cupo * 100)

              return (
                <div key={c.id} className="lms-course">
                  {/* Banner */}
                  <div className="lms-course-banner" style={{ background: grad, height: 110 }}>
                    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", width: "100%" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 5, marginBottom: 6, flexWrap: "wrap" }}>
                          <span className="subject-tag" style={{ background: `${color}22`, color, borderColor: `${color}44` }}>
                            {c.area || "General"}
                          </span>
                          {yaInscrito && (
                            <span className="subject-tag" style={{ background: "#10b98122", color: "#10b981", borderColor: "#10b98144", display: "flex", alignItems: "center", gap: 3 }}>
                              <Check size={10} strokeWidth={3} /> Inscrito
                            </span>
                          )}
                          {lleno && !yaInscrito && (
                            <span className="subject-tag" style={{ background: "#ef444422", color: "#ef4444", borderColor: "#ef444444" }}>
 Cupo lleno
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: ".7rem", color: "rgba(255,255,255,.4)", fontFamily: "var(--f-mono)", marginBottom: 3 }}>{c.codigo}</div>
                        <Link href={`/dashboard/cursos/${c.id}`} className="lms-course-link" style={{ fontSize: ".92rem", fontWeight: 700, color: "#fff", lineHeight: 1.3, paddingRight: 8, display: "block" }}>{c.titulo}</Link>
                      </div>
                      <div style={{ width: 40, height: 40, borderRadius: 9, background: `${color}22`, border: `1px solid ${color}44`, display: "grid", placeItems: "center", flexShrink: 0 }}>
                        <GraduationCap size={20} strokeWidth={1.75} color={color} />
                      </div>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="lms-course-body">
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                      <div>
                        <div style={{ fontSize: ".62rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 2 }}>Instructor</div>
                        <div style={{ fontSize: ".82rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.instructor}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: ".62rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 2 }}>Modalidad</div>
                        <div style={{ fontSize: ".82rem", fontWeight: 500 }}>{c.modalidad}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: ".62rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 2 }}>Inicio</div>
                        <div style={{ fontSize: ".82rem", fontWeight: 500 }}>
                          {new Date(c.fechaInicio).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: ".62rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 2 }}>Duración</div>
                        <div style={{ fontSize: ".82rem", fontWeight: 700, color }}>{c.horas} horas</div>
                      </div>
                    </div>

                    {/* Capacity */}
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: ".7rem", color: "var(--muted)", marginBottom: 4 }}>
                        <span>Cupo disponible</span>
                        <span style={{ fontFamily: "var(--f-mono)" }}>{c.inscritos.length}/{c.cupo}</span>
                      </div>
                      <div className="lms-progress-track">
                        <div className="lms-progress-fill" style={{ width: `${pctCupo}%`, background: lleno ? "#ef4444" : color }} />
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="lms-course-footer">
                    <div style={{ fontSize: ".88rem", fontWeight: 700 }}>{money(c.precio)}</div>
                    {yaInscrito
                      ? <Link href={`/dashboard/cursos/${c.id}`} className="btn sm primary" style={{ height: 30, fontSize: ".78rem" }}>Ver curso <ArrowRight size={13} /></Link>
                      : <span style={{ display: "flex", gap: 6 }}>
                          <Link href={`/dashboard/cursos/${c.id}`} className="btn sm" style={{ height: 30, fontSize: ".78rem" }}>Detalles</Link>
                          {lleno
                            ? <button className="btn sm" disabled style={{ opacity: .5, cursor: "default", height: 30, fontSize: ".78rem" }}>Sin cupo</button>
                            : <InscribirBtn cursoId={c.id} titulo={c.titulo} />}
                        </span>
                    }
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Completados  */}
      {completados.length > 0 && (
        <section>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--fg)" }}>Completados</h2>
            <span className="chip nodot ok">{completados.length} acreditados</span>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {completados.map(i => (
              <div key={i.id} style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "var(--r)", padding: "14px 18px", display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", boxShadow: "var(--shadow-sm)" }}>
                <div style={{ width: 40, height: 40, borderRadius: 9, background: "var(--ok-bg)", color: "var(--ok)", display: "grid", placeItems: "center", flexShrink: 0, border: "1px solid var(--ok-ring)" }}>
                  <Award size={18} strokeWidth={1.75} />
                </div>
                <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: ".9rem", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.curso.titulo}</div>
                  <div style={{ fontSize: ".74rem", color: "var(--muted)", display: "flex", gap: 8 }}>
                    <span>{i.curso.horas} h</span>
                    {i.folio && <span>· Folio {i.folio}</span>}
                    {i.calificacion && <span>· {i.calificacion.toFixed(1)} pts</span>}
                  </div>
                </div>
                <Link className="btn sm ghost" style={{ flexShrink: 0 }} href={`/dashboard/cursos/${i.curso.id}`}>Ver curso <ArrowRight size={13} /></Link>
                {i.folio
                  ? <a className="btn sm" style={{ flexShrink: 0 }} href={`/api/constancias/${i.id}`} download><Award size={13} strokeWidth={2} /> Constancia</a>
                  : <span className="chip warn nodot" style={{ flexShrink: 0 }}>En emisión</span>}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
