import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

/**
 * GET /api/tesoreria/peritos/bitacora?perito=ID&entidad=pagos,facturas&antes=ISO&limite=50
 * Historial de cambios (más recientes primero). Solo ADMIN y CONTADOR_TESORERO.
 */
export async function GET(req: Request) {
  const s = await auth()
  const role = (s?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const u = new URL(req.url)
  const perito = u.searchParams.get("perito")
  const antes = u.searchParams.get("antes")
  const limite = Math.min(100, Math.max(10, Number(u.searchParams.get("limite")) || 50))
  const fecha = antes && !Number.isNaN(Date.parse(antes)) ? new Date(antes) : null
  const entidades = (u.searchParams.get("entidad") ?? "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 10)

  const items = await prisma.bitacoraCambio.findMany({
    where: { ...(perito ? { peritoId: perito } : {}), ...(fecha ? { createdAt: { lt: fecha } } : {}), ...(entidades.length ? { entidad: { in: entidades } } : {}) },
    orderBy: { createdAt: "desc" },
    take: limite + 1,
    select: { id: true, actorNombre: true, peritoId: true, entidad: true, accion: true, campo: true, antes: true, despues: true, resumen: true, createdAt: true },
  })
  const mas = items.length > limite
  const lista = items.slice(0, limite)
  return NextResponse.json({ items: lista, siguiente: mas ? lista[lista.length - 1].createdAt.toISOString() : null })
}
