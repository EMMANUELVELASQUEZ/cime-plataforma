import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO } from "@/lib/peritosExcel"

/**
 * Años y ciclos dinámicos: nada queda amarrado a 2025, 2026 o 2027.
 * - Ejercicios: los años que tengan movimientos o adeudos registrados.
 * - Ciclos de refrendo: los que tengan pericias o validaciones, más el configurado.
 */

/** Ciclos de refrendo con datos (ascendente). El vigente es el más reciente. */
export async function ciclosRefrendo() {
  const [ev, va] = await Promise.all([
    prisma.evaluacionPerito.findMany({ distinct: ["ciclo"], select: { ciclo: true } }),
    prisma.validacionPerito.findMany({ distinct: ["ciclo"], select: { ciclo: true } }),
  ])
  const set = new Set<number>([CICLO_REFRENDO, ...ev.map(e => e.ciclo), ...va.map(v => v.ciclo)])
  const ciclos = Array.from(set).sort((a, b) => a - b)
  return { ciclos, vigente: ciclos[ciclos.length - 1] }
}

/** Valida el ciclo pedido en la URL; si no es válido, usa el vigente. */
export function elegirCiclo(pedido: unknown, ciclos: number[], vigente: number) {
  const n = Number(pedido)
  if (!Number.isInteger(n) || n < 2000 || n > 2100) return vigente
  return n
}

/** Años con inversión, ordenados; para columnas del concentrado. */
export function ejerciciosDe(listas: { anio: number }[][]) {
  const s = new Set<number>()
  for (const l of listas) for (const x of l) s.add(x.anio)
  return Array.from(s).sort((a, b) => a - b)
}

/**
 * Columnas de inversión a mostrar: los últimos `max` ejercicios por separado
 * y, si hay más, una columna «anteriores» con la suma del resto.
 */
export function columnasEjercicio(anios: number[], max = 3) {
  const visibles = anios.slice(-max)
  const anteriores = anios.slice(0, Math.max(0, anios.length - max))
  return { visibles, anteriores }
}
