import { prisma } from "@/lib/prisma"

/* Utilidades de tesorería: fechas en hora de México, cortes por periodo y calendario.
   México centro no tiene horario de verano desde 2022 → offset fijo -06:00. */

export const TZ = "America/Mexico_City"
const OFFSET = "-06:00"

export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
export const MESES_CORTOS = ["Ene.", "Feb.", "Mar.", "Abr.", "May.", "Jun.", "Jul.", "Ago.", "Sep.", "Oct.", "Nov.", "Dic."]

/** Date → «YYYY-MM-DD» en hora de México. */
export const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ })

/** «YYYY-MM-DD» → instante de las 00:00 de ese día en México. */
export const inicioDia = (s: string) => new Date(`${s}T00:00:00${OFFSET}`)

/** «YYYY-MM-DD» → mediodía en México (para guardar fechas sin que cambie el día). */
export const mediodia = (s: string) => new Date(`${s}T12:00:00${OFFSET}`)

export const esYmd = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(inicioDia(s).getTime())

/** Suma días a «YYYY-MM-DD». */
export function sumarDias(s: string, n: number) {
  const [y, m, d] = s.split("-").map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

/** Primer y último día del mes «YYYY-MM». */
export function limitesMes(mes: string) {
  const [y, m] = mes.split("-").map(Number)
  const desde = `${y}-${String(m).padStart(2, "0")}-01`
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { desde, hasta: `${y}-${String(m).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}` }
}

export const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

export const fechaLarga = (s: string) =>
  mediodia(s).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ })

export const fechaCorta = (s: string) =>
  mediodia(s).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ })

/** Conceptos frecuentes para la captura (se pueden escribir otros). */
export const CONCEPTOS = [
  "Cuota anual de colegiado",
  "Inscripción de colegiado",
  "Refrendo de perito",
  "Registro de perito",
  "Curso de actualización",
  "Diplomado",
  "Certificación",
  "Constancia",
  "Credencial",
  "Evento / desayuno",
  "Donativo",
]

/**
 * Datos de un corte de tesorería entre dos fechas (inclusive), en hora de México:
 * - pagos de colegiados/peritos registrados en el periodo (por fecha de pago)
 * - vencimientos de pagos pendientes/vencidos dentro del periodo
 * - movimientos de peritos del libro (por año/mes)
 * - eventos del calendario institucional
 */
export async function cargarCorte(desde: string, hasta: string) {
  const gte = inicioDia(desde), lt = inicioDia(sumarDias(hasta, 1))
  const [y1, m1] = desde.split("-").map(Number)
  const [y2, m2] = hasta.split("-").map(Number)
  const k1 = y1 * 12 + m1, k2 = y2 * 12 + m2

  const [pagos, vencimientos, movsRaw, eventos] = await Promise.all([
    prisma.pago.findMany({
      where: { createdAt: { gte, lt }, estado: { not: "CANCELADO" } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, folio: true, concepto: true, monto: true, estado: true, vencimiento: true, createdAt: true,
        usuario: { select: { id: true, nombre: true, numeroColegiado: true, numeroPerito: true, rol: true } },
      },
    }),
    prisma.pago.findMany({
      where: { vencimiento: { gte, lt }, estado: { in: ["PENDIENTE", "VENCIDO"] } },
      orderBy: { vencimiento: "asc" },
      select: {
        id: true, folio: true, concepto: true, monto: true, estado: true, vencimiento: true, createdAt: true,
        usuario: { select: { id: true, nombre: true, numeroColegiado: true, numeroPerito: true, rol: true } },
      },
    }),
    prisma.movimientoPerito.findMany({
      where: { anio: { gte: y1, lte: y2 } },
      orderBy: [{ anio: "asc" }, { mes: "asc" }, { orden: "asc" }],
      include: { usuario: { select: { id: true, nombre: true, numeroPerito: true } } },
    }),
    prisma.evento.findMany({ where: { fecha: { gte, lt } }, orderBy: { fecha: "asc" } }),
  ])

  // Movimientos sin mes cuentan solo si el periodo abarca el año completo.
  const movimientos = movsRaw.filter(m => {
    if (m.mes) { const k = m.anio * 12 + m.mes; return k >= k1 && k <= k2 }
    return k1 <= m.anio * 12 + 1 && k2 >= m.anio * 12 + 12
  })

  const cobrado = pagos.filter(p => p.estado === "PAGADO")
  const sum = (xs: { monto: number }[]) => xs.reduce((s, x) => s + x.monto, 0)
  const movsSuman = movimientos.filter(m => m.contabilizar)
  const totPeritos = movsSuman.reduce((s, m) => s + (m.total ?? 0), 0)

  return {
    desde, hasta, pagos, vencimientos, movimientos, eventos,
    totales: {
      cobrado: sum(cobrado),
      operacionesCobradas: cobrado.length,
      pendiente: sum(pagos.filter(p => p.estado === "PENDIENTE")),
      vencido: sum(pagos.filter(p => p.estado === "VENCIDO")),
      porVencer: sum(vencimientos),
      peritos: totPeritos,
      movimientosPeritos: movsSuman.length,
      ingresos: sum(cobrado) + totPeritos,
    },
  }
}

export type Corte = Awaited<ReturnType<typeof cargarCorte>>
