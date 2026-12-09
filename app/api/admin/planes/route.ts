import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

async function _GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const planes = await prisma.planPago.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { solicitudes: true } } },
    })
    return NextResponse.json(planes)
  } catch (e) {
    return respuestaDeError(e, "admin/planes", "Error al obtener planes")
  }
}

async function _POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const body = await req.json()
    const { nombre, descripcion, monto, iva, tipo } = body
    if (!nombre || monto == null)
      return NextResponse.json({ error: "Nombre y monto son obligatorios" }, { status: 400 })
    const plan = await prisma.planPago.create({
      data: {
        nombre,
        descripcion: descripcion ?? null,
        monto: Number(monto),
        iva: Boolean(iva),
        tipo: tipo ?? "OTRO",
      },
    })
    return NextResponse.json(plan, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/planes", "Error al crear plan")
  }
}

export const GET = seguro(_GET, "admin/planes")
export const POST = seguro(_POST, "admin/planes")
