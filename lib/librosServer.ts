import { randomBytes } from "crypto"
import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { ymd, mediodia } from "@/lib/tesoreria"
import { interpretar } from "@/lib/hojaPeritos"
import { claveMiembro, COLS_FACTURAS, ESTADOS_FACTURA, USO_CFDI, METODO_PAGO, FORMA_PAGO, REGIMEN, validarFiscal, redondear } from "@/lib/libros"
import type { Actor } from "@/lib/bitacora"
import { leerCfdi, type DatosCfdi } from "@/lib/cfdi"

/** Admin y Tesorería comparten los libros de Pagos y Facturas. */
export async function sesionTesoreria(): Promise<Actor | null> {
  const s = await auth()
  const u = s?.user as any
  if (u?.role !== "ADMIN" && u?.role !== "CONTADOR_TESORERO") return null
  const dbu = await prisma.usuario.findUnique({ where: { id: u.id }, select: { nombre: true } })
  return { id: u.id as string, nombre: dbu?.nombre ?? "Tesorería" }
}

export const err = (error: string, status = 400) => NextResponse.json({ error }, { status })
export const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })
export const folioPago = (fecha: string) => `TES-${fecha.replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`

/* ── Pagos ──────────────────────────────────────────────────────────────── */

export const SELECT_PAGO = {
  id: true, folio: true, concepto: true, monto: true, estado: true, vencimiento: true, createdAt: true, usuarioId: true,
  usuario: { select: { nombre: true, rol: true, numeroColegiado: true, numeroPerito: true, numeroHoja: true } },
  facturas: { select: { id: true, serie: true, folio: true, estado: true } },
} as const

type PagoDb = {
  id: string; folio: string; concepto: string; monto: number; estado: string; vencimiento: Date | null; createdAt: Date; usuarioId: string
  usuario: { nombre: string; rol: string; numeroColegiado: string | null; numeroPerito: string | null; numeroHoja: number | null }
  facturas: { id: string; serie: string; folio: string; estado: string }[]
}

/** Comprobantes: solo se sabe si existe y su estado de revisión (sin cargar el archivo). */
export async function infoComprobantes(ids: string[]) {
  if (!ids.length) return new Map<string, string>()
  const [con, revision, rechazado] = await Promise.all([
    prisma.pago.findMany({ where: { id: { in: ids }, comprobante: { not: null } }, select: { id: true } }),
    prisma.pago.findMany({ where: { id: { in: ids }, comprobante: { contains: '"EN_REVISION"' } }, select: { id: true } }),
    prisma.pago.findMany({ where: { id: { in: ids }, comprobante: { contains: '"RECHAZADO"' } }, select: { id: true } }),
  ])
  const m = new Map<string, string>()
  for (const p of con) m.set(p.id, "ADJUNTO")
  for (const p of rechazado) m.set(p.id, "RECHAZADO")
  for (const p of revision) m.set(p.id, "EN_REVISION")
  return m
}

export function filaPago(p: PagoDb, comprobante?: string) {
  const f = p.facturas.find(x => x.estado !== "CANCELADA") ?? p.facturas[0]
  return {
    id: p.id, folio: p.folio, fecha: ymd(p.createdAt), usuarioId: p.usuarioId,
    miembro: p.usuario.nombre, clave: claveMiembro(p.usuario), tipo: p.usuario.rol === "PERITO" ? "Perito" : "Colegiado",
    concepto: p.concepto, monto: p.monto, estado: p.estado, vencimiento: p.vencimiento ? ymd(p.vencimiento) : null,
    comprobante: comprobante ?? null,
    factura: f ? `${f.serie ? f.serie + "-" : ""}${f.folio}` : null, facturaId: f?.id ?? null, facturaEstado: f?.estado ?? null,
  }
}
export type FilaPago = ReturnType<typeof filaPago>

/* ── Facturas ───────────────────────────────────────────────────────────── */

export const SELECT_FACTURA = {
  id: true, serie: true, folio: true, uuid: true, fechaEmision: true, usuarioId: true, rfc: true, razonSocial: true,
  regimen: true, codigoPostal: true, usoCfdi: true, metodoPago: true, formaPago: true, concepto: true,
  subtotal: true, iva: true, total: true, estado: true, pagoId: true, notas: true,
  usuario: { select: { nombre: true } },
  pago: { select: { folio: true, monto: true } },
  archivos: { select: { id: true, tipo: true, nombre: true, bytes: true } },
} as const

export function filaFactura(f: any) {
  return {
    id: f.id, serie: f.serie, folio: f.folio, uuid: f.uuid, fechaEmision: ymd(f.fechaEmision), usuarioId: f.usuarioId,
    miembro: f.usuario?.nombre ?? null, rfc: f.rfc, razonSocial: f.razonSocial, regimen: f.regimen, codigoPostal: f.codigoPostal,
    usoCfdi: f.usoCfdi, metodoPago: f.metodoPago, formaPago: f.formaPago, concepto: f.concepto,
    subtotal: f.subtotal, iva: f.iva, total: f.total, estado: f.estado, notas: f.notas,
    pagoId: f.pagoId, pago: f.pago ? `${f.pago.folio}` : null, pagoMonto: f.pago?.monto ?? null,
    archivos: (f.archivos ?? []).map((a: any) => ({ id: a.id, tipo: a.tipo, nombre: a.nombre, bytes: a.bytes })),
  }
}
export type FilaFactura = ReturnType<typeof filaFactura>

/** Siguiente folio consecutivo de una serie (los folios no numéricos se ignoran). */
export async function siguienteFolio(serie: string) {
  const fs = await prisma.factura.findMany({ where: { serie }, select: { folio: true } })
  const max = fs.reduce((m, f) => (/^\d+$/.test(f.folio) ? Math.max(m, Number(f.folio)) : m), 0)
  return String(max + 1)
}

export function duplicadoFactura(e: any): string | null {
  if (e?.code !== "P2002") return null
  const t = String(e?.meta?.target ?? "")
  if (t.includes("uuid")) return "Ese folio fiscal (UUID) ya está registrado en otra factura."
  if (t.includes("folio")) return "Ya existe una factura con esa serie y folio."
  return "Ese valor ya existe y no puede repetirse."
}

const opcion = (m: Record<string, string>, v: unknown, def: string) => (typeof v === "string" && v in m ? v : def)

/** Datos de una factura nueva validados (también lo usa la importación de XML). */
export async function validarNueva(b: any): Promise<{ data: any } | { error: string }> {
  const t = (v: unknown) => String(v ?? "").trim()
  const rfc = validarFiscal("rfc", t(b.rfc)); if (!rfc.ok) return { error: rfc.error }
  if (!rfc.valor) return { error: "Escribe el RFC del receptor." }
  const razon = validarFiscal("razonSocial", t(b.razonSocial)); if (!razon.ok || !razon.valor) return { error: "Escribe la razón social o nombre del receptor." }
  const serie = validarFiscal("serie", t(b.serie)); if (!serie.ok) return { error: serie.error }
  const cp = t(b.codigoPostal) ? validarFiscal("codigoPostal", t(b.codigoPostal)) : { ok: true as const, valor: null }; if (!cp.ok) return { error: cp.error }
  const uuid = t(b.uuid) ? validarFiscal("uuid", t(b.uuid)) : { ok: true as const, valor: null }; if (!uuid.ok) return { error: uuid.error }
  const concepto = t(b.concepto).slice(0, 600); if (concepto.length < 3) return { error: "Escribe el concepto de la factura." }
  const fecha = interpretar(COLS_FACTURAS.find(c => c.key === "fechaEmision")!, t(b.fechaEmision) || ymd(new Date())); if (!fecha.ok) return { error: fecha.error }
  const subtotal = Number(b.subtotal ?? 0), iva = b.iva === undefined || b.iva === "" ? redondear(subtotal * 0.16) : Number(b.iva)
  if (!Number.isFinite(subtotal) || subtotal < 0 || !Number.isFinite(iva) || iva < 0) return { error: "Revisa el subtotal y el IVA." }
  const total = b.total !== undefined && b.total !== "" && Number.isFinite(Number(b.total)) ? redondear(Number(b.total)) : redondear(subtotal + iva)
  if (total <= 0) return { error: "El total de la factura debe ser mayor a cero." }
  let usuarioId: string | null = b.usuarioId ? String(b.usuarioId) : null
  let pagoId: string | null = b.pagoId ? String(b.pagoId) : null
  if (pagoId) {
    const p = await prisma.pago.findUnique({ where: { id: pagoId }, select: { usuarioId: true } })
    if (!p) return { error: "El pago a ligar ya no existe." }
    usuarioId ??= p.usuarioId
  }
  if (usuarioId && !(await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } }))) usuarioId = null
  const s = String(serie.valor ?? "")
  return {
    data: {
      serie: s, folio: t(b.folio).toUpperCase().slice(0, 40) || await siguienteFolio(s), uuid: uuid.valor,
      fechaEmision: mediodia(String(fecha.valor)), usuarioId, pagoId,
      rfc: rfc.valor, razonSocial: String(razon.valor).slice(0, 300), codigoPostal: cp.valor,
      regimen: t(b.regimen) in REGIMEN ? t(b.regimen) : null,
      usoCfdi: opcion(USO_CFDI, b.usoCfdi, "G03"), metodoPago: opcion(METODO_PAGO, b.metodoPago, "PUE"), formaPago: opcion(FORMA_PAGO, b.formaPago, "03"),
      concepto, subtotal: redondear(subtotal), iva: redondear(iva), total,
      estado: (ESTADOS_FACTURA as readonly string[]).includes(b.estado) ? b.estado : uuid.valor ? "EMITIDA" : "PENDIENTE",
      notas: t(b.notas).slice(0, 600) || null,
    },
  }
}


/* ── Archivos de factura (PDF y XML) ────────────────────────────────────── */


export const MAX_PDF = 4 * 1024 * 1024
export const MAX_XML = 1024 * 1024

export type ArchivoFacturaLeido = { tipo: "PDF" | "XML"; nombre: string; mime: string; bytes: number; datos: Buffer; cfdi?: DatosCfdi }

/** Lee y valida un PDF o un XML de CFDI; devuelve un mensaje legible si no se acepta. */
export async function leerArchivoFactura(f: File): Promise<ArchivoFacturaLeido | { error: string }> {
  const nombre = (f.name || "archivo").replace(/[\\/\r\n"]/g, "_").slice(0, 160)
  const ext = (nombre.split(".").pop() ?? "").toLowerCase()
  if (ext !== "pdf" && ext !== "xml") return { error: `«${nombre}»: solo se aceptan el PDF y el XML de la factura.` }
  if (f.size <= 0) return { error: `«${nombre}» está vacío.` }
  const max = ext === "pdf" ? MAX_PDF : MAX_XML
  if (f.size > max) return { error: `«${nombre}» pesa demasiado; el máximo es ${max / 1024 / 1024} MB.` }
  const datos = Buffer.from(await f.arrayBuffer())
  if (ext === "pdf") {
    if (datos.subarray(0, 5).toString() !== "%PDF-") return { error: `«${nombre}» no es un PDF válido.` }
    return { tipo: "PDF", nombre, mime: "application/pdf", bytes: datos.length, datos }
  }
  const texto = datos.toString("utf8").replace(/^﻿/, "")
  const cfdi = leerCfdi(texto)
  if ("error" in cfdi) return { error: `«${nombre}»: ${cfdi.error}` }
  return { tipo: "XML", nombre, mime: "application/xml", bytes: datos.length, datos, cfdi }
}

/** Campos de la factura que trae el CFDI (el XML timbrado es la fuente oficial). */
export function datosDeCfdi(c: DatosCfdi, actual?: { concepto: string; estado: string }) {
  const conceptoGenerico = !actual || /^(factura|nueva factura)?$/i.test(actual.concepto.trim())
  return {
    serie: c.serie, folio: c.folio || undefined, fechaEmision: c.fechaEmision ? mediodia(c.fechaEmision) : undefined,
    rfc: c.rfc, razonSocial: c.razonSocial || undefined, regimen: c.regimen && c.regimen in REGIMEN ? c.regimen : null,
    codigoPostal: c.codigoPostal && /^\d{5}$/.test(c.codigoPostal) ? c.codigoPostal : null,
    usoCfdi: c.usoCfdi in USO_CFDI ? c.usoCfdi : "G03", metodoPago: c.metodoPago in METODO_PAGO ? c.metodoPago : "PUE",
    formaPago: c.formaPago in FORMA_PAGO ? c.formaPago : "99",
    subtotal: c.subtotal, iva: c.iva, total: c.total, uuid: c.uuid,
    ...(conceptoGenerico ? { concepto: c.concepto } : {}),
    ...(c.uuid && (!actual || actual.estado === "PENDIENTE") ? { estado: "EMITIDA" } : {}),
  }
}

export const avisosCfdi = (c: DatosCfdi) => [
  c.tipoComprobante !== "I" && `El XML es de tipo «${({ E: "Egreso (nota de crédito)", P: "Pago (complemento)", T: "Traslado", N: "Nómina" } as Record<string, string>)[c.tipoComprobante] ?? c.tipoComprobante}», no de Ingreso.`,
  !c.uuid && "El XML no está timbrado (no trae folio fiscal UUID).",
].filter(Boolean) as string[]
