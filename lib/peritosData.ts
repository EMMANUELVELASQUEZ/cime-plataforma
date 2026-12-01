import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO, inversion } from "@/lib/peritosExcel"

/** Expediente financiero y de formación de los peritos, con totales ya calculados. */
export async function cargarExpedientes(ids?: string[]) {
  const peritos = await prisma.usuario.findMany({
    where: { rol: "PERITO", ...(ids ? { id: { in: ids } } : {}) },
    select: {
      id: true, nombre: true, numeroPerito: true, especialidad: true, estado: true, correo: true, telefono: true,
      pagosCurso: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      movimientosPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      formacionPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      evaluacionesPerito: { where: { ciclo: CICLO_REFRENDO }, orderBy: [{ numero: "asc" }, { claveRegistro: "asc" }] },
      validacionesPerito: { where: { ciclo: CICLO_REFRENDO } },
    },
    orderBy: { nombre: "asc" },
  })

  return peritos.map((p, i) => {
    const movs = p.movimientosPerito
    const analisis = p.pagosCurso
    const esperado = analisis.reduce((s, a) => s + a.monto, 0)
    const registrado = analisis.reduce((s, a) => s + a.pagado, 0)
    const saldo = analisis.reduce((s, a) => s + Math.max(0, a.saldo), 0)
    const pendientes = analisis.filter(a => a.saldo > 0).length
    const inv2025 = inversion(movs, 2025)
    const inv2026 = inversion(movs, 2026)
    const val = p.validacionesPerito[0] ?? null
    const situacion: Situacion =
      !analisis.length && !movs.length ? "SIN_REGISTROS"
      : saldo <= 0 ? "AL_DIA"
      : saldo <= esperado * 0.25 ? "SALDO_MENOR" : "CON_SALDO"
    return {
      id: p.id, hoja: `PERITO ${String(i + 1).padStart(2, "0")}`,
      nombre: p.nombre, numeroPerito: p.numeroPerito, especialidad: p.especialidad, estado: p.estado as string,
      correo: p.correo, telefono: p.telefono,
      inv2025, inv2026, acumulado: inversion(movs),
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
