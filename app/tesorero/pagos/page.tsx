import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { CreditCard } from "lucide-react"
import { TesHero } from "@/components/tesoreria/TesUI"
import ComprobantesPorRevisar, { type EnvioPorRevisar } from "@/components/tesoreria/ComprobantesPorRevisar"
import { parseComprobante } from "@/lib/comprobantes"
import { SELECT_PAGO, filaPago, infoComprobantes } from "@/lib/librosServer"
import { claveMiembro } from "@/lib/libros"
import LibroPagos from "./LibroPagos"
import { CONCEPTOS } from "@/lib/tesoreria"

export const dynamic = "force-dynamic"

/** Más pagos que esto → se carga un año a la vez para que la hoja siga siendo ágil. */
const LIMITE_TODO = 3000

function fmt(n: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default async function PagosTesoreronPage({ searchParams }: { searchParams: { anio?: string; q?: string; estado?: string } }) {
  const role = ((await auth())?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const total = await prisma.pago.count()
  const anios = (await prisma.$queryRaw<{ a: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "createdAt" AT TIME ZONE 'America/Mexico_City')::int AS a FROM "Pago" ORDER BY a DESC`).map(r => r.a)
  const hoy = Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4))
  const pedido = Number(searchParams.anio)
  const anio: number | null = pedido >= 2000 && pedido <= 2100 ? pedido : searchParams.anio === "todos" || total <= LIMITE_TODO ? null : (anios[0] ?? hoy)
  const where = anio ? { createdAt: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}

  const [pagos, miembros] = await Promise.all([
    prisma.pago.findMany({ where, orderBy: [{ createdAt: "desc" }, { folio: "desc" }], select: SELECT_PAGO }),
    prisma.usuario.findMany({
      where: { rol: { in: ["COLEGIADO", "PERITO"] } }, orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, rol: true, numeroColegiado: true, numeroPerito: true, numeroHoja: true, estado: true },
    }),
  ])
  const comp = await infoComprobantes(pagos.map(p => p.id))
  const filas = pagos.map(p => filaPago(p, comp.get(p.id)))

  // Comprobantes enviados por colegiados que esperan revisión, agrupados por envío (acuse)
  const conComprobante = await prisma.pago.findMany({
    where: { estado: { in: ["PENDIENTE", "VENCIDO"] }, comprobante: { contains: '"EN_REVISION"' } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, folio: true, concepto: true, monto: true, comprobante: true,
      usuario: { select: { nombre: true, numeroColegiado: true, numeroPerito: true } },
    },
  })
  const envios = new Map<string, EnvioPorRevisar>()
  for (const p of conComprobante) {
    const c = parseComprobante(p.comprobante)
    if (!c?.envio || c.revision?.estado !== "EN_REVISION") continue
    const clave = p.usuario.numeroColegiado ? `CIME-VER-${p.usuario.numeroColegiado}` : p.usuario.numeroPerito ? `CIME-PER-${p.usuario.numeroPerito}` : "—"
    const e = envios.get(c.envio.acuse) ?? {
      acuse: c.envio.acuse, enviadoAt: c.envio.enviadoAt, fechaPago: c.envio.fechaPago, metodo: c.envio.metodo,
      referenciaBancaria: c.envio.referenciaBancaria, nota: c.envio.nota, archivo: c.nombre,
      miembro: p.usuario.nombre, clave, pagos: [],
    }
    e.pagos.push({ id: p.id, folio: p.folio, concepto: p.concepto, monto: p.monto })
    envios.set(c.envio.acuse, e)
  }
  const porRevisar = Array.from(envios.values()).sort((a, b) => a.enviadoAt.localeCompare(b.enviadoAt))

  const suma = filas.filter(f => f.estado !== "CANCELADO").reduce((a, f) => a + f.monto, 0)

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Pagos"
        title="Libro de"
        highlight="pagos"
        sub={`${filas.length} pago${filas.length !== 1 ? "s" : ""}${anio ? ` en ${anio}` : " registrados"} · edita como en Excel: cada cambio se guarda al instante`}
        icon={<CreditCard size={26} strokeWidth={1.6} />}
        figure={fmt(suma)}
        figureLabel={anio ? `Total ${anio} (sin cancelados)` : "Total registrado (sin cancelados)"}
      />
      <ComprobantesPorRevisar envios={porRevisar} />
      <LibroPagos
        key={anio ?? "todos"}
        filas={filas}
        miembros={miembros.map(m => ({ id: m.id, nombre: m.nombre, clave: claveMiembro(m), tipo: m.rol === "PERITO" ? "Perito" : "Colegiado", suspendido: m.estado === "SUSPENDIDO" }))}
        anio={anio}
        anios={anios}
        cargaPorAnio={total > LIMITE_TODO}
        busquedaInicial={searchParams.q ?? ""}
        estadoInicial={searchParams.estado ?? ""}
        conceptos={CONCEPTOS}
      />
    </>
  )
}
