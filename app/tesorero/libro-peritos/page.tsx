import { plural } from "@/lib/texto"
import Link from "next/link"
import { redirect } from "next/navigation"
import {
  BookOpen, LayoutGrid, History, FolderOpen, BadgeCheck, ClipboardCheck, Users, GraduationCap, ArrowRight,
} from "lucide-react"
import { auth } from "@/lib/auth"
import { TesHero } from "@/components/tesoreria/TesUI"
import { cargarLibro, hojasLibro, HOJA_LIBRO_IDS, type HojaId } from "@/lib/libroPeritos"
import { ciclosRefrendo, elegirCiclo } from "@/lib/ejercicios"
import SelectorCiclo from "@/components/tesoreria/SelectorCiclo"
import { SITUACION } from "@/lib/peritosData"
import HojaTabla from "./HojaTabla"
import { tono } from "@/lib/tonoEstado"
import AccionesLibro from "./AccionesLibro"

export const dynamic = "force-dynamic"

const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })
const ICONOS: Record<HojaId, React.ReactNode> = {
  concentrado: <LayoutGrid size={15} />, base: <History size={15} />, expedientes: <FolderOpen size={15} />,
  padron: <BadgeCheck size={15} />, evaluaciones: <ClipboardCheck size={15} />, coordinadores: <Users size={15} />,
  cursos: <GraduationCap size={15} />,
}

function Encabezado({ titulo, sub, excel, kpis }: { titulo: string; sub: string; excel: string; kpis: { l: string; v: React.ReactNode; tono?: string }[] }) {
  return (
    <header className="lb-head">
      <div className="lb-head__band">
        <div>
          <span className="lb-head__eyebrow">CIME VERACRUZ</span>
          <h2>{titulo}</h2>
          <p>{sub}</p>
        </div>
        <span className="lb-head__sheet" title="Hoja equivalente en el libro de Excel">Hoja: {excel}</span>
      </div>
      <div className="lb-kpis">
        {kpis.map(k => (
          <div key={k.l} className={`lb-kpi ${k.tono ?? ""}`}><span>{k.l}</span><b>{k.v}</b></div>
        ))}
      </div>
    </header>
  )
}

export default async function LibroPeritosPage({ searchParams }: { searchParams: { hoja?: string; ciclo?: string } }) {
  const session = await auth()
  if (!session) redirect("/login")
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const suma = (fs: Record<string, unknown>[], k: string) => fs.reduce((s, f) => s + (Number(f[k]) || 0), 0)
  const cuenta = (fs: Record<string, unknown>[], k: string, v: unknown) => fs.filter(f => f[k] === v).length
  const hoja = ((HOJA_LIBRO_IDS as readonly string[]).includes(searchParams.hoja ?? "") ? searchParams.hoja : "concentrado") as HojaId
  const { ciclos, vigente } = await ciclosRefrendo()
  const ciclo = elegirCiclo(searchParams.ciclo, ciclos, vigente)
  const L = await cargarLibro(ciclo)
  const HOJAS = hojasLibro(ciclo, L.cursosRango)
  const meta = HOJAS.find(h => h.id === hoja)!
  const qs = (h: string) => `?hoja=${h}${ciclo !== vigente ? `&ciclo=${ciclo}` : ""}`
  const kpisInv = [
    ...(L.inv.anteriores.length ? [{ l: `Inversión ${L.inv.anteriores[0]}–${L.inv.anteriores[L.inv.anteriores.length - 1]}`, v: money(suma(L.concentrado.filas, "invPrevias")) }] : []),
    ...L.inv.visibles.map(a => ({ l: `Inversión ${a}`, v: money(suma(L.concentrado.filas, `inv${a}`)) })),
  ]

  const conteo: Record<HojaId, number> = {
    concentrado: L.concentrado.filas.length, base: L.base.filas.length, expedientes: L.exp.length,
    padron: L.padron.filas.length, evaluaciones: L.evaluaciones.filas.length,
    coordinadores: L.coordinadores.filas.length, cursos: L.cursos.filas.length,
  }

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Peritos"
        title="Libro de expedientes"
        highlight="de peritos"
        sub="Las 7 secciones del libro «CIME Expedientes Peritos», con sus columnas y cálculos. Para capturar o corregir datos usa la Hoja de Peritos; todo se refleja aquí al instante."
        icon={<BookOpen size={26} strokeWidth={1.6} />}
        figure={String(L.exp.length)}
        figureLabel="Peritos con expediente"
      />

      <AccionesLibro />

      <div className="lb-ciclo">
        <SelectorCiclo ciclos={ciclos} actual={ciclo} vigente={vigente} />
        <span>El ciclo aplica a Padrón y Evaluaciones. Los años de inversión se agregan solos conforme se capturan.</span>
      </div>

      <nav className="lb-tabs" aria-label="Hojas del libro">
        {HOJAS.map(h => (
          <Link key={h.id} href={qs(h.id)} scroll={false} className="lb-tab" aria-current={h.id === hoja ? "page" : undefined}>
            {ICONOS[h.id]}<span>{h.nombre}</span><em>{conteo[h.id].toLocaleString("es-MX")}</em>
          </Link>
        ))}
      </nav>

      <section className="lb-sheet card">
        {hoja === "concentrado" && <>
          <Encabezado titulo="Expedientes históricos de peritos" excel={meta.excel}
            sub="Concentrado ejecutivo: inversión por ejercicio, acumulado histórico y movimientos de cada perito, con acceso a su hoja individual."
            kpis={[
              ...kpisInv.slice(-2),
              { l: "Acumulado histórico", v: money(suma(L.concentrado.filas, "acumulado")), tono: "gold" },
              { l: "Movimientos con importe", v: suma(L.concentrado.filas, "movimientos").toLocaleString("es-MX") },
            ]} />
          <HojaTabla titulo="Concentrado ejecutivo" archivo="CIME_Concentrado_Ejecutivo" columnas={L.concentrado.columnas} filas={L.concentrado.filas} />
        </>}

        {hoja === "base" && <>
          <Encabezado titulo="Base histórica de movimientos" excel={meta.excel}
            sub="Cada curso, refrendo, certificación y diplomado registrado. Solo los movimientos marcados «Sí» en Contabilizar suman al acumulado; las referencias se muestran para control."
            kpis={[
              { l: "Movimientos", v: L.base.filas.length.toLocaleString("es-MX") },
              { l: "Contabilizados", v: cuenta(L.base.filas, "contabilizar", "Sí").toLocaleString("es-MX"), tono: "ok" },
              { l: "Solo referencia", v: (L.base.filas.length - cuenta(L.base.filas, "contabilizar", "Sí")).toLocaleString("es-MX") },
              { l: "Total contabilizado", v: money(L.base.filas.filter(f => f.contabilizar === "Sí").reduce((s, f) => s + (Number(f.total) || 0), 0)), tono: "gold" },
            ]} />
          <HojaTabla titulo="Base histórica" archivo="CIME_Base_Historica" columnas={L.base.columnas} filas={L.base.filas}
            notaTotales="Los totales suman todas las filas visibles, incluidas las de referencia. Para el acumulado oficial filtra Contabilizar = «Sí»." />
        </>}

        {hoja === "expedientes" && <>
          <Encabezado titulo="Expediente histórico del perito" excel={meta.excel}
            sub={`Control de formación, inversión y trámites. Cada expediente incluye el historial por ejercicio, el análisis de conceptos esperados contra registrados, sus pericias y la validación del refrendo ${ciclo}.`}
            kpis={[
              { l: "Expedientes", v: L.exp.length },
              { l: "Al día", v: L.exp.filter(p => p.situacion === "AL_DIA").length, tono: "ok" },
              { l: "Con saldo", v: L.exp.filter(p => p.saldo > 0).length, tono: "bad" },
              { l: "Saldo pendiente", v: money(L.exp.reduce((s, p) => s + p.saldo, 0)), tono: "gold" },
            ]} />
          {!L.exp.length && <p className="lb-empty">Aún no hay expedientes. Importa el libro de Excel.</p>}
          <div className="lb-grid">
            {L.exp.map(p => (
              <Link key={p.id} href={`/tesorero/cobranza-peritos/${p.id}`} className="lb-exp">
                <div className="lb-exp__top">
                  <span className="lb-exp__hoja">{p.hoja}</span>
                  <span className={`xp-sit ${SITUACION[p.situacion].tone}`}>{SITUACION[p.situacion].label}</span>
                </div>
                <h3>Ing. {p.nombre}</h3>
                <dl>
                  {L.inv.visibles.slice(-2).map(a => <div key={a}><dt>Inversión {a}</dt><dd>{money(p.porEjercicio[a] ?? 0)}</dd></div>)}
                  <div><dt>Acumulado</dt><dd className="gold">{money(p.acumulado)}</dd></div>
                  <div><dt>Saldo</dt><dd className={p.saldo > 0 ? "bad" : "ok"}>{money(p.saldo)}</dd></div>
                </dl>
                <div className="lb-exp__foot">
                  <span>{p.movimientosConImporte} mov. · {plural(p.cursos.length, "curso")} · {plural(p.evaluaciones.length, "pericia")}</span>
                  <span className={`xp-sit ${tono(p.validacion?.validacion ?? "PENDIENTE")}`}>{p.validacion?.validacion ?? "PENDIENTE"}</span>
                </div>
                <span className="lb-exp__go">Abrir expediente <ArrowRight size={14} /></span>
              </Link>
            ))}
          </div>
        </>}

        {hoja === "padron" && <>
          <Encabezado titulo={`Padrón de peritos ${ciclo}`} excel={meta.excel}
            sub={`Validación documental para el refrendo ${ciclo}.`+" Cambia el estado del título, la cédula y la validación CIME directamente en la tabla; se guarda al momento."}
            kpis={[
              { l: "Peritos en padrón", v: L.padron.filas.length },
              { l: "Validados", v: cuenta(L.padron.filas, "validacion", "VALIDADO"), tono: "ok" },
              { l: "Pendientes", v: cuenta(L.padron.filas, "validacion", "PENDIENTE"), tono: "warn" },
              { l: "Títulos verificados", v: cuenta(L.padron.filas, "titulo", "VERIFICADO") },
            ]} />
          <HojaTabla titulo={`Padrón ${ciclo}`} archivo={`CIME_Padron_${ciclo}`} columnas={L.padron.columnas} filas={L.padron.filas} />
        </>}

        {hoja === "evaluaciones" && <>
          <Encabezado titulo={`Evaluaciones de pericias ${ciclo}`} excel={meta.excel}
            sub="Registro de cada perito por pericia con su coordinador oficial y clave. Registra aquí el dictamen técnico y la validación CIME; la tabla se agrupa por pericia."
            kpis={[
              { l: "Evaluaciones", v: L.evaluaciones.filas.length.toLocaleString("es-MX") },
              { l: "Aprobadas", v: cuenta(L.evaluaciones.filas, "dictamen", "APROBADO"), tono: "ok" },
              { l: "Por dictaminar", v: cuenta(L.evaluaciones.filas, "dictamen", "PENDIENTE"), tono: "warn" },
              { l: "Pericias con registro", v: new Set(L.evaluaciones.filas.map(f => f.no)).size },
            ]} />
          <HojaTabla titulo={`Evaluaciones ${ciclo}`} archivo={`CIME_Evaluaciones_${ciclo}`} columnas={L.evaluaciones.columnas} filas={L.evaluaciones.filas} agrupar porPagina={80} />
        </>}

        {hoja === "coordinadores" && <>
          <Encabezado titulo="Coordinadores oficiales" excel={meta.excel}
            sub={`Pericias del Colegio con su coordinador asignado, y el avance de los dictámenes de cada una en el ciclo ${ciclo}.`}
            kpis={[
              { l: "Pericias", v: L.coordinadores.filas.length },
              { l: "Asignadas", v: cuenta(L.coordinadores.filas, "estatus", "ASIGNADA"), tono: "ok" },
              { l: "Peritos en evaluación", v: suma(L.coordinadores.filas, "peritos") },
              { l: "Dictámenes aprobados", v: suma(L.coordinadores.filas, "aprobados"), tono: "gold" },
            ]} />
          <HojaTabla titulo="Coordinadores oficiales" archivo="CIME_Coordinadores_Oficiales" columnas={L.coordinadores.columnas} filas={L.coordinadores.filas} />
        </>}

        {hoja === "cursos" && <>
          <Encabezado titulo={`Cursos ${L.cursosRango}`} excel={meta.excel}
            sub="Formación acreditada de cada perito: nombre completo del curso, concepto original capturado y año para el que acredita."
            kpis={[
              { l: "Registros de curso", v: L.cursos.filas.length.toLocaleString("es-MX") },
              { l: "Cursos distintos", v: L.cursosResumen.filas.length },
              ...L.aniosAcredita.slice(-2).map((a, i, arr) => ({ l: `Acreditan ${a}`, v: cuenta(L.cursos.filas, "acreditacion", a), tono: i === arr.length - 1 ? "gold" : undefined })),
            ]} />
          <h3 className="lb-sub">Resumen por curso</h3>
          <HojaTabla titulo="Resumen por curso" archivo="CIME_Resumen_Cursos" columnas={L.cursosResumen.columnas} filas={L.cursosResumen.filas} />
          <h3 className="lb-sub">Detalle por perito</h3>
          <HojaTabla titulo={`Cursos ${L.cursosRango}`} archivo={`CIME_Cursos_${L.cursosRango.replace("-", "_")}`} columnas={L.cursos.columnas} filas={L.cursos.filas} />
        </>}
      </section>
    </>
  )
}
