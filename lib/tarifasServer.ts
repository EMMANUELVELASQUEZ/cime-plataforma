import { desgloseIva } from "@/lib/iva"
import { TIPOS_PLAN, redondear } from "@/lib/libros"

export const SELECT_TARIFA = {
  id: true, nombre: true, tipo: true, descripcion: true, monto: true, iva: true, activo: true, updatedAt: true,
  _count: { select: { solicitudes: true } },
} as const

export function filaTarifa(p: any) {
  return {
    id: p.id, nombre: p.nombre, tipo: p.tipo, descripcion: p.descripcion, monto: p.monto, iva: p.iva, activo: p.activo,
    total: desgloseIva(p.monto, p.iva).total, solicitudes: p._count?.solicitudes ?? 0,
    actualizado: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
  }
}
export type FilaTarifa = ReturnType<typeof filaTarifa>

export function validarTarifa(b: any): { data: any } | { error: string } {
  const nombre = String(b.nombre ?? "").trim().replace(/\s+/g, " ").slice(0, 160)
  if (nombre.length < 3) return { error: "Escribe el nombre del plan." }
  const monto = Number(String(b.monto ?? "").replace(/[$,\s]/g, ""))
  if (!Number.isFinite(monto) || monto <= 0) return { error: "El precio debe ser mayor a cero." }
  return {
    data: {
      nombre, tipo: (TIPOS_PLAN as readonly string[]).includes(b.tipo) ? b.tipo : "OTRO",
      descripcion: String(b.descripcion ?? "").trim().slice(0, 600) || null,
      monto: redondear(monto), iva: !!b.iva, activo: b.activo === undefined ? true : !!b.activo,
    },
  }
}
