import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  METODOS_PAGO, TIPOS_COMPROBANTE, MAX_COMPROBANTE_BYTES, parseComprobante, estadoRevision,
  marcaComprobante, dinero, fechaLarga, pesoLegible, type Comprobante,
} from "@/lib/comprobantes"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })

/**
 * POST /api/pagos/comprobante  (multipart/form-data)
 *   archivo, pagoIds (coma), fechaPago (AAAA-MM-DD), metodo, referenciaBancaria?, nota?, referenciaCime?
 * El colegiado adjunta el comprobante a sus pagos pendientes; queda «En revisión» y
 * Administración lo recibe en Mensajes como tarjeta con acciones.
 *
 * GET /api/pagos/comprobante?ids=a,b → estado de revisión de esos pagos (dueño, ADMIN o tesorería).
 */
export async function POST(req: Request) {
  const session = await auth()
  const user = session?.user as any
  if (!user?.id) return NextResponse.json({ error: "Tu sesión expiró. Vuelve a iniciar sesión." }, { status: 401 })

  const fd = await req.formData().catch(() => null)
  if (!fd) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })

  const archivo = fd.get("archivo")
  if (!(archivo instanceof File) || archivo.size === 0)
    return NextResponse.json({ error: "Adjunta el comprobante (PDF o imagen)." }, { status: 400 })
  if (!TIPOS_COMPROBANTE[archivo.type])
    return NextResponse.json({ error: "Formato no admitido. Usa PDF, JPG, PNG o WEBP." }, { status: 400 })
  if (archivo.size > MAX_COMPROBANTE_BYTES)
    return NextResponse.json({ error: `El archivo pesa ${pesoLegible(archivo.size)}; el máximo es ${pesoLegible(MAX_COMPROBANTE_BYTES)}.` }, { status: 400 })

  const pagoIds = Array.from(new Set(String(fd.get("pagoIds") ?? "").split(",").map(s => s.trim()).filter(Boolean))).slice(0, 20)
  if (!pagoIds.length) return NextResponse.json({ error: "Selecciona al menos un pago." }, { status: 400 })

  const fechaPago = String(fd.get("fechaPago") ?? "")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaPago) || fechaPago > hoyMx() || fechaPago < "2020-01-01")
    return NextResponse.json({ error: "Indica una fecha de pago válida (no puede ser futura)." }, { status: 400 })

  const metodo = String(fd.get("metodo") ?? "")
  if (!(METODOS_PAGO as readonly string[]).includes(metodo))
    return NextResponse.json({ error: "Selecciona el método de pago." }, { status: 400 })

  const limpiar = (v: FormDataEntryValue | null, max: number) => {
    const s = String(v ?? "").replace(/[⟦⟧]/g, "").trim().slice(0, max)
    return s || null
  }
  const referenciaBancaria = limpiar(fd.get("referenciaBancaria"), 60)
  const nota = limpiar(fd.get("nota"), 500)
  const referenciaCime = limpiar(fd.get("referenciaCime"), 80)

  const pagos = await prisma.pago.findMany({
    where: { id: { in: pagoIds }, usuarioId: user.id },
    select: { id: true, folio: true, concepto: true, monto: true, estado: true, comprobante: true },
    orderBy: { createdAt: "asc" },
  })
  if (pagos.length !== pagoIds.length)
    return NextResponse.json({ error: "Alguno de los pagos no existe o no pertenece a tu cuenta." }, { status: 404 })
  const noPendiente = pagos.find(p => p.estado !== "PENDIENTE" && p.estado !== "VENCIDO")
  if (noPendiente)
    return NextResponse.json({ error: `El pago ${noPendiente.folio} ya no está pendiente (${noPendiente.estado.toLowerCase()}).` }, { status: 409 })

  const ahora = new Date()
  const acuse = `ACU-${ahora.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const reenviado = pagos.some(p => estadoRevision(p) !== null)

  const base64 = Buffer.from(await archivo.arrayBuffer()).toString("base64")
  const comprobante: Comprobante = {
    url: `data:${archivo.type};base64,${base64}`,
    nombre: archivo.name.slice(0, 120) || `comprobante.${TIPOS_COMPROBANTE[archivo.type].toLowerCase()}`,
    tipo: archivo.type,
    bytes: archivo.size,
    envio: { fechaPago, metodo, referenciaBancaria, nota, enviadoAt: ahora.toISOString(), acuse },
    revision: { estado: "EN_REVISION" },
  }
  const json = JSON.stringify(comprobante)
  const total = pagos.reduce((s, p) => s + p.monto, 0)

  const lineas = [
    `📎 ${reenviado ? "COMPROBANTE DE PAGO (REENVÍO)" : "COMPROBANTE DE PAGO"}`,
    ...pagos.map(p => `• ${p.folio} · ${p.concepto} · ${dinero(p.monto)}`),
    pagos.length > 1 ? `Total: ${dinero(total)}` : null,
    `Fecha de pago: ${fechaLarga(fechaPago)}`,
    `Método: ${metodo}`,
    referenciaBancaria ? `Referencia bancaria: ${referenciaBancaria}` : null,
    referenciaCime ? `Referencia CIME: ${referenciaCime}` : null,
    `Archivo: ${comprobante.nombre} (${pesoLegible(archivo.size)})`,
    nota ? `Nota: ${nota}` : null,
    `Acuse: ${acuse}`,
    marcaComprobante(pagos.map(p => p.id)),
  ].filter(Boolean)

  await prisma.$transaction([
    ...pagos.map(p => prisma.pago.update({ where: { id: p.id }, data: { comprobante: json } })),
    prisma.mensaje.create({ data: { usuarioId: user.id, deAdmin: false, contenido: lineas.join("\n") } }),
  ])

  return NextResponse.json({
    ok: true, acuse, enviadoAt: ahora.toISOString(), total,
    pagos: pagos.map(p => ({ id: p.id, folio: p.folio, concepto: p.concepto, monto: p.monto })),
  }, { status: 201 })
}

export async function GET(req: Request) {
  const session = await auth()
  const user = session?.user as any
  if (!user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const staff = user.role === "ADMIN" || user.role === "CONTADOR_TESORERO"

  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 20)
  const pagos = await prisma.pago.findMany({
    where: { id: { in: ids }, ...(staff ? {} : { usuarioId: user.id }) },
    select: { id: true, folio: true, estado: true, comprobante: true },
  })
  return NextResponse.json(pagos.map(p => {
    const c = parseComprobante(p.comprobante)
    return { id: p.id, folio: p.folio, estado: p.estado, revision: estadoRevision(p), motivo: c?.revision?.motivo ?? null, archivo: !!c }
  }))
}
