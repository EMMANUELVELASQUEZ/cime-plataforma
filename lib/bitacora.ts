import { prisma } from "@/lib/prisma"

/**
 * Historial de cambios de Tesorería y Administración sobre los expedientes de peritos.
 * Cada registro guarda quién, cuándo, qué se cambió y el valor anterior → nuevo.
 * Nunca debe impedir el guardado: si el registro falla, se informa en el log y se sigue.
 */

export type Actor = { id: string | null; nombre: string }

export type Cambio = {
  peritoId?: string | null
  entidad: string
  entidadId?: string | null
  accion: "CREAR" | "EDITAR" | "BORRAR"
  campo?: string | null
  antes?: unknown
  despues?: unknown
  resumen: string
}

/** Valor legible para el historial (números con 2 decimales, Sí/No, vacío como «—»). */
export function legible(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null
  if (typeof v === "boolean") return v ? "Sí" : "No"
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === "object") return JSON.stringify(v).slice(0, 1000)
  return String(v).slice(0, 1000)
}

export async function registrarCambios(actor: Actor, cambios: Cambio[]) {
  if (!cambios.length) return
  try {
    await prisma.bitacoraCambio.createMany({
      data: cambios.map(c => ({
        actorId: actor.id, actorNombre: actor.nombre,
        peritoId: c.peritoId ?? null, entidad: c.entidad, entidadId: c.entidadId ?? null,
        accion: c.accion, campo: c.campo ?? null,
        antes: legible(c.antes), despues: legible(c.despues),
        resumen: c.resumen.slice(0, 500),
      })),
    })
  } catch (e) {
    console.error("[bitacora] no se pudo registrar el cambio", e)
  }
}

export const registrarCambio = (actor: Actor, c: Cambio) => registrarCambios(actor, [c])

/** Quién hace el cambio (sesión actual). */
export async function actorActual(): Promise<Actor> {
  const { auth } = await import("@/lib/auth")
  const s = await auth()
  const u = s?.user as any
  if (!u?.id) return { id: null, nombre: "Sistema" }
  const dbu = await prisma.usuario.findUnique({ where: { id: u.id }, select: { nombre: true } })
  return { id: u.id, nombre: dbu?.nombre ?? u.name ?? "Usuario" }
}

/** Un cambio por cada campo que realmente cambió entre `antes` y `despues`. */
export function diferencias(
  base: Omit<Cambio, "accion" | "campo" | "antes" | "despues" | "resumen"> & { titulo: string },
  antes: Record<string, unknown>, despues: Record<string, unknown>, etiquetas: Record<string, string>,
): Cambio[] {
  const out: Cambio[] = []
  for (const [k, label] of Object.entries(etiquetas)) {
    if (!(k in despues)) continue
    const a = legible(antes[k]), d = legible(despues[k])
    if (a === d) continue
    out.push({ ...base, accion: "EDITAR", campo: label, antes: antes[k], despues: despues[k], resumen: `${base.titulo}: ${label} ${a ?? "—"} → ${d ?? "—"}` })
  }
  return out
}
