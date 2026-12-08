import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO, inversion } from "@/lib/peritosExcel"
import { etiquetaHoja } from "@/lib/hojaPeritos"

/**
 * Expediente financiero y de formación de los peritos, con totales ya calculados.
 * La inversión se agrupa por cualquier año registrado (porEjercicio); las pericias y la
 * validación son las del ciclo de refrendo indicado.
 */
export async function cargarExpedientes(ids?: string[], ciclo: number = CICLO_REFRENDO) {
  const peritos = await prisma.usuario.findMany({
    where: { rol: "PERITO", ...(ids ? { id: { in: ids } } : {}) },
    select: {
      id: true, nombre: true, numeroPerito: true, numeroHoja: true, especialidad: true, estado: true, correo: true, telefono: true,
      pagosCurso: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      movimientosPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      formacionPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      evaluacionesPerito: { where: { ciclo }, orderBy: [{ numero: "asc" }, { claveRegistro: "asc" }] },
      validacionesPerito: { where: { ciclo } },
    },
    orderBy: [{ numeroHoja: "asc" }, { nombre: "asc" }],
  })

  return peritos.map(p => {
    const movs = p.movimientosPerito
    const analisis = p.pagosCurso
    const esperado = analisis.reduce((s, a) => s + a.monto, 0)
    const registrado = analisis.reduce((s, a) => s + a.pagado, 0)
    const saldo = analisis.reduce((s, a) => s + Math.max(0, a.saldo), 0)
    const pendientes = analisis.filter(a => a.saldo > 0).length
    const porEjercicio: Record<number, number> = {}
    for (const m of movs) if (m.contabilizar) porEjercicio[m.anio] = (porEjercicio[m.anio] ?? 0) + (m.total ?? 0)
    const val = p.validacionesPerito[0] ?? null
    const situacion: Situacion =
      !analisis.length && !movs.length ? "SIN_REGISTROS"
      : saldo <= 0 ? "AL_DIA"
      : saldo <= esperado * 0.25 ? "SALDO_MENOR" : "CON_SALDO"
    return {
      id: p.id, hoja: etiquetaHoja(p.numeroHoja), numeroHoja: p.numeroHoja,
      nombre: p.nombre, numeroPerito: p.numeroPerito, especialidad: p.especialidad, estado: p.estado as string,
      correo: p.correo, telefono: p.telefono,
      porEjercicio, acumulado: inversion(movs),
      movimientosConImporte: movs.filter(m => m.total !== null).length,
      esperado, registrado, saldo, pendientes, situacion,
      porAnio: Array.from(new Set(analisis.map(a => a.anio))).sort().map(anio => {
        const f = analisis.filter(a => a.anio === anio)
        return { anio, esperado: f.reduce((s, a) => s + a.monto, 0), registrado: f.reduce((s, a) => s + a.pagado, 0), saldo: f.reduce((s, a) => s + Math.max(0, a.saldo), 0) }
      }),
      movimientos: movs, analisis, cursos: p.formacionPerito, evaluaciones: p.evaluacionesPerito,
      validacion: val,
    }
  })
}

/** Inversión de un año (0 si no hay movimientos contabilizados). */
export const invDe = (p: { porEjercicio: Record<number, number> }, anio: number) => p.porEjercicio[anio] ?? 0

/** Años con inversión en un conjunto de expedientes (ascendente). */
export const aniosInversion = (exp: { porEjercicio: Record<number, number> }[]) =>
  Array.from(new Set(exp.flatMap(p => Object.keys(p.porEjercicio).map(Number)))).sort((a, b) => a - b)

/** Los últimos `n` ejercicios con inversión de un perito (o el año en curso si no tiene). */
export function ultimosEjercicios(p: { porEjercicio: Record<number, number> }, n = 2) {
  const a = Object.keys(p.porEjercicio).map(Number).sort((x, y) => x - y).slice(-n)
  return a.length ? a : [Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).slice(0, 4))]
}

/** «2025–2026» a partir de los años de los cursos. */
export function rangoAnios(xs: { anio: number }[]) {
  const a = Array.from(new Set(xs.map(x => x.anio))).sort((x, y) => x - y)
  return !a.length ? "" : a.length === 1 ? String(a[0]) : `${a[0]}–${a[a.length - 1]}`
}

export type Situacion = "AL_DIA" | "SALDO_MENOR" | "CON_SALDO" | "SIN_REGISTROS"
export type Expediente = Awaited<ReturnType<typeof cargarExpedientes>>[number]

export const SITUACION: Record<Situacion, { label: string; tone: "ok" | "warn" | "bad" | "mute" }> = {
  AL_DIA:        { label: "Al día",        tone: "ok" },
  SALDO_MENOR:   { label: "Saldo menor",   tone: "warn" },
  CON_SALDO:     { label: "Con saldo",     tone: "bad" },
  SIN_REGISTROS: { label: "Sin registros", tone: "mute" },
}

export async function cargarCoordinadores() {
  return prisma.coordinadorPericia.findMany({ orderBy: { numero: "asc" } })
}

/** «PI-01-2026-03» → «PI-01» */
export const claveBase = (clave: string | null) => clave?.replace(/-\d{4}-\d+$/, "") ?? "—"
