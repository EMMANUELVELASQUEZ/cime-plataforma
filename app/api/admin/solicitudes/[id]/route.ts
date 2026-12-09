import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

const ESTADOS_VALIDOS = ["PENDIENTE", "CONTACTADO", "ACTIVO", "RECHAZADO"]

async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  try {
    const body = await req.json()
    const { estado, notas } = body
    if (estado && !ESTADOS_VALIDOS.includes(estado))
      return NextResponse.json({ error: "Estado inválido" }, { status: 400 })
    const solicitud = await prisma.solicitudPlan.update({
      where: { id: params.id },
      data: {
        ...(estado !== undefined && { estado }),
        ...(notas  !== undefined && { notas }),
      },
      include: {
        usuario: { select: { nombre: true, numeroColegiado: true } },
        plan:    { select: { nombre: true } },
      },
    })
    return NextResponse.json(solicitud)
  } catch (e) {
    return respuestaDeError(e, "admin/solicitudes/[id]", "Error al actualizar solicitud")
  }
}

export const PATCH = seguro(_PATCH, "admin/solicitudes/[id]")
