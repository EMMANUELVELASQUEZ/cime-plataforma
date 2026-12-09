import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { adminAula, errAula, leerPublicacion } from "@/lib/aulaAdmin"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** POST multipart → publica en el «Trabajo de clase» del curso (material, grabación, tarea o examen). */
async function _POST(req: Request, { params }: { params: { id: string } }) {
  const yo = await adminAula()
  if (!yo) return errAula("No autorizado", 401)
  const curso = await prisma.curso.findUnique({ where: { id: params.id }, select: { id: true } })
  if (!curso) return errAula("Curso no encontrado.", 404)
  const fd = await req.formData().catch(() => null)
  if (!fd) return errAula("Solicitud inválida.")
  const r = await leerPublicacion(fd)
  if ("error" in r) return errAula(r.error!)
  const pub = await prisma.publicacionAula.create({
    data: {
      ...r.datos, cursoId: curso.id, autor: yo.nombre,
      archivos: { create: r.archivos.map(a => ({ nombre: a.nombre, tipo: a.tipo, bytes: a.bytes, datos: a.datos })) },
    },
    select: { id: true },
  })
  return NextResponse.json(pub, { status: 201 })
}

export const POST = seguro(_POST, "admin/cursos/[id]/aula")
