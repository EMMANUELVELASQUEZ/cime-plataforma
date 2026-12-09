import { prisma } from "@/lib/prisma"
import { adminAula } from "@/lib/aulaAdmin"
import { seguro } from "@/lib/apiSeguro"

export const dynamic = "force-dynamic"

const csv = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

/** Libro de calificaciones del aula en CSV (se abre en Excel). */
async function _GET(_: Request, { params }: { params: { id: string } }) {
  if (!await adminAula()) return new Response("No autorizado", { status: 401 })
  const curso = await prisma.curso.findUnique({
    where: { id: params.id },
    select: {
      codigo: true,
      inscritos: { where: { estado: { not: "BLOQUEADO" } }, include: { usuario: { select: { id: true, nombre: true, correo: true, numeroColegiado: true } } }, orderBy: { createdAt: "asc" } },
      publicaciones: { where: { tipo: { in: ["TAREA", "EXAMEN"] } }, orderBy: { createdAt: "asc" }, include: { entregas: { select: { usuarioId: true, entregada: true, calificacion: true } } } },
    },
  })
  if (!curso) return new Response("No encontrado", { status: 404 })
  const pubs = curso.publicaciones
  const filas = [["Participante", "Número", "Correo", ...pubs.map(p => `${p.titulo} (de ${p.puntos ?? 100})`), "Promedio /100"]]
  for (const i of curso.inscritos) {
    const vals = pubs.map(p => p.entregas.find(e => e.usuarioId === i.usuarioId))
    const cal = pubs.map((p, k) => ({ p, e: vals[k] })).filter(x => x.e?.entregada && x.e.calificacion !== null && x.p.puntos)
    const prom = cal.length ? (cal.reduce((s, x) => s + (x.e!.calificacion! / x.p.puntos!) * 100, 0) / cal.length).toFixed(1) : ""
    filas.push([i.usuario.nombre, i.usuario.numeroColegiado ? `CIME-VER-${i.usuario.numeroColegiado}` : "", i.usuario.correo,
      ...vals.map(e => (e?.entregada ? (e.calificacion ?? "Entregado") : "Sin entregar") as string), prom])
  }
  const body = "﻿" + filas.map(f => f.map(csv).join(",")).join("\r\n")
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="calificaciones-${curso.codigo}.csv"` },
  })
}

export const GET = seguro(_GET, "admin/cursos/[id]/calificaciones")
