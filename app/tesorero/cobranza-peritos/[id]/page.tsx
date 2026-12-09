import { plural } from "@/lib/texto"
import { auth } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, FileSpreadsheet, Sheet, ScrollText, TrendingUp, Landmark, AlertTriangle, GraduationCap } from "lucide-react"
import { TesHero, TesKpi } from "@/components/tesoreria/TesUI"
import { cargarExpedientes, SITUACION, ultimosEjercicios, rangoAnios } from "@/lib/peritosData"
import { ciclosRefrendo, elegirCiclo } from "@/lib/ejercicios"
import SelectorCiclo from "@/components/tesoreria/SelectorCiclo"
import Movimientos from "./Movimientos"
import Analisis from "./Analisis"
import Refrendo from "./Refrendo"
import Imprimir from "./Imprimir"

export const dynamic = "force-dynamic"

const fmt = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

export default async function ExpedientePeritoPage({ params, searchParams }: { params: { id: string }; searchParams: { ciclo?: string } }) {
  const session = await auth()
  if (!session) redirect("/login")
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const { ciclos, vigente } = await ciclosRefrendo()
  const ciclo = elegirCiclo(searchParams.ciclo, ciclos, vigente)
  const [p] = await cargarExpedientes([params.id], ciclo)
  if (!p) notFound()
  const sit = SITUACION[p.situacion]

  return (
    <>
      <div className="xp-bar no-print">
        <Link href="/tesorero/cobranza-peritos" className="btn ghost"><ArrowLeft size={15} /> Concentrado</Link>
        <div className="xp-bar__right">
          <SelectorCiclo ciclos={ciclos} actual={ciclo} vigente={vigente} />
          <Imprimir />
          <Link className="btn" href={`/tesorero/hoja-peritos?perito=${p.id}`}><Sheet size={15} /> Editar en hoja</Link>
          <a className="btn gold" href={`/api/tesoreria/peritos/excel?perito=${p.id}`} download><FileSpreadsheet size={15} /> Descargar expediente</a>
        </div>
      </div>

      <TesHero
        eyebrow={`Expediente histórico · ${p.hoja}`}
        title="Ing."
        highlight={p.nombre.replace(/^Ing\.?\s*/i, "")}
        sub={<>Control de formación, inversión y trámites{p.numeroPerito ? ` · Perito No. ${p.numeroPerito}` : ""} · <span className={`xp-sit ${sit.tone}`} style={{ marginLeft: 4 }}>{sit.label.toUpperCase()}</span></>}
        icon={<ScrollText size={26} strokeWidth={1.6} />}
        figure={fmt(p.acumulado)}
        figureLabel="Acumulado histórico"
      />

      <div className="tes-kpis">
        {ultimosEjercicios(p).map((a, i, arr) => (
          <TesKpi key={a} label={`Inversión ${a}`} value={fmt(p.porEjercicio[a] ?? 0)} sub={`Ejercicio ${a} · proceso ${a + 1}`} icon={<TrendingUp size={17} />} tone={i === arr.length - 1 ? "gold" : "info"} />
        ))}
        <TesKpi label="Registrado" value={fmt(p.registrado)} sub={`de ${fmt(p.esperado)} esperado`} icon={<Landmark size={17} />} tone="ok" />
        <TesKpi label="Saldo pendiente" value={fmt(p.saldo)} sub={`${p.pendientes} de ${p.analisis.length} conceptos`} icon={<AlertTriangle size={17} />} tone={p.saldo > 0 ? "bad" : "ok"} />
      </div>

      <div className="xp-wide">
        <Movimientos peritoId={p.id} movimientos={p.movimientos.map(m => ({ ...m, createdAt: undefined, updatedAt: undefined }))} acumulado={p.acumulado} />
        <Analisis peritoId={p.id} conceptos={p.analisis.map(a => ({ id: a.id, anio: a.anio, concepto: a.concepto, monto: a.monto, pagado: a.pagado, saldo: a.saldo, estado: a.estado, notas: a.notas }))} />
      </div>

      <div className="xp-grid" style={{ marginTop: 16, gridTemplateColumns: "minmax(0, 7fr) minmax(0, 5fr)" }}>
        <Refrendo
          peritoId={p.id}
          ciclo={ciclo}
          validacion={p.validacion ? { titulo: p.validacion.titulo, cedula: p.validacion.cedula, validacion: p.validacion.validacion } : null}
          evaluaciones={p.evaluaciones.map(e => ({ id: e.id, numero: e.numero, pericia: e.pericia, coordinador: e.coordinador, claveRegistro: e.claveRegistro, dictamen: e.dictamen, validacion: e.validacion, observaciones: e.observaciones }))}
        />

        <section className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="xp-sec"><h3><GraduationCap size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Cursos {rangoAnios(p.cursos)}</h3><small>{plural(p.cursos.length, "curso")}</small></div>
          {p.cursos.length ? (
            <table className="xp-table">
              <thead><tr><th>Año · mes</th><th>Curso</th><th className="c">Acredita</th></tr></thead>
              <tbody>
                {p.cursos.map(c => (
                  <tr key={c.id}>
                    <td className="xp-num" style={{ whiteSpace: "nowrap" }}>{c.anio} · {c.mes ?? "—"}</td>
                    <td>{c.nombre}{c.observaciones && c.observaciones !== "Captura original" && <div style={{ fontSize: ".72rem", color: "var(--muted)" }}>{c.observaciones}</div>}</td>
                    <td className="c xp-num">{c.anioAcreditacion ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="xp-muted" style={{ padding: 16, margin: 0 }}>Sin cursos registrados. Importa el Excel para cargarlos.</p>}
        </section>
      </div>
    </>
  )
}
