import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO } from "@/lib/peritosExcel"

export const dynamic = "force-dynamic"

async function permiso() {
  const s = await auth()
  const role = (s?.user as any)?.role
  return role === "ADMIN" || role === "CONTADOR_TESORERO"
}

const n = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null)
const t = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim())

/**
 * Edición del expediente del perito (tesorería).
 * POST   { tipo: "movimiento", ...campos }                 → agrega movimiento
 * PATCH  { tipo: "validacion", titulo?, cedula?, validacion? }
 * PATCH  { tipo: "evaluacion", id, dictamen?, validacion?, observaciones?, fechaRevision? }
 * DELETE { tipo: "movimiento", id }
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!await permiso()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (b.tipo !== "movimiento") return NextResponse.json({ error: "Tipo no válido" }, { status: 400 })
  const anio = n(b.anio), concepto = t(b.concepto)
  if (!anio || !concepto) return NextResponse.json({ error: "Año y concepto son obligatorios." }, { status: 400 })
  const subtotal = n(b.subtotal), iva = n(b.iva)
  const total = n(b.total) ?? (subtotal !== null ? subtotal + (iva ?? 0) : null)
  const contabilizar = b.contabilizar !== false
  const u = await prisma.usuario.findFirst({ where: { id: params.id, rol: "PERITO" }, select: { id: true } })
  if (!u) return NextResponse.json({ error: "Perito no encontrado" }, { status: 404 })
  const orden = await prisma.movimientoPerito.count({ where: { usuarioId: u.id } })
  const mov = await prisma.movimientoPerito.create({
    data: {
      usuarioId: u.id, anio, mes: n(b.mes), periodo: t(b.periodo) ?? String(anio), concepto, subtotal, iva, total,
      anioAcreditacion: n(b.anioAcreditacion) ?? anio + 1, observaciones: t(b.observaciones) ?? "Capturado en plataforma",
      contabilizar, motivoNoContable: contabilizar ? null : (t(b.motivoNoContable) ?? "referencia"), orden,
    },
  })
  return NextResponse.json(mov, { status: 201 })
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!await permiso()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (b.tipo === "validacion") {
    const data: Record<string, string> = {}
    for (const k of ["titulo", "cedula", "validacion"] as const) if (t(b[k])) data[k] = t(b[k])!
    const v = await prisma.validacionPerito.upsert({
      where: { usuarioId_ciclo: { usuarioId: params.id, ciclo: CICLO_REFRENDO } },
      create: { usuarioId: params.id, ciclo: CICLO_REFRENDO, ...data },
      update: data,
    })
    return NextResponse.json(v)
  }
  if (b.tipo === "evaluacion") {
    const ev = await prisma.evaluacionPerito.findFirst({ where: { id: String(b.id), usuarioId: params.id } })
    if (!ev) return NextResponse.json({ error: "Evaluación no encontrada" }, { status: 404 })
    const upd = await prisma.evaluacionPerito.update({
      where: { id: ev.id },
      data: {
        ...(t(b.dictamen) && { dictamen: t(b.dictamen)! }),
        ...(t(b.validacion) && { validacion: t(b.validacion)! }),
        ...(b.observaciones !== undefined && { observaciones: t(b.observaciones) }),
        ...(b.fechaRevision !== undefined && { fechaRevision: t(b.fechaRevision) ? new Date(b.fechaRevision) : null }),
      },
    })
    return NextResponse.json(upd)
  }
  return NextResponse.json({ error: "Tipo no válido" }, { status: 400 })
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  if (!await permiso()) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (b.tipo !== "movimiento" || !b.id) return NextResponse.json({ error: "Tipo no válido" }, { status: 400 })
  const r = await prisma.movimientoPerito.deleteMany({ where: { id: String(b.id), usuarioId: params.id } })
  if (!r.count) return NextResponse.json({ error: "Movimiento no encontrado" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
