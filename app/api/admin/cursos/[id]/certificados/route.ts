import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { adminAula, errAula } from "@/lib/aulaAdmin"
import { EXT_CERTIFICADO, actualizarAvanceAula, leerArchivo, recalcularHoras } from "@/lib/aula"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function inscripcion(cursoId: string, inscripcionId: unknown) {
  return prisma.inscripcionCurso.findFirst({ where: { id: String(inscripcionId ?? ""), cursoId }, include: { curso: { select: { tipo: true } } } })
}

/**
 * POST multipart { inscripcionId, archivo?, nota?, concluir: "1"|"0" }
 *   Sube (o reemplaza) el certificado en Word/PDF y, si se indica, da por concluido el curso del participante.
 *   Sin archivo y con concluir=1 solo concluye el curso.
 */
async function _POST(req: Request, { params }: { params: { id: string } }) {
  const yo = await adminAula()
  if (!yo) return errAula("No autorizado", 401)
  const fd = await req.formData().catch(() => null)
  if (!fd) return errAula("Solicitud inválida.")
  const insc = await inscripcion(params.id, fd.get("inscripcionId"))
  if (!insc) return errAula("Participante no encontrado en este curso.", 404)
  const f = fd.get("archivo")
  const concluir = fd.get("concluir") === "1"
  const nota = String(fd.get("nota") ?? "").trim().slice(0, 300) || null
  if (!(f instanceof File && f.size > 0) && !concluir) return errAula("Selecciona el certificado (Word o PDF).")

  if (f instanceof File && f.size > 0) {
    const a = await leerArchivo(f, EXT_CERTIFICADO)
    if ("error" in a) return errAula(a.error)
    const data = { nombre: a.nombre, tipo: a.tipo, bytes: a.bytes, datos: a.datos, nota, subidoPor: yo.nombre }
    await prisma.certificadoCurso.upsert({ where: { inscripcionId: insc.id }, create: { inscripcionId: insc.id, ...data }, update: data })
  }
  if (concluir && insc.estado !== "COMPLETADO") {
    await prisma.inscripcionCurso.update({ where: { id: insc.id }, data: { estado: "COMPLETADO", progreso: 100 } })
    await recalcularHoras(insc.usuarioId)
  }
  return NextResponse.json({ ok: true })
}

/** DELETE { inscripcionId, reabrir?: boolean } → quita el certificado; con reabrir, el curso vuelve a «en curso». */
async function _DELETE(req: Request, { params }: { params: { id: string } }) {
  if (!await adminAula()) return errAula("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  const insc = await inscripcion(params.id, b.inscripcionId)
  if (!insc) return errAula("Participante no encontrado en este curso.", 404)
  await prisma.certificadoCurso.deleteMany({ where: { inscripcionId: insc.id } })
  if (b.reabrir && insc.estado === "COMPLETADO") {
    await prisma.inscripcionCurso.update({ where: { id: insc.id }, data: { estado: "EN_CURSO" } })
    if (insc.curso.tipo === "AULA") await actualizarAvanceAula(params.id, insc.usuarioId)
  }
  return NextResponse.json({ ok: true })
}

export const POST = seguro(_POST, "admin/cursos/[id]/certificados")
export const DELETE = seguro(_DELETE, "admin/cursos/[id]/certificados")
