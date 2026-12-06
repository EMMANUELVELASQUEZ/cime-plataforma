import Link from "next/link"
import { ClipboardPen, CalendarDays } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { TesHero } from "@/components/tesoreria/TesUI"
import { CONCEPTOS, limitesMes, money, ymd, fechaCorta } from "@/lib/tesoreria"
import CapturaLote from "./CapturaLote"

export const dynamic = "force-dynamic"

export default async function CapturaPage() {
  const hoy = ymd(new Date())
  const mes = limitesMes(hoy.slice(0, 7))

  const [miembros, recientesPagos, recientesMovs] = await Promise.all([
    prisma.usuario.findMany({
      where: { rol: { in: ["COLEGIADO", "PERITO"] } },
      select: { id: true, nombre: true, rol: true, numeroColegiado: true, numeroPerito: true, especialidad: true },
      orderBy: { nombre: "asc" },
    }),
    prisma.pago.findMany({
      where: { folio: { startsWith: "TES-" } },
      orderBy: { createdAt: "desc" }, take: 10,
      select: { id: true, folio: true, concepto: true, monto: true, estado: true, createdAt: true, usuario: { select: { nombre: true } } },
    }),
    prisma.movimientoPerito.findMany({
      where: { observaciones: { startsWith: "Capturado " } },
      orderBy: { createdAt: "desc" }, take: 10,
      select: { id: true, concepto: true, total: true, periodo: true, createdAt: true, usuario: { select: { id: true, nombre: true } } },
    }),
  ])

  const recientes = [
    ...recientesPagos.map(p => ({ id: p.id, cuando: p.createdAt, quien: p.usuario.nombre, concepto: p.concepto, monto: p.monto, tipo: "Pago", detalle: p.estado, href: null as string | null })),
    ...recientesMovs.map(m => ({ id: m.id, cuando: m.createdAt, quien: m.usuario.nombre, concepto: m.concepto, monto: m.total ?? 0, tipo: "Perito", detalle: m.periodo, href: `/tesorero/cobranza-peritos/${m.usuario.id}` })),
  ].sort((a, b) => +b.cuando - +a.cuando).slice(0, 12)

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Captura"
        title="Captura de"
        highlight="ingresos"
        sub="Registra cuotas, cursos, refrendos y demás cobros de colegiados y peritos. Todo lo que guardes aquí aparece en el calendario, en los reportes y en el Excel del corte."
        icon={<ClipboardPen size={26} strokeWidth={1.6} />}
        figure={String(miembros.length)}
        figureLabel="Miembros disponibles"
      />

      <CapturaLote
        hoy={hoy}
        conceptos={CONCEPTOS}
        miembros={miembros.map(m => ({
          id: m.id, nombre: m.nombre, rol: m.rol as string,
          numero: m.numeroColegiado ?? m.numeroPerito ?? null, especialidad: m.especialidad,
        }))}
        corteMes={`/api/tesoreria/corte?desde=${mes.desde}&hasta=${mes.hasta}`}
      />

      <section className="card" style={{ marginTop: 22 }}>
        <div className="card-h" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <h2 style={{ margin: 0 }}>Últimas capturas</h2>
          <Link href="/tesorero/calendario" className="btn sm"><CalendarDays size={14} /> Ver calendario</Link>
        </div>
        <div className="table-wrap">
          <table className="xp-table">
            <thead><tr><th>Fecha</th><th>Miembro</th><th>Concepto</th><th>Tipo</th><th className="r">Importe</th></tr></thead>
            <tbody>
              {recientes.map(r => (
                <tr key={`${r.tipo}-${r.id}`}>
                  <td className="xp-num" style={{ whiteSpace: "nowrap" }}>{fechaCorta(ymd(r.cuando))}</td>
                  <td>{r.href ? <Link href={r.href}>{r.quien}</Link> : r.quien}</td>
                  <td style={{ color: "var(--muted)" }}>{r.concepto.split("\n")[0]}</td>
                  <td><span className={`chip nodot ${r.tipo === "Perito" ? "info" : r.detalle === "PAGADO" ? "ok" : "warn"}`}>{r.tipo === "Perito" ? `Perito · ${r.detalle}` : r.detalle}</span></td>
                  <td className="r xp-num"><b>{money(r.monto)}</b></td>
                </tr>
              ))}
              {!recientes.length && <tr><td colSpan={5}><div className="empty">Aún no hay capturas hechas desde esta pantalla.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
