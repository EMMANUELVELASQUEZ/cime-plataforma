import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { seguro } from "@/lib/apiSeguro"

async function requireAdmin() {
  const session = await auth()
  return session && (session.user as any)?.role === "ADMIN" ? session : null
}

async function _POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const { titulo, codigo, area, modalidad, horas, precio, cupo, fechaInicio, fechaFin, instructor, lugar, tipo } = await req.json()
  if (!titulo || !codigo || !fechaInicio) return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 })
  try {
    const curso = await prisma.curso.create({
      data: {
        titulo,
        codigo,
        area: area ?? "ELE",
        modalidad: modalidad ?? "Presencial",
        lugar: lugar ?? "",
        horas: Number(horas) || 8,
        precio: Number(precio) || 0,
        cupo: Number(cupo) || 20,
        fechaInicio: new Date(fechaInicio),
        fechaFin: fechaFin ? new Date(fechaFin) : new Date(fechaInicio),
        instructor: instructor ?? "",
        estado: "ABIERTO",
        tipo: tipo === "AULA" ? "AULA" : "AUTOGESTIONADO",
      },
    })
    return NextResponse.json(curso, { status: 201 })
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: `Ya existe un curso con el código «${codigo}».` }, { status: 409 })
    return NextResponse.json({ error: "Error al crear curso" }, { status: 500 })
  }
}

export const POST = seguro(_POST, "admin/cursos")
