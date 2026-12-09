import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { EstadoColegiado } from "@prisma/client"
import { actorActual, registrarCambio, registrarCambios, diferencias } from "@/lib/bitacora"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

async function _PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const body = await req.json()
  const { password, ...rest } = body

  const updateData: Record<string, unknown> = {
    nombre:      rest.nombre,
    correo:      rest.correo?.toLowerCase(),
    numeroPerito: rest.numeroPerito || null,
    especialidad: rest.especialidad || null,
    ciudad:       rest.ciudad || null,
    cedula:       rest.cedula || null,
    telefono:     rest.telefono || null,
    estado:       (rest.estado as EstadoColegiado),
    alta:         rest.alta,
    horas:        rest.horas,
    horasMeta:    rest.horasMeta,
    vigencia:     rest.vigencia || null,
  }

  if (password && password.length >= 12) {
    updateData.password = await bcrypt.hash(password, 12)
  }

  try {
    const antes = await prisma.usuario.findUnique({ where: { id: params.id } })
    const usuario = await prisma.usuario.update({
      where: { id: params.id },
      data: updateData,
    })
    if (antes?.rol === "PERITO") await registrarCambios(await actorActual(), diferencias(
      { peritoId: usuario.id, entidad: "peritos", entidadId: usuario.id, titulo: `Datos del perito · ${usuario.nombre}` },
      antes as any, usuario as any,
      { nombre: "Nombre", correo: "Correo", numeroPerito: "No. perito", especialidad: "Especialidad", ciudad: "Ciudad", cedula: "Cédula", telefono: "Teléfono", estado: "Estado" },
    ))
    return NextResponse.json({ id: usuario.id })
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Ese correo o número ya pertenece a otra cuenta." }, { status: 409 })
    return respuestaDeError(e, "admin/peritos/[id]", "Error al actualizar.")
  }
}

async function _DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  try {
    const u = await prisma.usuario.delete({ where: { id: params.id } })
    if (u.rol === "PERITO") await registrarCambio(await actorActual(), { entidad: "peritos", entidadId: u.id, accion: "BORRAR", resumen: `Eliminó la cuenta del perito ${u.nombre} (y su expediente)` })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return respuestaDeError(e, "admin/peritos/[id]", "Error al eliminar.")
  }
}

export const PATCH = seguro(_PATCH, "admin/peritos/[id]")
export const DELETE = seguro(_DELETE, "admin/peritos/[id]")
