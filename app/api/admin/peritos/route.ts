import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { actorActual, registrarCambio } from "@/lib/bitacora"
import { Rol, EstadoColegiado } from "@prisma/client"
import { seguro, respuestaDeError } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

async function _POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const body = await req.json()
  const { nombre, correo, password, numeroPerito, especialidad, ciudad, cedula, telefono, estado, alta, horasMeta } = body

  if (!nombre || !correo || !password) {
    return NextResponse.json({ error: "Nombre, correo y contraseña son obligatorios." }, { status: 400 })
  }
  if (password.length < 12) {
    return NextResponse.json({ error: "La contraseña debe tener al menos 12 caracteres." }, { status: 400 })
  }

  try {
    const exists = await prisma.usuario.findFirst({
      where: {
 OR: [
          { correo: correo.toLowerCase() },
          ...(numeroPerito ? [{ numeroPerito }] : []),
        ],
      },
    })
    if (exists) {
      return NextResponse.json({ error: "Ya existe un usuario con ese correo o número de perito." }, { status: 409 })
    }

    const hash = await bcrypt.hash(password, 12)
    const maxHoja = await prisma.usuario.aggregate({ where: { rol: "PERITO" }, _max: { numeroHoja: true } })
    const usuario = await prisma.usuario.create({
      data: {
        nombre,
        correo: correo.toLowerCase(),
        password: hash,
        rol: Rol.PERITO,
        numeroPerito: numeroPerito || null,
        especialidad: especialidad || null,
        ciudad: ciudad || null,
        cedula: cedula || null,
        telefono: telefono || null,
        estado: (estado as EstadoColegiado) ?? EstadoColegiado.VIGENTE,
        alta: alta ?? new Date().getFullYear(),
        horasMeta: horasMeta ?? 60,
        numeroHoja: (maxHoja._max.numeroHoja ?? 0) + 1,
      },
    })
    await registrarCambio(await actorActual(), { peritoId: usuario.id, entidad: "peritos", entidadId: usuario.id, accion: "CREAR", resumen: `Dio de alta al perito ${usuario.nombre}` })

    return NextResponse.json({ id: usuario.id, nombre: usuario.nombre }, { status: 201 })
  } catch (e) {
    return respuestaDeError(e, "admin/peritos", "Error al crear el perito")
  }
}

export const POST = seguro(_POST, "admin/peritos")
