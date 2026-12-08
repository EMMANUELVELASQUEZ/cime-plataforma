import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  HOJAS, HOJA_IDS, HOJAS_PLANAS, MESES, calcularAdeudo, interpretar, periodoDe, correoValido, etiquetaHoja,
  type HojaId, type HojaPlanaId,
} from "@/lib/hojaPeritos"
import { ciclosRefrendo, elegirCiclo } from "@/lib/ejercicios"
import { registrarCambio, legible, type Actor, type Cambio } from "@/lib/bitacora"

export const dynamic = "force-dynamic"

/**
 * Hoja de Peritos (edición tipo Excel) — solo ADMIN y CONTADOR_TESORERO.
 *
 * Hojas agrupadas por perito: movimientos · adeudos · cursos · pericias
 * Hojas planas: peritos (datos generales) · padron (validación por ciclo) · coordinadores
 *
 *  POST   { accion: "fila", hoja, usuarioId?, ciclo? }      → agrega una fila (coordinadores no lleva perito)
 *  POST   { accion: "pago", usuarioId, fecha, concepto, subtotal, iva?, contabilizar?, observaciones?, adeudoId? }
 *  POST   { accion: "perito", nombre, correo, password, numeroPerito?, especialidad?, telefono?, ciudad? } → alta de perito
 *  POST   { accion: "restaurar", hoja, fila }               → deshace un borrado reciente
 *  PATCH  { hoja, id, campo, valor, ciclo? }                → guarda una celda
 *  DELETE { hoja, id }                                      → elimina una fila (devuelve la copia para «Deshacer»)
 *
 * Cada cambio queda en el historial (BitacoraCambio) con el valor anterior y el nuevo.
 */

async function sesion(): Promise<Actor | null> {
  const s = await auth()
  const u = s?.user as any
  if (u?.role !== "ADMIN" && u?.role !== "CONTADOR_TESORERO") return null
  const dbu = await prisma.usuario.findUnique({ where: { id: u.id }, select: { nombre: true } })
  return { id: u.id as string, nombre: dbu?.nombre ?? "Tesorería" }
}

const err = (error: string, status = 400) => NextResponse.json({ error }, { status })
const esHoja = (h: unknown): h is HojaId => typeof h === "string" && (HOJA_IDS as string[]).includes(h)
const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

// Acceso uniforme a la tabla de cada hoja agrupada (se tipan como any porque cada modelo es distinto)
function tabla(h: HojaId): any {
  return { movimientos: prisma.movimientoPerito, adeudos: prisma.pagoCursoPerito, cursos: prisma.formacionPerito, pericias: prisma.evaluacionPerito }[h]
}
const limpio = (f: any) => f && ({ ...f, createdAt: undefined, updatedAt: undefined, fechaRevision: undefined })

/** Texto que identifica una fila en el historial («Curso Ene. 2026…», «Perito en Gases»). */
function nombreFila(hoja: string, f: any): string {
  const t = f?.concepto ?? f?.nombre ?? f?.pericia ?? ""
  return String(t).split("\n")[0].slice(0, 90) || hoja
}
const NOMBRE_HOJA: Record<string, string> = {
  movimientos: "Movimiento", adeudos: "Concepto de pago", cursos: "Curso", pericias: "Pericia",
  peritos: "Datos del perito", padron: "Padrón", coordinadores: "Coordinador",
}

/** Error legible cuando un dato único ya existe (correo, número de perito, número de hoja…). */
function duplicado(e: any): string | null {
  if (e?.code !== "P2002") return null
  const campo = String(e?.meta?.target ?? "")
  if (campo.includes("correo")) return "Ese correo ya pertenece a otra cuenta."
  if (campo.includes("numeroPerito")) return "Ese número de perito ya está asignado a otra persona."
  if (campo.includes("numeroHoja")) return "Ese número de hoja ya lo tiene otro perito."
  if (campo.includes("numero")) return "Ya existe una pericia con ese número."
  return "Ese valor ya existe y no puede repetirse."
}

async function cicloDe(pedido: unknown) {
  const { ciclos, vigente } = await ciclosRefrendo()
  return elegirCiclo(pedido, ciclos, vigente)
}

/* ═══ POST ═══════════════════════════════════════════════════════════════ */

export async function POST(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))

  if (b.accion === "perito") return altaPerito(yo, b)
  if (b.accion === "restaurar") return restaurar(yo, b)

  // Coordinadores: catálogo general, sin perito
  if (b.accion === "fila" && b.hoja === "coordinadores") {
    const max = await prisma.coordinadorPericia.aggregate({ _max: { numero: true } })
    const fila = await prisma.coordinadorPericia.create({
      data: { numero: (max._max.numero ?? 0) + 1, pericia: "Nueva pericia", coordinador: null, estatus: "VACANTE" },
    })
    await registrarCambio(yo, { entidad: "coordinadores", entidadId: fila.id, accion: "CREAR", resumen: `Agregó la pericia No. ${fila.numero}` })
    return NextResponse.json({ fila: { ...fila, updatedAt: undefined } }, { status: 201 })
  }

  const perito = await prisma.usuario.findFirst({ where: { id: String(b.usuarioId ?? ""), rol: "PERITO" }, select: { id: true, nombre: true } })
  if (!perito) return err("Perito no encontrado.", 404)

  const [anioS, mesS] = hoyMx().split("-")
  const anio = Number(anioS), mes = Number(mesS)
  const firma = `Capturado en plataforma por ${yo.nombre}`

  if (b.accion === "fila") {
    if (!esHoja(b.hoja)) return err("Hoja no válida.")
    const hoja: HojaId = b.hoja
    const ciclo = await cicloDe(b.ciclo)
    const orden = await tabla(hoja).count({ where: { usuarioId: perito.id } })
    const data = {
      movimientos: { anio, mes, periodo: periodoDe(anio, mes), concepto: "Nuevo movimiento", contabilizar: true, anioAcreditacion: anio + 1, observaciones: firma, orden },
      adeudos: { anio, concepto: "Nuevo concepto", monto: 0, pagado: 0, ...calcularAdeudo(0, 0), notas: null, orden },
      cursos: { anio, mes: MESES[mes - 1], nombre: "Nuevo curso", estado: "ACREDITADO", anioAcreditacion: anio + 1, observaciones: firma, orden },
      pericias: { ciclo, pericia: "Nueva pericia", dictamen: "PENDIENTE", validacion: "PENDIENTE" },
    }[hoja]
    const fila = await tabla(hoja).create({ data: { usuarioId: perito.id, ...data } })
    await registrarCambio(yo, {
      peritoId: perito.id, entidad: hoja, entidadId: fila.id, accion: "CREAR",
      resumen: `Agregó una fila en ${HOJAS[hoja].titulo}${hoja === "pericias" ? ` (ciclo ${ciclo})` : ""} · ${perito.nombre}`,
    })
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
        const nota = `Abono ${dinero(total)} del ${fecha.split("-").reverse().join("/")} (${yo.nombre}).`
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
    await registrarCambio(yo, {
      peritoId: perito.id, entidad: "pago", entidadId: mov.id, accion: "CREAR", campo: "total", despues: total,
      resumen: `Registró pago de ${dinero(total)} · ${concepto}${adeudo ? ` (aplicado a «${nombreFila("adeudos", adeudo)}»)` : ""} · ${perito.nombre}`,
    })
    return NextResponse.json({ movimiento: limpio(mov), adeudo: limpio(ade) }, { status: 201 })
  }

  return err("Acción no válida.")
}

/** Alta de perito desde la hoja: crea su cuenta y su número de hoja fijo. */
async function altaPerito(yo: Actor, b: any) {
  const nombre = String(b.nombre ?? "").trim().replace(/\s+/g, " ").slice(0, 160)
  const correo = String(b.correo ?? "").trim().toLowerCase()
  const password = String(b.password ?? "")
  const opc = (v: unknown) => { const s = String(v ?? "").trim(); return s ? s.slice(0, 160) : null }
  if (nombre.length < 5) return err("Escribe el nombre completo del perito.")
  if (!correoValido(correo)) return err("Escribe un correo válido; será su usuario para entrar al portal.")
  if (password.length < 12) return err("La contraseña inicial debe tener al menos 12 caracteres.")

  const max = await prisma.usuario.aggregate({ where: { rol: "PERITO" }, _max: { numeroHoja: true } })
  try {
    const u = await prisma.usuario.create({
      data: {
        nombre, correo, password: await bcrypt.hash(password, 12), rol: "PERITO", estado: "VIGENTE",
        numeroPerito: opc(b.numeroPerito), especialidad: opc(b.especialidad), telefono: opc(b.telefono), ciudad: opc(b.ciudad),
        numeroHoja: (max._max.numeroHoja ?? 0) + 1,
        alta: Number(hoyMx().slice(0, 4)), horasMeta: 60,
      },
      select: { id: true, nombre: true, numeroHoja: true, numeroPerito: true, especialidad: true, correo: true, telefono: true, ciudad: true, cedula: true, estado: true },
    })
    await registrarCambio(yo, { peritoId: u.id, entidad: "peritos", entidadId: u.id, accion: "CREAR", resumen: `Dio de alta al perito ${u.nombre} (${etiquetaHoja(u.numeroHoja)})` })
    return NextResponse.json({ perito: u }, { status: 201 })
  } catch (e) {
    const d = duplicado(e)
    if (d) return err(d, 409)
    console.error("[hoja] alta de perito", e)
    return err("No se pudo dar de alta al perito.", 500)
  }
}

/** Vuelve a crear una fila recién borrada (botón «Deshacer»). */
async function restaurar(yo: Actor, b: any) {
  const f = b.fila
  if (!f || typeof f !== "object" || typeof f.id !== "string") return err("No hay nada que restaurar.")
  if (b.hoja === "coordinadores") {
    try {
      const fila = await prisma.coordinadorPericia.create({ data: { id: f.id, numero: Number(f.numero), pericia: String(f.pericia), coordinador: f.coordinador ?? null, estatus: String(f.estatus ?? "ASIGNADA") } })
      await registrarCambio(yo, { entidad: "coordinadores", entidadId: fila.id, accion: "CREAR", resumen: `Restauró la pericia No. ${fila.numero} (deshacer)` })
      return NextResponse.json({ fila: { ...fila, updatedAt: undefined } }, { status: 201 })
    } catch (e) { return err(duplicado(e) ?? "No se pudo restaurar.", 409) }
  }
  if (!esHoja(b.hoja)) return err("Hoja no válida.")
  const perito = await prisma.usuario.findFirst({ where: { id: String(f.usuarioId ?? ""), rol: "PERITO" }, select: { id: true, nombre: true } })
  if (!perito) return err("El perito ya no existe.", 404)
  // Solo se copian columnas conocidas del modelo, nunca campos arbitrarios
  const permitidos: Record<HojaId, string[]> = {
    movimientos: ["anio", "mes", "periodo", "concepto", "subtotal", "iva", "total", "anioAcreditacion", "observaciones", "contabilizar", "motivoNoContable", "orden"],
    adeudos: ["anio", "mes", "concepto", "monto", "pagado", "saldo", "estado", "notas", "orden"],
    cursos: ["anio", "mes", "nombre", "estado", "orden", "conceptoOriginal", "anioAcreditacion", "observaciones"],
    pericias: ["ciclo", "numero", "pericia", "coordinador", "claveRegistro", "dictamen", "observaciones", "validacion"],
  }
  const data: Record<string, unknown> = { id: f.id, usuarioId: perito.id }
  for (const k of permitidos[b.hoja as HojaId]) if (k in f) data[k] = f[k]
  try {
    const fila = await tabla(b.hoja).create({ data })
    await registrarCambio(yo, { peritoId: perito.id, entidad: b.hoja, entidadId: fila.id, accion: "CREAR", resumen: `Restauró «${nombreFila(b.hoja, fila)}» (deshacer) · ${perito.nombre}` })
    return NextResponse.json({ fila: limpio(fila) }, { status: 201 })
  } catch (e) {
    console.error("[hoja] restaurar", e)
    return err("No se pudo restaurar la fila.", 409)
  }
}

/* ═══ PATCH ══════════════════════════════════════════════════════════════ */

export async function PATCH(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string" || typeof b.campo !== "string") return err("Solicitud inválida.")

  if (b.hoja === "peritos" || b.hoja === "padron" || b.hoja === "coordinadores") return patchPlana(yo, b.hoja, b)
  if (!esHoja(b.hoja)) return err("Solicitud inválida.")

  const hoja: HojaId = b.hoja
  const col = HOJAS[hoja].columnas.find(c => c.key === b.campo)
  if (!col) return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)

  const actual = await tabla(hoja).findUnique({ where: { id: b.id } })
  if (!actual) return err("La fila ya no existe; recarga la página.", 404)

  const data: Record<string, unknown> = { [col.key]: v.valor }

  if (hoja === "movimientos") {
    const sub = col.key === "subtotal" ? v.valor as number | null : actual.subtotal
    const iva = col.key === "iva" ? v.valor as number | null : actual.iva
    if ((col.key === "subtotal" || col.key === "iva") && sub !== null) data.total = Math.round((sub + (iva ?? 0)) * 100) / 100
    if (col.key === "contabilizar") data.motivoNoContable = v.valor ? null : (actual.motivoNoContable ?? "referencia")
    // Si el periodo era el automático, se actualiza al cambiar año o mes
    if ((col.key === "anio" || col.key === "mes") && actual.periodo === periodoDe(actual.anio, actual.mes)) {
      data.periodo = periodoDe(col.key === "anio" ? v.valor as number : actual.anio, col.key === "mes" ? v.valor as number | null : actual.mes)
    }
  }
  if (hoja === "adeudos" && (col.key === "monto" || col.key === "pagado")) {
    const monto = col.key === "monto" ? (v.valor as number | null) ?? 0 : actual.monto
    const pagado = col.key === "pagado" ? (v.valor as number | null) ?? 0 : actual.pagado
    Object.assign(data, { monto, pagado }, calcularAdeudo(monto, pagado))
  }

  const fila = await tabla(hoja).update({ where: { id: b.id }, data })
  if (legible(actual[col.key]) !== legible(v.valor)) {
    const perito = await prisma.usuario.findUnique({ where: { id: actual.usuarioId }, select: { nombre: true } })
    await registrarCambio(yo, {
      peritoId: actual.usuarioId, entidad: hoja, entidadId: b.id, accion: "EDITAR", campo: col.label,
      antes: actual[col.key], despues: v.valor,
      resumen: `${NOMBRE_HOJA[hoja]} «${nombreFila(hoja, fila)}»: ${col.label} ${legible(actual[col.key]) ?? "—"} → ${legible(v.valor) ?? "—"} · ${perito?.nombre ?? ""}`,
    })
  }
  return NextResponse.json({ fila: limpio(fila) })
}

/** Celdas de las hojas planas: datos del perito, padrón del ciclo y coordinadores. */
async function patchPlana(yo: Actor, hoja: HojaPlanaId, b: any) {
  const col = HOJAS_PLANAS[hoja].columnas.find(c => c.key === b.campo)
  if (!col) return err("Columna no editable.")
  const v = interpretar(col, b.valor)
  if (!v.ok) return err(v.error)
  const cambio = (peritoId: string | null, antes: unknown, nombre: string): Cambio => ({
    peritoId, entidad: hoja, entidadId: b.id, accion: "EDITAR", campo: col.label, antes, despues: v.valor,
    resumen: `${NOMBRE_HOJA[hoja]}${nombre ? ` · ${nombre}` : ""}: ${col.label} ${legible(antes) ?? "—"} → ${legible(v.valor) ?? "—"}`,
  })

  try {
    if (hoja === "peritos") {
      const actual = await prisma.usuario.findFirst({ where: { id: b.id, rol: "PERITO" } }) as any
      if (!actual) return err("El perito ya no existe; recarga la página.", 404)
      let valor = v.valor
      if (col.key === "correo") {
        valor = String(valor).toLowerCase()
        if (!correoValido(String(valor))) return err("Escribe un correo válido.")
      }
      if (col.key === "nombre") valor = String(valor).replace(/\s+/g, " ")
      const fila = await prisma.usuario.update({
        where: { id: b.id }, data: { [col.key]: valor } as any,
        select: { id: true, nombre: true, numeroHoja: true, numeroPerito: true, especialidad: true, correo: true, telefono: true, ciudad: true, cedula: true, estado: true },
      })
      if (legible(actual[col.key]) !== legible(valor)) await registrarCambio(yo, { ...cambio(b.id, actual[col.key], fila.nombre), despues: valor })
      return NextResponse.json({ fila })
    }

    if (hoja === "padron") {
      const ciclo = await cicloDe(b.ciclo)
      const perito = await prisma.usuario.findFirst({ where: { id: b.id, rol: "PERITO" }, select: { id: true, nombre: true } })
      if (!perito) return err("El perito ya no existe; recarga la página.", 404)
      const actual = await prisma.validacionPerito.findUnique({ where: { usuarioId_ciclo: { usuarioId: b.id, ciclo } } }) as any
      const v2 = await prisma.validacionPerito.upsert({
        where: { usuarioId_ciclo: { usuarioId: b.id, ciclo } },
        create: { usuarioId: b.id, ciclo, [col.key]: v.valor } as any,
        update: { [col.key]: v.valor } as any,
      })
      const antes = actual?.[col.key] ?? (col.key === "validacion" ? "PENDIENTE" : col.key === "notas" ? null : "PENDIENTE DE VERIFICAR")
      if (legible(antes) !== legible(v.valor)) await registrarCambio(yo, { ...cambio(b.id, antes, perito.nombre), resumen: `Padrón ${ciclo} · ${perito.nombre}: ${col.label} ${legible(antes) ?? "—"} → ${legible(v.valor) ?? "—"}` })
      return NextResponse.json({ fila: { id: b.id, nombre: perito.nombre, titulo: v2.titulo, cedula: v2.cedula, validacion: v2.validacion, notas: v2.notas } })
    }

    // coordinadores
    const actual = await prisma.coordinadorPericia.findUnique({ where: { id: b.id } }) as any
    if (!actual) return err("La pericia ya no existe; recarga la página.", 404)
    const fila = await prisma.coordinadorPericia.update({ where: { id: b.id }, data: { [col.key]: v.valor } as any })
    if (legible(actual[col.key]) !== legible(v.valor)) await registrarCambio(yo, cambio(null, actual[col.key], `No. ${fila.numero} ${fila.pericia}`))
    return NextResponse.json({ fila: { ...fila, updatedAt: undefined } })
  } catch (e) {
    const d = duplicado(e)
    if (d) return err(d, 409)
    console.error("[hoja] patch plana", e)
    return err("No se pudo guardar el cambio.", 500)
  }
}

/* ═══ DELETE ═════════════════════════════════════════════════════════════ */

export async function DELETE(req: Request) {
  const yo = await sesion()
  if (!yo) return err("No autorizado", 401)
  const b = await req.json().catch(() => ({}))
  if (typeof b.id !== "string") return err("Solicitud inválida.")

  if (b.hoja === "peritos") return err("Para dar de baja a un perito cambia su Estado a SUSPENDIDO; así se conserva su expediente.")
  if (b.hoja === "padron") return err("El padrón no se borra: cambia el estado de su validación.")

  if (b.hoja === "coordinadores") {
    const actual = await prisma.coordinadorPericia.findUnique({ where: { id: b.id } })
    if (!actual) return err("La pericia ya no existe.", 404)
    await prisma.coordinadorPericia.delete({ where: { id: b.id } })
    await registrarCambio(yo, { entidad: "coordinadores", entidadId: b.id, accion: "BORRAR", antes: actual, resumen: `Eliminó la pericia No. ${actual.numero} ${actual.pericia}` })
    return NextResponse.json({ ok: true, copia: { ...actual, updatedAt: undefined } })
  }

  if (!esHoja(b.hoja)) return err("Solicitud inválida.")
  const actual = await tabla(b.hoja).findUnique({ where: { id: b.id } })
  if (!actual) return err("La fila ya no existe.", 404)
  await tabla(b.hoja).delete({ where: { id: b.id } })
  const perito = await prisma.usuario.findUnique({ where: { id: actual.usuarioId }, select: { nombre: true } })
  const monto = actual.total ?? actual.monto
  await registrarCambio(yo, {
    peritoId: actual.usuarioId, entidad: b.hoja, entidadId: b.id, accion: "BORRAR", antes: actual,
    resumen: `Eliminó ${NOMBRE_HOJA[b.hoja].toLowerCase()} «${nombreFila(b.hoja, actual)}»${typeof monto === "number" && monto ? ` (${dinero(monto)})` : ""} · ${perito?.nombre ?? ""}`,
  })
  return NextResponse.json({ ok: true, copia: limpio({ ...actual, fechaRevision: actual.fechaRevision ?? undefined }) })
}
