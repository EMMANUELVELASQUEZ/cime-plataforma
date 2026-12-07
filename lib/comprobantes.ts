/**
 * Comprobantes de pago enviados por colegiados desde la plataforma.
 *
 * Se guardan en `Pago.comprobante` como JSON, con el mismo formato que ya entiende el
 * panel de administración ({ url, nombre, tipo, bytes }) más los datos del envío y de
 * su revisión. Así no se requiere cambio de esquema ni almacenamiento externo.
 */

export const METODOS_PAGO = [
  "Transferencia SPEI",
  "Depósito bancario",
  "Pago en oficina",
  "Tarjeta de crédito / débito",
] as const

export const TIPOS_COMPROBANTE: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WEBP",
}

/** Límite del archivo ya procesado (las imágenes se optimizan en el navegador antes de enviarse). */
export const MAX_COMPROBANTE_BYTES = 4 * 1024 * 1024

export type EstadoRevision = "EN_REVISION" | "CONFIRMADO" | "RECHAZADO"

export interface Comprobante {
  url: string
  nombre: string
  tipo: string
  bytes: number
  /** Datos capturados por el colegiado al enviar. Ausentes en comprobantes subidos por el admin. */
  envio?: {
    fechaPago: string // AAAA-MM-DD
    metodo: string
    referenciaBancaria: string | null
    nota: string | null
    enviadoAt: string // ISO
    acuse: string // folio de recepción
  }
  revision?: {
    estado: EstadoRevision
    motivo?: string | null
    por?: string | null
    fecha?: string | null
  }
}

export function parseComprobante(raw: string | null | undefined): Comprobante | null {
  if (!raw) return null
  try {
    const p = JSON.parse(raw)
    if (p?.url && p?.nombre) return p as Comprobante
  } catch {}
  if (raw.startsWith("http")) return { url: raw, nombre: "comprobante", tipo: "application/octet-stream", bytes: 0 }
  return null
}

/** Estado de revisión visible para un pago: solo aplica a pagos aún no liquidados. */
export function estadoRevision(pago: { estado: string; comprobante: string | null }): EstadoRevision | null {
  const c = parseComprobante(pago.comprobante)
  if (!c?.envio) return null
  if (pago.estado === "PAGADO") return "CONFIRMADO"
  return c.revision?.estado ?? "EN_REVISION"
}

export const REVISION_UI: Record<EstadoRevision, { label: string; tone: "info" | "ok" | "bad" }> = {
  EN_REVISION: { label: "En revisión", tone: "info" },
  CONFIRMADO:  { label: "Confirmado",  tone: "ok" },
  RECHAZADO:   { label: "Rechazado",   tone: "bad" },
}

export const pesoLegible = (b: number) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })

export function fechaLarga(iso: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })
}

/* ── Mensaje estructurado ─────────────────────────────────────────────────────
 * El mensaje se guarda como texto legible (por si se ve en una pantalla que no lo
 * interpreta) y termina con un marcador que las bandejas convierten en tarjeta. */

const MARCA = /\n?⟦comprobante:([A-Za-z0-9_,-]+)⟧\s*$/

export function marcaComprobante(pagoIds: string[]) {
  return `⟦comprobante:${pagoIds.join(",")}⟧`
}

export function leerMarca(contenido: string): { texto: string; pagoIds: string[] } | null {
  const m = contenido.match(MARCA)
  if (!m) return null
  return { texto: contenido.replace(MARCA, "").trimEnd(), pagoIds: m[1].split(",").filter(Boolean) }
}

/** Texto sin el marcador, para vistas previas de conversaciones. */
export const sinMarca = (contenido: string) => contenido.replace(MARCA, "").trimEnd()
