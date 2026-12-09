import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { actorActual, registrarCambio, registrarCambios, diferencias } from "@/lib/bitacora"
import { seguro } from "@/lib/apiSeguro"

const ETQ = { anio: "Año", concepto: "Concepto", monto: "Esperado", pagado: "Registrado", estado: "Situación", notas: "Observación" }
const nombreDe = async (id: string) => (await prisma.usuario.findUnique({ where: { id }, select: { nombre: true } }))?.nombre ?? ""

async function requireTesoreroOrAdmin() {
  const session = await auth()
  if (!session) return null
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return null
  return session
}

async function _GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  if (!await requireTesoreroOrAdmin()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const pagos = await prisma.pagoCursoPerito.findMany({
      where: { usuarioId: params.id },
      orderBy: [{ anio: "asc" }, { orden: "asc" }],
    })
    return NextResponse.json(pagos)
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Error al obtener pagos" }, { status: 500 })
  }
}

async function _POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!await requireTesoreroOrAdmin()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { anio, mes, concepto, monto = 0, pagado = 0, estado = "PENDIENTE", notas, orden = 0 } = body

    if (!anio || !concepto) {
      return NextResponse.json({ error: "Año y concepto son obligatorios" }, { status: 400 })
    }

    const saldo = monto - pagado

    const pago = await prisma.pagoCursoPerito.create({
      data: {
        usuarioId: params.id,
        anio: Number(anio),
        mes: mes ? Number(mes) : null,
        concepto,
        monto: Number(monto),
        pagado: Number(pagado),
        saldo,
        estado,
        notas: notas || null,
        orden: Number(orden),
      },
    })

    await registrarCambio(await actorActual(), { peritoId: params.id, entidad: "adeudos", entidadId: pago.id, accion: "CREAR", resumen: `Agregó el concepto «${pago.concepto}» (${pago.monto.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}) · ${await nombreDe(params.id)}` })
    return NextResponse.json(pago, { status: 201 })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Error al crear pago" }, { status: 500 })
  }
}

async function _PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!await requireTesoreroOrAdmin()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { id, anio, mes, concepto, monto, pagado, estado, notas, orden } = body

    if (!id) {
      return NextResponse.json({ error: "ID del registro es obligatorio" }, { status: 400 })
    }

    // Verify ownership
    const existing = await prisma.pagoCursoPerito.findFirst({
      where: { id, usuarioId: params.id },
    })
    if (!existing) {
      return NextResponse.json({ error: "Registro no encontrado" }, { status: 404 })
    }

    const newMonto = monto !== undefined ? Number(monto) : existing.monto
    const newPagado = pagado !== undefined ? Number(pagado) : existing.pagado
    const newSaldo = newMonto - newPagado

    const updated = await prisma.pagoCursoPerito.update({
      where: { id },
      data: {
        ...(anio !== undefined && { anio: Number(anio) }),
        ...(mes !== undefined && { mes: mes === null ? null : Number(mes) }),
        ...(concepto !== undefined && { concepto }),
        monto: newMonto,
        pagado: newPagado,
        saldo: newSaldo,
        ...(estado !== undefined && { estado }),
        ...(notas !== undefined && { notas: notas || null }),
        ...(orden !== undefined && { orden: Number(orden) }),
      },
    })

    await registrarCambios(await actorActual(), diferencias(
      { peritoId: params.id, entidad: "adeudos", entidadId: id, titulo: `Concepto «${updated.concepto}» · ${await nombreDe(params.id)}` },
      existing as any, updated as any, ETQ))
    return NextResponse.json(updated)
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Error al actualizar pago" }, { status: 500 })
  }
}

async function _DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!await requireTesoreroOrAdmin()) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { id } = body

    if (!id) {
      return NextResponse.json({ error: "ID del registro es obligatorio" }, { status: 400 })
    }

    // Verify ownership
    const existing = await prisma.pagoCursoPerito.findFirst({
      where: { id, usuarioId: params.id },
    })
    if (!existing) {
      return NextResponse.json({ error: "Registro no encontrado" }, { status: 404 })
    }

    await prisma.pagoCursoPerito.delete({ where: { id } })
    await registrarCambio(await actorActual(), { peritoId: params.id, entidad: "adeudos", entidadId: id, accion: "BORRAR", antes: existing, resumen: `Eliminó el concepto «${existing.concepto}» · ${await nombreDe(params.id)}` })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error(err)
    return NextResponse.json({ error: "Error al eliminar pago" }, { status: 500 })
  }
}

export const GET = seguro(_GET, "admin/peritos/[id]/pagos")
export const POST = seguro(_POST, "admin/peritos/[id]/pagos")
export const PUT = seguro(_PUT, "admin/peritos/[id]/pagos")
export const DELETE = seguro(_DELETE, "admin/peritos/[id]/pagos")
