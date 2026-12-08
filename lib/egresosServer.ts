import { prisma } from "@/lib/prisma"
import { ymd, mediodia } from "@/lib/tesoreria"
import { interpretar } from "@/lib/hojaPeritos"
import { COLS_EGRESOS, CATEGORIAS_EGRESO, ESTADOS_EGRESO, FORMA_PAGO, validarFiscal, redondear } from "@/lib/libros"
import type { DatosCfdi } from "@/lib/cfdi"

export const SELECT_EGRESO = {
  id: true, fecha: true, categoria: true, concepto: true, proveedor: true, rfc: true, formaPago: true, referencia: true,
  subtotal: true, iva: true, total: true, estado: true, uuid: true, notas: true,
  archivos: { select: { id: true, tipo: true, nombre: true, bytes: true } },
} as const

export function filaEgreso(e: any) {
  return {
    id: e.id, fecha: ymd(e.fecha), categoria: e.categoria, concepto: e.concepto, proveedor: e.proveedor, rfc: e.rfc,
    formaPago: e.formaPago, referencia: e.referencia, subtotal: e.subtotal, iva: e.iva, total: e.total, estado: e.estado,
    uuid: e.uuid, notas: e.notas,
    archivos: (e.archivos ?? []).map((a: any) => ({ id: a.id, tipo: a.tipo, nombre: a.nombre, bytes: a.bytes })),
  }
}
export type FilaEgreso = ReturnType<typeof filaEgreso>

export function duplicadoEgreso(e: any): string | null {
  if (e?.code !== "P2002") return null
  return String(e?.meta?.target ?? "").includes("uuid") ? "Ese folio fiscal (UUID) ya está registrado en otro egreso." : "Ese valor ya existe y no puede repetirse."
}

const CLAVES: [RegExp, (typeof CATEGORIAS_EGRESO)[number]][] = [
  [/renta|arrendamiento/i, "Renta"],
  [/\bcfe\b|energ[ií]a el[eé]ctrica|luz|agua|internet|telmex|tel[eé]fon|izzi|totalplay|megacable/i, "Servicios (luz, agua, internet, teléfono)"],
  [/honorario|n[oó]mina|sueldo|asimilado/i, "Sueldos y honorarios"],
  [/papeler|t[oó]ner|cartucho|oficina|office depot|lumen/i, "Papelería y oficina"],
  [/software|licencia|suscripci|hosting|dominio|google|microsoft|adobe|zoom/i, "Software y suscripciones"],
  [/comisi[oó]n/i, "Comisiones bancarias"],
  [/mantenimiento|reparaci|limpieza|pintura|plomer|electricista/i, "Mantenimiento"],
  [/curso|evento|banquete|coffee|alimentos|sal[oó]n/i, "Cursos y eventos"],
  [/publicidad|impresi[oó]n de lonas|difusi[oó]n|facebook|meta platforms/i, "Publicidad y difusión"],
  [/gasolina|combustible|hospedaje|hotel|vi[aá]tico|autob[uú]s|vuelo|peaje|casetas/i, "Viáticos y traslados"],
  [/computadora|laptop|impresora|mueble|silla|escritorio|proyector/i, "Equipo y mobiliario"],
]

/** Categoría del gasto: la última usada con ese proveedor, o una deducida del concepto. */
export async function categoriaSugerida(rfc: string | null, texto: string): Promise<string> {
  if (rfc) {
    const prev = await prisma.egreso.findFirst({ where: { rfc }, orderBy: { createdAt: "desc" }, select: { categoria: true } })
    if (prev) return prev.categoria
  }
  return CLAVES.find(([re]) => re.test(texto))?.[1] ?? "Otros gastos"
}

const opcion = <T extends readonly string[]>(lista: T, v: unknown, def: T[number]) => ((lista as readonly unknown[]).includes(v) ? (v as T[number]) : def)

/** Datos de un egreso nuevo validados (también lo usa la importación de XML). */
export async function validarEgreso(b: any): Promise<{ data: any } | { error: string }> {
  const t = (v: unknown) => String(v ?? "").trim()
  const proveedor = t(b.proveedor).replace(/\s+/g, " ").slice(0, 300)
  if (proveedor.length < 2) return { error: "Escribe el nombre del proveedor." }
  const concepto = t(b.concepto).slice(0, 600)
  if (concepto.length < 3) return { error: "Escribe el concepto del gasto." }
  const rfc = t(b.rfc) ? validarFiscal("rfc", t(b.rfc)) : { ok: true as const, valor: null }; if (!rfc.ok) return { error: rfc.error }
  const uuid = t(b.uuid) ? validarFiscal("uuid", t(b.uuid)) : { ok: true as const, valor: null }; if (!uuid.ok) return { error: uuid.error }
  const fecha = interpretar(COLS_EGRESOS.find(c => c.key === "fecha")!, t(b.fecha) || ymd(new Date())); if (!fecha.ok) return { error: fecha.error }
  const subtotal = Number(b.subtotal ?? 0), iva = b.iva === undefined || b.iva === "" ? 0 : Number(b.iva)
  if (!Number.isFinite(subtotal) || subtotal < 0 || !Number.isFinite(iva) || iva < 0) return { error: "Revisa el subtotal y el IVA." }
  const total = b.total !== undefined && b.total !== "" && Number.isFinite(Number(b.total)) ? redondear(Number(b.total)) : redondear(subtotal + iva)
  if (total <= 0) return { error: "El total del gasto debe ser mayor a cero." }
  const categoria = (CATEGORIAS_EGRESO as readonly string[]).includes(b.categoria) ? b.categoria : await categoriaSugerida(rfc.valor as string | null, `${proveedor} ${concepto}`)
  return {
    data: {
      fecha: mediodia(String(fecha.valor)), categoria, concepto, proveedor, rfc: rfc.valor, uuid: uuid.valor,
      formaPago: t(b.formaPago) in FORMA_PAGO ? t(b.formaPago) : "03", referencia: t(b.referencia).slice(0, 80) || null,
      subtotal: redondear(subtotal), iva: redondear(iva), total,
      estado: opcion(ESTADOS_EGRESO, b.estado, "PAGADO"), notas: t(b.notas).slice(0, 600) || null,
    },
  }
}

/** Campos del egreso que trae el CFDI del proveedor (el emisor del XML es el proveedor). */
export function egresoDeCfdi(c: DatosCfdi, actual?: { concepto: string; proveedor: string }) {
  const generico = (s?: string) => !s || /^(gasto|nuevo gasto|egreso|proveedor)?$/i.test(s.trim())
  return {
    fecha: c.fechaEmision ? mediodia(c.fechaEmision) : undefined,
    rfc: c.emisorRfc || undefined, uuid: c.uuid,
    formaPago: c.formaPago in FORMA_PAGO ? c.formaPago : undefined,
    subtotal: c.subtotal, iva: c.iva, total: c.total,
    ...(c.emisorNombre && (!actual || generico(actual.proveedor)) ? { proveedor: c.emisorNombre } : {}),
    ...(!actual || generico(actual.concepto) ? { concepto: c.concepto } : {}),
  }
}

export const avisosEgresoCfdi = (c: DatosCfdi) => [
  c.tipoComprobante === "E" && "El XML es una nota de crédito (Egreso): revisa si debe restarse en lugar de registrarse como gasto.",
  c.tipoComprobante !== "I" && c.tipoComprobante !== "E" && `El XML es de tipo «${({ P: "Pago (complemento)", T: "Traslado", N: "Nómina" } as Record<string, string>)[c.tipoComprobante] ?? c.tipoComprobante}», no una factura de gasto.`,
  !c.uuid && "El XML no está timbrado (no trae folio fiscal UUID).",
].filter(Boolean) as string[]
