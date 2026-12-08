import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Wallet, TrendingUp, PiggyBank, AlertTriangle, Users, Sheet } from "lucide-react"
import { TesHero, TesKpi } from "@/components/tesoreria/TesUI"
import { cargarExpedientes, aniosInversion } from "@/lib/peritosData"
import { ciclosRefrendo } from "@/lib/ejercicios"
import ConcentradoPeritos from "./ConcentradoPeritos"

export const dynamic = "force-dynamic"

const fmt = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

export default async function CobranzaPeritosPage() {
  const session = await auth()
  if (!session) redirect("/login")
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const { vigente } = await ciclosRefrendo()
  const data = await cargarExpedientes(undefined, vigente)
  const anios = aniosInversion(data).slice(-3)
  const invAnio = (a: number) => data.reduce((s, p) => s + (p.porEjercicio[a] ?? 0), 0)
  const t = data.reduce((a, p) => ({
    acumulado: a.acumulado + p.acumulado,
    esperado: a.esperado + p.esperado, registrado: a.registrado + p.registrado, saldo: a.saldo + p.saldo,
  }), { acumulado: 0, esperado: 0, registrado: 0, saldo: 0 })
  const conSaldo = data.filter(p => p.saldo > 0).length
  const pct = t.esperado ? Math.round((t.registrado / t.esperado) * 100) : 0

  const filas = data.map(p => ({
    id: p.id, hoja: p.hoja, nombre: p.nombre, numeroPerito: p.numeroPerito,
    inv: p.porEjercicio, acumulado: p.acumulado, movimientos: p.movimientosConImporte,
    esperado: p.esperado, registrado: p.registrado, saldo: p.saldo, pendientes: p.pendientes, conceptos: p.analisis.length,
    situacion: p.situacion, validacion: p.validacion?.validacion ?? null, pericias: p.evaluaciones.length,
  }))

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Peritos"
        title="Expedientes de"
        highlight="peritos"
        sub="Inversión, cursos, pagos y refrendo de cada perito, con el mismo formato del expediente unificado"
        icon={<Wallet size={26} strokeWidth={1.6} />}
        figure={fmt(t.acumulado)}
        figureLabel="Inversión acumulada"
      />

      <div className="page-head" style={{ justifyContent: "flex-end", marginTop: -8, marginBottom: 14 }}>
        <div className="actions">
          <Link href="/tesorero/hoja-peritos" className="btn gold"><Sheet size={15} /> Capturar en Hoja de Peritos</Link>
        </div>
      </div>

      <div className="tes-kpis">
        {anios.slice(-2).map((a, i, arr) => (
          <TesKpi key={a} label={`Inversión ${a}`} value={fmt(invAnio(a))} sub="Movimientos contabilizados" icon={<TrendingUp size={17} />} tone={i === arr.length - 1 ? "gold" : "info"} />
        ))}
        <TesKpi label="Registrado" value={fmt(t.registrado)} sub={`${pct}% de ${fmt(t.esperado)} esperado`} icon={<PiggyBank size={17} />} tone="ok" />
        <TesKpi label="Saldo pendiente" value={fmt(t.saldo)} sub="Conceptos sin pago" icon={<AlertTriangle size={17} />} tone="bad" />
        <TesKpi label="Peritos" value={data.length} sub={`${conSaldo} con saldo pendiente`} icon={<Users size={17} />} tone="mute" />
      </div>

      <ConcentradoPeritos filas={filas} anios={anios} />
    </>
  )
}
