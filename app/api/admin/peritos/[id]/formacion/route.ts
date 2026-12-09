import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { actorActual, registrarCambio } from "@/lib/bitacora"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"

async function checkAdmin() {
  const session = await auth()
  if (!session || (session.user as any)?.role !== "ADMIN") return null
  return session
}

async function _GET(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!await checkAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  const items = await prisma.formacionPerito.findMany({
    where: { usuarioId: params.id },
    orderBy: [{ anio: "asc" }, { orden: "asc" }, { createdAt: "asc" }],
  })
  return NextResponse.json(items)
}

async function _POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await checkAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  const { anio, mes, nombre, estado, orden } = await req.json()
  if (!nombre || !anio) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 })
  const item = await prisma.formacionPerito.create({
    data: {
      usuarioId: params.id,
      anio: Number(anio),
      mes: mes || null,
      nombre,
      estado: estado || "REGISTRADO",
      orden: Number(orden) || 0,
    },
  })
  await registrarCambio(await actorActual(), { peritoId: params.id, entidad: "cursos", entidadId: item.id, accion: "CREAR", resumen: `Agregó el curso «${item.nombre}» (${item.anio})` })
  return NextResponse.json(item, { status: 201 })
}

async function _DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!await checkAdmin()) return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  const { id } = await req.json().catch(() => ({}))
  // Solo se borra si el curso pertenece a este perito
  const actual = await prisma.formacionPerito.findFirst({ where: { id: String(id ?? ""), usuarioId: params.id } })
  if (!actual) return NextResponse.json({ error: "Curso no encontrado" }, { status: 404 })
  await prisma.formacionPerito.delete({ where: { id: actual.id } })
  await registrarCambio(await actorActual(), { peritoId: params.id, entidad: "cursos", entidadId: actual.id, accion: "BORRAR", antes: actual, resumen: `Eliminó el curso «${actual.nombre}» (${actual.anio})` })
  return NextResponse.json({ ok: true })
}

export const GET = seguro(_GET, "admin/peritos/[id]/formacion")
export const POST = seguro(_POST, "admin/peritos/[id]/formacion")
export const DELETE = seguro(_DELETE, "admin/peritos/[id]/formacion")
