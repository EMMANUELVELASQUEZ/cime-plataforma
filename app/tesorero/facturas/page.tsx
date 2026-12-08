import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Receipt } from "lucide-react"
import { TesHero } from "@/components/tesoreria/TesUI"
import { SELECT_FACTURA, filaFactura } from "@/lib/librosServer"
import { claveMiembro } from "@/lib/libros"
import { ymd } from "@/lib/tesoreria"
import LibroFacturas, { type DatosFiscales, type PagoFacturable } from "./LibroFacturas"

export const dynamic = "force-dynamic"

const fmt = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)

export default async function FacturasTesoreriaPage({ searchParams }: { searchParams: { anio?: string; pago?: string; factura?: string } }) {
  const role = ((await auth())?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const anios = (await prisma.$queryRaw<{ a: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "fechaEmision" AT TIME ZONE 'America/Mexico_City')::int AS a FROM "Factura" ORDER BY a DESC`).map(r => r.a)
  const pedido = Number(searchParams.anio)
  const anio = pedido >= 2000 && pedido <= 2100 ? pedido : null
  const where = anio ? { fechaEmision: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}

  const [facturas, pagos, miembros, previas] = await Promise.all([
    prisma.factura.findMany({ where, orderBy: [{ fechaEmision: "desc" }, { serie: "asc" }, { folio: "desc" }], select: SELECT_FACTURA }),
    // Pagos que se pueden ligar: todos los no cancelados (los ya facturados se marcan)
    prisma.pago.findMany({
      where: { estado: { not: "CANCELADO" } }, orderBy: { createdAt: "desc" }, take: 1500,
      select: {
        id: true, folio: true, concepto: true, monto: true, estado: true, createdAt: true, usuarioId: true,
        usuario: { select: { nombre: true, rol: true, numeroColegiado: true, numeroPerito: true, numeroHoja: true } },
        facturas: { where: { estado: { not: "CANCELADA" } }, select: { id: true } },
      },
    }),
    prisma.usuario.findMany({
      where: { rol: { in: ["COLEGIADO", "PERITO"] } }, orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, rol: true, numeroColegiado: true, numeroPerito: true, numeroHoja: true },
    }),
    // Datos fiscales de la última factura de cada miembro, para sugerirlos en la siguiente
    prisma.factura.findMany({
      where: { usuarioId: { not: null } }, orderBy: { createdAt: "desc" }, distinct: ["usuarioId"],
      select: { usuarioId: true, rfc: true, razonSocial: true, regimen: true, codigoPostal: true, usoCfdi: true },
    }),
  ])

  const filas = facturas.map(filaFactura)
  const vigentes = filas.filter(f => f.estado === "EMITIDA")
  const pagosOpc: PagoFacturable[] = pagos.map(p => ({
    id: p.id, folio: p.folio, concepto: p.concepto, monto: p.monto, estado: p.estado, fecha: ymd(p.createdAt),
    usuarioId: p.usuarioId, miembro: p.usuario.nombre, clave: claveMiembro(p.usuario), facturado: p.facturas.length > 0,
  }))
  const fiscales: Record<string, DatosFiscales> = Object.fromEntries(previas.map(f => [f.usuarioId!, { rfc: f.rfc, razonSocial: f.razonSocial, regimen: f.regimen, codigoPostal: f.codigoPostal, usoCfdi: f.usoCfdi }]))

  return (
    <>
      <TesHero
        eyebrow="Tesorería · Facturación"
        title="Libro de"
        highlight="facturas"
        sub={`${filas.length} factura${filas.length !== 1 ? "s" : ""}${anio ? ` en ${anio}` : ""} · ${vigentes.length} emitidas · sube el XML del SAT y la fila se llena sola`}
        icon={<Receipt size={26} strokeWidth={1.6} />}
        figure={fmt(vigentes.reduce((s, f) => s + f.total, 0))}
        figureLabel={anio ? `Facturado ${anio}` : "Total facturado (emitidas)"}
      />
      <LibroFacturas
        key={anio ?? "todos"}
        filas={filas}
        pagos={pagosOpc}
        miembros={miembros.map(m => ({ id: m.id, nombre: m.nombre, clave: claveMiembro(m) }))}
        fiscales={fiscales}
        anio={anio}
        anios={anios}
        pagoInicial={pagosOpc.some(p => p.id === searchParams.pago) ? searchParams.pago! : null}
        facturaInicial={searchParams.factura ?? null}
      />
    </>
  )
}
