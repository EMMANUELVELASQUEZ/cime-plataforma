import { NextResponse } from "next/server"
import { randomBytes } from "crypto"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { actorActual, registrarCambios } from "@/lib/bitacora"
import { esYmd, mediodia, MESES_CORTOS } from "@/lib/tesoreria"

export const dynamic = "force-dynamic"

const ESTADOS = ["PAGADO", "PENDIENTE"] as const
const MAX = 200

interface Registro {
  usuarioId?: string; fecha?: string; concepto?: string
  subtotal?: number | string; iva?: number | string
  estado?: string; vencimiento?: string; referencia?: string; contabilizar?: boolean
}

const num = (v: unknown) => (v === "" || v === null || v === undefined ? NaN : Number(v))
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "")

/**
 * POST /api/tesoreria/captura  { registros: Registro[] }
 * Captura por lote. Según el rol del miembro:
 *  - COLEGIADO (u otro)  → Pago (folio automático, fecha de pago = fecha)
 *  - PERITO              → MovimientoPerito del libro (alimenta el Excel de expedientes)
 * Todo o nada: si una fila es inválida no se guarda ninguna.
 */
export async function POST(req: Request) {
  const session = await auth()
  const role = (session?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const regs: Registro[] = Array.isArray(body?.registros) ? body.registros : []
  if (!regs.length) return NextResponse.json({ error: "No hay registros para guardar." }, { status: 400 })
  if (regs.length > MAX) return NextResponse.json({ error: `Máximo ${MAX} registros por lote.` }, { status: 400 })

  const ids = Array.from(new Set(regs.map(r => txt(r.usuarioId)).filter(Boolean)))
  const miembros = await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, rol: true } })
  const rolDe = new Map(miembros.map(m => [m.id, m.rol]))

  const errores: string[] = []
  const limpios = regs.map((r, i) => {
    const fila = `Fila ${i + 1}`
    const usuarioId = txt(r.usuarioId), concepto = txt(r.concepto), fecha = txt(r.fecha)
    const subtotal = num(r.subtotal), iva = Number.isNaN(num(r.iva)) ? 0 : num(r.iva)
    const rol = rolDe.get(usuarioId)
    if (!rol) errores.push(`${fila}: selecciona un miembro válido.`)
    if (!concepto) errores.push(`${fila}: falta el concepto.`)
    if (!esYmd(fecha)) errores.push(`${fila}: la fecha no es válida.`)
    if (!Number.isFinite(subtotal) || subtotal <= 0) errores.push(`${fila}: el importe debe ser mayor a 0.`)
    if (!Number.isFinite(iva) || iva < 0) errores.push(`${fila}: el IVA no es válido.`)
    const estado = ESTADOS.includes(r.estado as any) ? (r.estado as string) : "PAGADO"
    const venc = txt(r.vencimiento)
    if (venc && !esYmd(venc)) errores.push(`${fila}: la fecha de vencimiento no es válida.`)
    return {
      usuarioId, rol, concepto: concepto.slice(0, 300), fecha, estado, vencimiento: venc || null,
      subtotal: Math.round(subtotal * 100) / 100, iva: Math.round(iva * 100) / 100,
      referencia: txt(r.referencia).slice(0, 300), contabilizar: r.contabilizar !== false,
    }
  })
  if (errores.length) return NextResponse.json({ error: errores.slice(0, 8).join(" "), errores }, { status: 400 })

  const quien = session?.user?.name ?? "Tesorería"
  const folio = (fecha: string) => `TES-${fecha.replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`
  const ordenBase = new Map<string, number>()
  for (const id of Array.from(new Set(limpios.filter(l => l.rol === "PERITO").map(l => l.usuarioId))))
    ordenBase.set(id, await prisma.movimientoPerito.count({ where: { usuarioId: id } }))

  const ops = limpios.map(l => {
    const total = Math.round((l.subtotal + l.iva) * 100) / 100
    if (l.rol === "PERITO") {
      const [anio, mes] = l.fecha.split("-").map(Number)
      const orden = ordenBase.get(l.usuarioId)!
      ordenBase.set(l.usuarioId, orden + 1)
      return prisma.movimientoPerito.create({
        data: {
          usuarioId: l.usuarioId, anio, mes, periodo: `${MESES_CORTOS[mes - 1]} ${anio}`, concepto: l.concepto,
          subtotal: l.subtotal, iva: l.iva, total, anioAcreditacion: anio + 1,
          observaciones: [`Capturado ${l.fecha} por ${quien}`, l.referencia].filter(Boolean).join(" · "),
          contabilizar: l.contabilizar, motivoNoContable: l.contabilizar ? null : "referencia", orden,
        },
      })
    }
    return prisma.pago.create({
      data: {
        usuarioId: l.usuarioId, folio: folio(l.fecha), estado: l.estado, monto: total,
        concepto: l.referencia ? `${l.concepto} · Ref. ${l.referencia}` : l.concepto,
        createdAt: mediodia(l.fecha), vencimiento: l.vencimiento ? mediodia(l.vencimiento) : null,
      },
    })
  })

  try {
    await prisma.$transaction(ops)
    const peritos = limpios.filter(l => l.rol === "PERITO")
    if (peritos.length) await registrarCambios(await actorActual(), peritos.map(l => ({
      peritoId: l.usuarioId, entidad: "pago", accion: "CREAR" as const, campo: "total", despues: Math.round((l.subtotal + l.iva) * 100) / 100,
      resumen: `Capturó ingreso de ${(Math.round((l.subtotal + l.iva) * 100) / 100).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} · ${l.concepto} (Captura de ingresos)`,
    })))
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Se repitió un folio; vuelve a guardar." }, { status: 409 })
    return NextResponse.json({ error: "No se pudo guardar la captura." }, { status: 500 })
  }

  const pagos = limpios.filter(l => l.rol !== "PERITO").length
  return NextResponse.json({ ok: true, guardados: limpios.length, pagos, movimientosPeritos: limpios.length - pagos }, { status: 201 })
}
