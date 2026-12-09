import { plural } from "@/lib/texto"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import {
  ScrollText, TrendingUp, Landmark, AlertTriangle, Wallet, FileSpreadsheet,
  History, Scale, BadgeCheck, GraduationCap, ClipboardList, Info,
} from "lucide-react"
import { TesHero, TesKpi } from "@/components/tesoreria/TesUI"
import { cargarExpedientes, claveBase, SITUACION, ultimosEjercicios, rangoAnios } from "@/lib/peritosData"
import { ciclosRefrendo } from "@/lib/ejercicios"
import { prisma } from "@/lib/prisma"
import Imprimir from "@/app/tesorero/cobranza-peritos/[id]/Imprimir"

export const dynamic = "force-dynamic"

const money = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

const pagado = (estado: string, saldo: number) => estado === "PAGO" || saldo <= 0

/** Tono del chip para los estados del refrendo (PENDIENTE, VALIDADO, APROBADO, RECHAZADO…). */
function tonoEstado(v: string | null | undefined): "ok" | "bad" | "warn" | "mute" {
  const e = (v ?? "").toUpperCase()
  if (/VALID|APROB|VERIFICAD|ACREDIT|FAVORABLE|COMPLET/.test(e) && !/PENDIENTE|NO /.test(e)) return "ok"
  if (/RECHAZ|NO APROB|DESFAVORABLE|NO VALID/.test(e)) return "bad"
  if (/PENDIENTE|REVISI|PROCESO/.test(e)) return "warn"
  return "mute"
}

/**
 * Expediente histórico del perito: lo mismo que su hoja «PERITO NN» del libro de expedientes
 * (CIME_Expedientes_Peritos_03_04_Unificados.xlsx), en modo solo lectura y únicamente con sus datos.
 */
export default async function MiExpedientePage() {
  const session = await auth()
  if (!session) redirect("/login")
  const user = session.user as any
  if (user?.role !== "PERITO") redirect("/")
  if (!user?.id) redirect("/login")

  const { vigente: ciclo } = await ciclosRefrendo()
  const [[p], ultimo] = await Promise.all([
    cargarExpedientes([user.id], ciclo),
    prisma.bitacoraCambio.findFirst({ where: { peritoId: user.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ])
  if (!p) redirect("/perito")
  const actualizado = ultimo?.createdAt.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })

  const sit = SITUACION[p.situacion]
  const nombre = p.nombre.replace(/^Ing\.?\s*/i, "")
  const anios = Array.from(new Set(p.movimientos.map(m => m.anio))).sort()
  const sinDatos = !p.movimientos.length && !p.analisis.length && !p.cursos.length && !p.evaluaciones.length
  const val = p.validacion

  return (
    <>
      <div className="xp-bar no-print">
        <span className="pe-note"><Info size={14} style={{ flex: "none" }} /><span>Información de solo consulta{actualizado ? <>, actualizada por Tesorería el <b>{actualizado}</b></> : ""}. Si algún dato no coincide con tus comprobantes, comunícate con Tesorería.</span></span>
        <div className="xp-bar__right">
          <Imprimir />
          <a className="btn gold" href="/api/perito/expediente/excel" download><FileSpreadsheet size={15} /> Descargar en Excel</a>
        </div>
      </div>

      <TesHero
        eyebrow="CIME Veracruz · Expediente histórico del perito"
        title="Ing."
        highlight={nombre}
        sub={<>Control de formación, inversión y trámites{p.numeroPerito ? ` · Perito No. ${p.numeroPerito}` : ""}{p.especialidad ? ` · ${p.especialidad}` : ""} · <span className={`xp-sit ${sit.tone}`} style={{ marginLeft: 4 }}>{sit.label.toUpperCase()}</span></>}
        icon={<ScrollText size={26} strokeWidth={1.6} />}
        figure={money(p.acumulado)}
        figureLabel="Acumulado histórico"
      />

      {sinDatos && (
        <div className="xp-alert" role="status" style={{ marginBottom: 18 }}>
          Tu expediente aún no tiene movimientos cargados. Tesorería lo actualizará en cuanto concilie tu información.
        </div>
      )}

      <div className="tes-kpis">
        {ultimosEjercicios(p).map((a, i, arr) => (
          <TesKpi key={a} label={`Inversión ${a}`} value={money(p.porEjercicio[a] ?? 0)} sub={`Ejercicio ${a} · proceso ${a + 1}`} icon={<TrendingUp size={17} />} tone={i === arr.length - 1 ? "gold" : "info"} />
        ))}
        <TesKpi label="Registrado" value={money(p.registrado)} sub={`de ${money(p.esperado)} esperado`} icon={<Landmark size={17} />} tone="ok" />
        <TesKpi label="Saldo pendiente" value={money(p.saldo)} sub={`${p.pendientes} de ${p.analisis.length} conceptos`} icon={<AlertTriangle size={17} />} tone={p.saldo > 0 ? "bad" : "ok"} />
      </div>

      {/* ── Bloque izquierdo de la hoja: historial ── Bloque derecho: análisis individual ── */}
      <div className="pe-grid">
        <section className="card pe-card">
          <div className="xp-sec"><h3><History size={14} className="pe-ico" />Historial detallado de movimientos</h3><small>{p.movimientos.length} registros</small></div>
          {!anios.length && <p className="xp-muted pe-empty">Sin movimientos registrados.</p>}
          {anios.map(anio => {
            const movs = p.movimientos.filter(m => m.anio === anio)
            const tot = movs.filter(m => m.contabilizar).reduce((s, m) => s + (m.total ?? 0), 0)
            return (
              <div key={anio}>
                <div className="xp-group">Ejercicio {anio} · proceso de peritos {anio + 1}</div>
                <div className="pe-scroll">
                  <table className="xp-table">
                    <thead><tr><th>Periodo</th><th>Concepto / movimiento</th><th className="r">Subtotal</th><th className="r">IVA</th><th className="r">Total</th></tr></thead>
                    <tbody>
                      {movs.map(m => (
                        <tr key={m.id} className={m.contabilizar ? undefined : "pe-ref"}>
                          <td className="xp-num pe-nowrap">{m.periodo}</td>
                          <td className="pe-pre">
                            {m.concepto}
                            {!m.contabilizar && <div><span className="xp-sit mute" style={{ marginTop: 4 }}>NO SUMA · {(m.motivoNoContable ?? "referencia").toUpperCase()}</span></div>}
                          </td>
                          <td className="r xp-num">{money(m.subtotal)}</td>
                          <td className="r xp-num">{money(m.iva)}</td>
                          <td className="r xp-num"><b>{money(m.total)}</b></td>
                        </tr>
                      ))}
                      <tr className="xp-total"><td colSpan={4}>TOTAL EJERCICIO {anio}</td><td className="r xp-num">{money(tot)}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
          <div className="pe-acum"><span>ACUMULADO HISTÓRICO</span><b className="xp-num">{money(p.acumulado)}</b></div>
        </section>

        <section className="card pe-card">
          <div className="xp-sec"><h3><Scale size={14} className="pe-ico" />Análisis individual · inversión y pendientes</h3><small>{p.analisis.length} conceptos</small></div>
          <div className="xp-group">Comparativo de conceptos esperados vs. movimientos registrados</div>
          {p.analisis.length ? (
            <div className="pe-scroll">
              <table className="xp-table">
                <thead><tr><th>Año</th><th>Curso / concepto</th><th className="r">Esperado</th><th className="r">Registrado</th><th className="r">Diferencia</th><th className="c">Situación</th></tr></thead>
                <tbody>
                  {p.analisis.map(a => {
                    const ok = pagado(a.estado, a.saldo)
                    return (
                      <tr key={a.id}>
                        <td className="xp-num">{a.anio}</td>
                        <td>
                          {a.concepto}
                          {a.notas && <div className="pe-obs">{a.notas}</div>}
                        </td>
                        <td className="r xp-num">{money(a.monto)}</td>
                        <td className="r xp-num">{money(a.pagado)}</td>
                        <td className="r xp-num" style={a.saldo > 0 ? { color: "var(--bad)", fontWeight: 700 } : undefined}>{money(Math.max(0, a.saldo))}</td>
                        <td className="c"><span className={`xp-sit ${ok ? "ok" : "bad"}`}>{ok ? "PAGÓ" : "NO PAGÓ"}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="xp-muted pe-empty">Sin conceptos por analizar.</p>}

          <div className="xp-group">Resumen de control</div>
          <dl className="pe-resumen">
            <div><dt>Esperado conocido</dt><dd className="xp-num">{money(p.esperado)}</dd></div>
            <div><dt>Registrado según conceptos</dt><dd className="xp-num">{money(p.registrado)}</dd></div>
            <div className={p.saldo > 0 ? "bad" : "ok"}><dt>Saldo según conceptos</dt><dd className="xp-num">{money(p.saldo)}</dd></div>
          </dl>
          {p.porAnio.length > 0 && (
            <div className="pe-scroll">
              <table className="xp-table">
                <thead><tr><th>Año</th><th className="r">Esperado</th><th className="r">Registrado</th><th className="r">Saldo</th></tr></thead>
                <tbody>
                  {p.porAnio.map(y => (
                    <tr key={y.anio}>
                      <td className="xp-num"><b>{y.anio}</b></td>
                      <td className="r xp-num">{money(y.esperado)}</td>
                      <td className="r xp-num">{money(y.registrado)}</td>
                      <td className="r xp-num" style={y.saldo > 0 ? { color: "var(--bad)", fontWeight: 700 } : undefined}>{money(y.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ── Pericias y refrendo ── Cursos ── */}
      <div className="pe-grid pe-grid--b">
        <section className="card pe-card">
          <div className="xp-sec"><h3><BadgeCheck size={14} className="pe-ico" />Pericias · coordinadores y refrendo {ciclo}</h3><small>{p.evaluaciones.length} pericias</small></div>
          <div className="xp-group">Validación documental · padrón {ciclo}</div>
          <dl className="pe-resumen pe-resumen--3">
            <div><dt>Título</dt><dd><span className={`xp-sit ${tonoEstado(val?.titulo ?? "PENDIENTE")}`}>{val?.titulo ?? "PENDIENTE DE VERIFICAR"}</span></dd></div>
            <div><dt>Cédula</dt><dd><span className={`xp-sit ${tonoEstado(val?.cedula ?? "PENDIENTE")}`}>{val?.cedula ?? "PENDIENTE DE VERIFICAR"}</span></dd></div>
            <div><dt>Validación CIME</dt><dd><span className={`xp-sit ${tonoEstado(val?.validacion ?? "PENDIENTE")}`}>{val?.validacion ?? "PENDIENTE"}</span></dd></div>
          </dl>
          {p.evaluaciones.length ? (
            <div className="pe-scroll">
              <table className="xp-table">
                <thead><tr><th>Clave</th><th>Pericia / especialidad</th><th>Coordinador</th><th>Clave de registro</th><th className="c">Estatus refrendo</th></tr></thead>
                <tbody>
                  {p.evaluaciones.map(e => (
                    <tr key={e.id}>
                      <td className="mono pe-nowrap" style={{ fontSize: ".74rem", fontWeight: 700 }}>{claveBase(e.claveRegistro)}</td>
                      <td>{e.pericia}{e.dictamen && e.dictamen !== "PENDIENTE" && <div className="pe-obs">Dictamen: {e.dictamen}</div>}</td>
                      <td>{e.coordinador ?? "—"}</td>
                      <td className="mono pe-nowrap" style={{ fontSize: ".74rem" }}>{e.claveRegistro ?? "—"}</td>
                      <td className="c"><span className={`xp-sit ${tonoEstado(e.validacion)}`}>{e.validacion}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="xp-muted pe-empty">Sin pericias registradas en el padrón.</p>}
        </section>

        <section className="card pe-card">
          <div className="xp-sec"><h3><GraduationCap size={14} className="pe-ico" />Cursos {rangoAnios(p.cursos)}</h3><small>{plural(p.cursos.length, "curso")}</small></div>
          {p.cursos.length ? (
            <div className="pe-scroll">
              <table className="xp-table">
                <thead><tr><th>Año · mes</th><th>Curso</th><th className="c">Acredita</th></tr></thead>
                <tbody>
                  {p.cursos.map(c => (
                    <tr key={c.id}>
                      <td className="xp-num pe-nowrap">{c.anio} · {c.mes ?? "—"}</td>
                      <td>{c.nombre}{c.observaciones && c.observaciones !== "Captura original" && <div className="pe-obs">{c.observaciones}</div>}</td>
                      <td className="c xp-num">{c.anioAcreditacion ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="xp-muted pe-empty">Sin cursos registrados.</p>}
          <div className="pe-foot">
            <ClipboardList size={14} />
            <span>Los movimientos marcados «No suma» se muestran como referencia y no cuentan para el acumulado.</span>
          </div>
          <a className="pe-link no-print" href="/perito/mis-pagos"><Wallet size={14} /> Ver mis pagos y tarifas vigentes</a>
        </section>
      </div>
    </>
  )
}
