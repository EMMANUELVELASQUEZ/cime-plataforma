/**
 * Libros de Tesorería editables tipo Excel: Pagos y Facturas.
 * Definición de columnas compartida por la interfaz y por la API que guarda cada celda.
 */
import type { Columna } from "@/lib/hojaPeritos"

export const ESTADOS_PAGO = ["PENDIENTE", "PAGADO", "VENCIDO", "CANCELADO"] as const
export const ESTADOS_FACTURA = ["PENDIENTE", "EMITIDA", "CANCELADA"] as const

/** Catálogos del SAT más usados por el Colegio (CFDI 4.0). */
export const USO_CFDI: Record<string, string> = {
  G01: "Adquisición de mercancías", G03: "Gastos en general", D10: "Servicios educativos (colegiaturas)",
  I08: "Otra maquinaria y equipo", S01: "Sin efectos fiscales", CP01: "Pagos",
}
export const METODO_PAGO: Record<string, string> = { PUE: "Pago en una sola exhibición", PPD: "Pago en parcialidades o diferido" }
export const FORMA_PAGO: Record<string, string> = {
  "01": "Efectivo", "02": "Cheque nominativo", "03": "Transferencia electrónica", "04": "Tarjeta de crédito",
  "28": "Tarjeta de débito", "99": "Por definir",
}
export const REGIMEN: Record<string, string> = {
  "601": "General de Ley Personas Morales", "603": "Personas Morales sin fines de lucro", "605": "Sueldos y salarios",
  "606": "Arrendamiento", "612": "Actividades empresariales y profesionales", "616": "Sin obligaciones fiscales",
  "621": "Incorporación fiscal", "625": "Plataformas tecnológicas", "626": "Régimen Simplificado de Confianza",
}
const op = (m: Record<string, string>) => Object.keys(m)

export const COLS_PAGOS: Columna[] = [
  { key: "folio", label: "Folio", tipo: "texto", ancho: 180, requerido: true, ayuda: "Único. Se genera solo al agregar un pago; puedes cambiarlo por el de tu recibo." },
  { key: "fecha", label: "Fecha", tipo: "fecha", ancho: 104, requerido: true },
  { key: "miembro", label: "Miembro", tipo: "calculado", ancho: 230 },
  { key: "tipo", label: "Tipo", tipo: "calculado", ancho: 92 },
  { key: "concepto", label: "Concepto", tipo: "texto", ancho: 300, requerido: true },
  { key: "monto", label: "Importe", tipo: "dinero", ancho: 122, requerido: true, suma: true },
  { key: "estado", label: "Estado", tipo: "opcion", ancho: 118, opciones: ESTADOS_PAGO, requerido: true },
  { key: "vencimiento", label: "Vence", tipo: "fecha", ancho: 104, ayuda: "Fecha límite de pago (opcional)" },
  { key: "comprobante", label: "Comprobante", tipo: "calculado", ancho: 124 },
  { key: "factura", label: "Factura", tipo: "calculado", ancho: 130 },
]

export const COLS_FACTURAS: Columna[] = [
  { key: "serie", label: "Serie", tipo: "texto", ancho: 64 },
  { key: "folio", label: "Folio", tipo: "texto", ancho: 82, requerido: true },
  { key: "fechaEmision", label: "Emisión", tipo: "fecha", ancho: 104, requerido: true },
  { key: "estado", label: "Estado", tipo: "opcion", ancho: 112, opciones: ESTADOS_FACTURA, requerido: true },
  { key: "rfc", label: "RFC receptor", tipo: "texto", ancho: 142, requerido: true, ayuda: "12 caracteres (moral) o 13 (física). Público en general: XAXX010101000" },
  { key: "razonSocial", label: "Razón social / nombre", tipo: "texto", ancho: 250, requerido: true, ayuda: "Tal como aparece en la Constancia de Situación Fiscal, sin régimen societario" },
  { key: "codigoPostal", label: "C.P. fiscal", tipo: "texto", ancho: 82 },
  { key: "regimen", label: "Régimen", tipo: "opcion", ancho: 96, opciones: op(REGIMEN), etiquetas: REGIMEN },
  { key: "concepto", label: "Concepto", tipo: "texto", ancho: 260, requerido: true },
  { key: "subtotal", label: "Subtotal", tipo: "dinero", ancho: 112, suma: true },
  { key: "iva", label: "IVA", tipo: "dinero", ancho: 100, suma: true },
  { key: "total", label: "Total", tipo: "dinero", ancho: 120, suma: true, ayuda: "Se calcula como Subtotal + IVA" },
  { key: "usoCfdi", label: "Uso CFDI", tipo: "opcion", ancho: 86, opciones: op(USO_CFDI), etiquetas: USO_CFDI, requerido: true },
  { key: "metodoPago", label: "Método", tipo: "opcion", ancho: 78, opciones: op(METODO_PAGO), etiquetas: METODO_PAGO, requerido: true },
  { key: "formaPago", label: "Forma", tipo: "opcion", ancho: 72, opciones: op(FORMA_PAGO), etiquetas: FORMA_PAGO, requerido: true },
  { key: "uuid", label: "Folio fiscal (UUID)", tipo: "texto", ancho: 300, ayuda: "Se llena solo al subir el XML timbrado" },
  { key: "pago", label: "Pago ligado", tipo: "calculado", ancho: 170 },
  { key: "archivos", label: "PDF · XML", tipo: "calculado", ancho: 132 },
  { key: "notas", label: "Notas", tipo: "texto", ancho: 220 },
]

export const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/
export const UUID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/

/** Validaciones fiscales extra (además del tipo de columna). Devuelve el valor normalizado o un error. */
export function validarFiscal(campo: string, valor: unknown): { ok: true; valor: unknown } | { ok: false; error: string } {
  if (valor === null || valor === undefined || valor === "") return { ok: true, valor: campo === "serie" ? "" : valor }
  const s = String(valor).trim()
  if (campo === "rfc") {
    const r = s.toUpperCase().replace(/[\s-]/g, "")
    return RFC_RE.test(r) ? { ok: true, valor: r } : { ok: false, error: "El RFC no es válido (12 o 13 caracteres, p. ej. XAXX010101000)." }
  }
  if (campo === "uuid") {
    const u = s.toUpperCase()
    return UUID_RE.test(u) ? { ok: true, valor: u } : { ok: false, error: "El folio fiscal (UUID) debe tener el formato XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX." }
  }
  if (campo === "codigoPostal") return /^\d{5}$/.test(s) ? { ok: true, valor: s } : { ok: false, error: "El código postal fiscal debe tener 5 dígitos." }
  if (campo === "serie") return /^[A-Za-z0-9-]{0,25}$/.test(s) ? { ok: true, valor: s.toUpperCase() } : { ok: false, error: "La serie solo admite letras, números y guiones." }
  if (campo === "razonSocial") return { ok: true, valor: s.toUpperCase().replace(/\s+/g, " ") }
  return { ok: true, valor }
}

export const redondear = (n: number) => Math.round(n * 100) / 100
export const claveMiembro = (u: { rol: string; numeroColegiado?: string | null; numeroPerito?: string | null; numeroHoja?: number | null }) =>
  u.rol === "PERITO"
    ? (u.numeroPerito ? `CIME-PER-${u.numeroPerito}` : u.numeroHoja ? `PERITO ${String(u.numeroHoja).padStart(2, "0")}` : "Perito")
    : u.numeroColegiado ? `CIME-VER-${u.numeroColegiado}` : "Colegiado"

/* ── Libro de Egresos ───────────────────────────────────────────────────── */

export const ESTADOS_EGRESO = ["PAGADO", "PENDIENTE", "CANCELADO"] as const
/** Categorías del gasto (rubros del estado de resultados del Colegio). */
export const CATEGORIAS_EGRESO = [
  "Renta", "Servicios (luz, agua, internet, teléfono)", "Sueldos y honorarios", "Papelería y oficina", "Cursos y eventos",
  "Mantenimiento", "Equipo y mobiliario", "Software y suscripciones", "Comisiones bancarias", "Impuestos y derechos",
  "Cuotas a federaciones", "Publicidad y difusión", "Viáticos y traslados", "Otros gastos",
] as const

export const COLS_EGRESOS: Columna[] = [
  { key: "fecha", label: "Fecha", tipo: "fecha", ancho: 104, requerido: true },
  { key: "categoria", label: "Categoría", tipo: "opcion", ancho: 190, opciones: CATEGORIAS_EGRESO, requerido: true },
  { key: "proveedor", label: "Proveedor", tipo: "texto", ancho: 230, requerido: true },
  { key: "rfc", label: "RFC proveedor", tipo: "texto", ancho: 142, ayuda: "Opcional. 12 caracteres (moral) o 13 (física)" },
  { key: "concepto", label: "Concepto", tipo: "texto", ancho: 270, requerido: true },
  { key: "formaPago", label: "Forma", tipo: "opcion", ancho: 76, opciones: op(FORMA_PAGO), etiquetas: FORMA_PAGO, requerido: true },
  { key: "referencia", label: "Referencia", tipo: "texto", ancho: 130, ayuda: "No. de cheque, de transferencia o de operación" },
  { key: "subtotal", label: "Subtotal", tipo: "dinero", ancho: 112, suma: true },
  { key: "iva", label: "IVA", tipo: "dinero", ancho: 100, suma: true },
  { key: "total", label: "Total", tipo: "dinero", ancho: 120, suma: true, ayuda: "Se calcula como Subtotal + IVA (puedes corregirlo si hay retenciones)" },
  { key: "estado", label: "Estado", tipo: "opcion", ancho: 112, opciones: ESTADOS_EGRESO, requerido: true },
  { key: "uuid", label: "Folio fiscal (UUID)", tipo: "texto", ancho: 300, ayuda: "Se llena solo al subir el XML de la factura del proveedor" },
  { key: "archivos", label: "PDF · XML", tipo: "calculado", ancho: 132 },
  { key: "notas", label: "Notas", tipo: "texto", ancho: 220 },
]

/* ── Tarifas (planes de pago) ───────────────────────────────────────────── */

export const TIPOS_PLAN = ["ANUALIDAD", "REFRENDO", "OTRO"] as const
export const ETQ_TIPO_PLAN: Record<string, string> = { ANUALIDAD: "Anualidad", REFRENDO: "Refrendo", OTRO: "Otro" }

export const COLS_TARIFAS: Columna[] = [
  { key: "nombre", label: "Nombre del plan", tipo: "texto", ancho: 260, requerido: true, ayuda: "Así lo ven colegiados y peritos, p. ej. «Anualidad CIME 2027»" },
  { key: "tipo", label: "Tipo", tipo: "opcion", ancho: 120, opciones: TIPOS_PLAN, etiquetas: ETQ_TIPO_PLAN, requerido: true },
  { key: "descripcion", label: "Descripción", tipo: "texto", ancho: 320 },
  { key: "monto", label: "Precio sin IVA", tipo: "dinero", ancho: 130, requerido: true, ayuda: "Precio antes de impuestos" },
  { key: "iva", label: "Causa IVA", tipo: "bool", ancho: 96, ayuda: "Sí = al pagar se agrega 16 % de IVA" },
  { key: "total", label: "Total a pagar", tipo: "calculado", ancho: 130 },
  { key: "activo", label: "Vigente", tipo: "bool", ancho: 90, ayuda: "Solo los planes vigentes se muestran a colegiados y peritos" },
  { key: "solicitudes", label: "Solicitudes", tipo: "calculado", ancho: 100 },
]
