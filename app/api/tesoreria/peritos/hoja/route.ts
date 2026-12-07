import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO } from "@/lib/peritosExcel"
import { HOJAS, HOJA_IDS, MESES, calcularAdeudo, interpretar, periodoDe, type HojaId } from "@/lib/hojaPeritos"

export const dynamic = "force-dynamic"

/**
 * Hoja de Peritos (edición tipo Excel) — solo ADMIN y CONTADOR_TESORERO.
 *  POST   { accion: "fila", hoja, usuarioId }                       → agrega una fila al perito
 *  POST   { accion: "pago", usuarioId, fecha, concepto, subtotal, iva?, contabilizar?, observaciones?, adeudoId? }
 *         → registra un movimiento y, si se indica, lo aplica al adeudo (suma a «Registrado»)
 *  PATCH  { hoja, id, campo, valor }                                 → guarda una celda
 *  DELETE { hoja, id }                                               → elimina una fila
 */

async function sesion() {
  const s = await auth()
  const u = s?.user as any
  if (u?.role !== "ADMIN" && u?.role !== "CONTADOR_TESORERO") return null
  const dbu = await prisma.usuario.findUnique({ where: { id: u.id }, select: { nombre: true } })
  return { id: u.id as string, nombre: dbu?.nombre ?? "Tesorería" }
}

const err = (error: string, status = 400) => NextResponse.json({ error }, { status })
const esHoja = (h: unknown): h is HojaId => typeof h === "string" && (HOJA_IDS as string[]).includes(h)
const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })

// Acceso uniforme a la tabla de cada hoja (se tipan como any porque cada modelo es distinto)
function tabla(h: HojaId): any {
  return { movimientos: prisma.movimientoPerito, adeudos: prisma.pagoCursoPerito, cursos: prisma.formacionPerito, pericias: prisma.evaluacionPerito }[h]
}
const limpio = (f: any) => f && ({ ...f, createdAt: undefined, updatedAt: undefined, fechaRevision: undefined })

export async function POST(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))

  const perito = await prisma.usuario.findFirst({ where: { id: String(b.usuarioId ?? ""), rol: "PERITO" }, select: { id: true, nombre: true } })
  if (!perito) return err("Perito no encontrado.", 404)

  const [anioS, mesS] = hoyMx().split("-")
  const anio = Number(anioS), mes = Number(mesS)
  const firma = `Capturado en plataforma por ${yo.nombre}`

  if (b.accion === "fila") {
    if (!esHoja(b.hoja)) return err("Hoja no válida.")
    const hoja: HojaId = b.hoja
    const orden = await tabla(hoja).count({ where: { usuarioId: perito.id } })
    const data = {
      movimientos: { anio, mes, periodo: periodoDe(anio, mes), concepto: "Nuevo movimiento", contabilizar: true, anioAcreditacion: anio + 1, observaciones: firma, orden },
      adeudos: { anio, concepto: "Nuevo concepto", monto: 0, pagado: 0, ...calcularAdeudo(0, 0), notas: null, orden },
      cursos: { anio, mes: MESES[mes - 1], nombre: "Nuevo curso", estado: "ACREDITADO", anioAcreditacion: anio + 1, observaciones: firma, orden },
      pericias: { ciclo: CICLO_REFRENDO, pericia: "Nueva pericia", dictamen: "PENDIENTE", validacion: "PENDIENTE" },
    }[hoja]
    const fila = await tabla(hoja).create({ data: { usuarioId: perito.id, ...data } })
    return NextResponse.json({ fila: limpio(fila) }, { status: 201 })
  }

  if (b.accion === "pago") {
    const fecha = String(b.fecha ?? "")
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoyMx()) return err("Indica una fecha de pago válida (no futura).")
    const concepto = String(b.concepto ?? "").trim().slice(0, 300)
    if (concepto.length < 3) return err("Escribe el concepto del pago.")
    const subtotal = Number(b.subtotal), iva = Number(b.iva ?? 0)
    if (!Number.isFinite(subtotal) || subtotal <= 0) return err("El importe debe ser mayor a cero.")
    if (!Number.isFinite(iva) || iva < 0) return err("El IVA no es válido.")
    const total = Math.round((subtotal + iva) * 100) / 100
    const [fa, fm] = fecha.split("-").map(Number)
    const contabilizar = b.contabilizar !== false
    const obs = String(b.observaciones ?? "").trim().slice(0, 300)

    const adeudo = b.adeudoId
      ? await prisma.pagoCursoPerito.findFirst({ where: { id: String(b.adeudoId), usuarioId: perito.id } })
      : null
    if (b.adeudoId && !adeudo) return err("El adeudo seleccionado no existe.", 404)

    const orden = await prisma.movimientoPerito.count({ where: { usuarioId: perito.id } })
    const [mov, ade] = await prisma.$transaction(async tx => {
      const mov = await tx.movimientoPerito.create({
        data: {
          usuarioId: perito.id, anio: fa, mes: fm, periodo: `${String(Number(fecha.slice(8))).padStart(2, "0")} ${periodoDe(fa, fm)}`,
          concepto, subtotal, iva, total, contabilizar, motivoNoContable: contabilizar ? null : "referencia",
          anioAcreditacion: fa + 1, orden,
          observaciones: [obs, `${firma} el ${new Date().toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}`].filter(Boolean).join(" · "),
        },
      })
      let ade = null
      if (adeudo) {
        const pagado = Math.round((adeudo.pagado + total) * 100) / 100
        const nota = `Abono ${total.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} del ${fecha.split("-").reverse().join("/")} (${yo.nombre}).`
        ade = await tx.pagoCursoPerito.update({
          where: { id: adeudo.id },
          data: {
            pagado, ...calcularAdeudo(adeudo.monto, pagado),
            // La leyenda automática «Sin pago registrado…» deja de ser cierta al abonar
            notas: [/^Sin pago registrado/i.test(adeudo.notas ?? "") ? null : adeudo.notas, nota].filter(Boolean).join(" "),
          },
        })
      }
      return [mov, ade]
    })
    return NextResponse.json({ movimiento: limpio(mov), adeudo: limpio(ade) }, { status: 201 })
  }

  return err("Acción no válida.")
}

export async function PATCH(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (!esHoja(b.hoja) || typeof b.id !== "string" || typeof b.campo !== "string") return err("Solicitud inválida.")
  const hoja: HojaId = b.hoja
  const col = HOJAS[hoja].columnas.find(c => c.key === b.campo)
  if (!col) return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)

  const actual = await tabla(b.hoja).findUnique({ where: { id: b.id } })
  if (!actual) return err("La fila ya no existe; recarga la página.", 404)
  if (b.hoja === "pericias" && actual.ciclo !== CICLO_REFRENDO) return err("Solo se editan pericias del refrendo vigente.")

  const data: Record<string, unknown> = { [col.key]: v.valor }

  if (b.hoja === "movimientos") {
    const sub = col.key === "subtotal" ? v.valor as number | null : actual.subtotal
    const iva = col.key === "iva" ? v.valor as number | null : actual.iva
    if ((col.key === "subtotal" || col.key === "iva") && sub !== null) data.total = Math.round((sub + (iva ?? 0)) * 100) / 100
    if (col.key === "contabilizar") data.motivoNoContable = v.valor ? null : (actual.motivoNoContable ?? "referencia")
    // Si el periodo era el automático, se actualiza al cambiar año o mes
    if ((col.key === "anio" || col.key === "mes") && actual.periodo === periodoDe(actual.anio, actual.mes)) {
      data.periodo = periodoDe(col.key === "anio" ? v.valor as number : actual.anio, col.key === "mes" ? v.valor as number | null : actual.mes)
    }
  }
  if (b.hoja === "adeudos" && (col.key === "monto" || col.key === "pagado")) {
    const monto = col.key === "monto" ? (v.valor as number | null) ?? 0 : actual.monto
    const pagado = col.key === "pagado" ? (v.valor as number | null) ?? 0 : actual.pagado
    Object.assign(data, { monto, pagado }, calcularAdeudo(monto, pagado))
  }

  const fila = await tabla(b.hoja).update({ where: { id: b.id }, data })
  return NextResponse.json({ fila: limpio(fila) })
}

export async function DELETE(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (!esHoja(b.hoja) || typeof b.id !== "string") return err("Solicitud inválida.")
  const r = await tabla(b.hoja).deleteMany({ where: { id: b.id } })
  if (!r.count) return err("La fila ya no existe.", 404)
  return NextResponse.json({ ok: true })
}
