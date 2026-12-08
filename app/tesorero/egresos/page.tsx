import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Wallet } from "lucide-react"
import { TesHero } from "@/components/tesoreria/TesUI"
import { SELECT_EGRESO, filaEgreso } from "@/lib/egresosServer"
import { flujoPorMes, ymd } from "@/lib/tesoreria"
import LibroEgresos from "./LibroEgresos"

export const dynamic = "force-dynamic"

const fmt = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)

export default async function EgresosTesoreriaPage({ searchParams }: { searchParams: { anio?: string } }) {
  const role = ((await auth())?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const anios = (await prisma.$queryRaw<{ a: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "fecha" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Mexico_City')::int AS a FROM "Egreso" ORDER BY a DESC`).map(r => r.a)
  // Por omisión, el ejercicio en curso (el balance compara el mismo periodo); «?anio=todos» muestra todo
  const anioHoy = Number(ymd(new Date()).slice(0, 4))
  if (!anios.includes(anioHoy)) anios.unshift(anioHoy)
  const pedido = searchParams.anio === "todos" ? null : Number(searchParams.anio || anioHoy)
  const anio = pedido && pedido >= 2000 && pedido <= 2100 ? pedido : null
  const where = anio ? { fecha: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}

  const [egresos, provs, flujo] = await Promise.all([
    prisma.egreso.findMany({ where, orderBy: [{ fecha: "desc" }, { createdAt: "desc" }], select: SELECT_EGRESO }),
    // Proveedores conocidos con su RFC y su categoría más reciente (para autocompletar)
    prisma.egreso.findMany({ orderBy: { createdAt: "desc" }, distinct: ["proveedor"], take: 500, select: { proveedor: true, rfc: true, categoria: true } }),
    flujoPorMes(anio),
  ])
  const filas = egresos.map(filaEgreso)
  const gastado = filas.filter(f => f.estado === "PAGADO").reduce((s, f) => s + f.total, 0)

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Egresos"
        title="Libro de"
        highlight="egresos"
        sub={`${filas.length} gasto${filas.length !== 1 ? "s" : ""}${anio ? ` en ${anio}` : ""} · sube el XML del proveedor y la fila se llena sola`}
        icon={<Wallet size={26} strokeWidth={1.6} />}
        figure={fmt(gastado)}
        figureLabel={anio ? `Gastado ${anio}` : "Total gastado (pagados)"}
      />
      <LibroEgresos key={anio ?? "todos"} filas={filas} proveedores={provs} ingresos={flujo.ingresos} anio={anio} anios={anios} />
    </>
  )
}
