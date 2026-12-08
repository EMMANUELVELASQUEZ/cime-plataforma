/**
 * Recordatorio de pago que Tesorería o Administración envía a un miembro
 * por la mensajería interna del portal (Mensaje con deAdmin = true).
 */

/** Primera línea de todo recordatorio: sirve para encontrar el último enviado. */
export const PREFIJO_RECORDATORIO = "Recordatorio de pago"

/** Horas mínimas entre dos recordatorios al mismo miembro (evita envíos dobles). */
export const ESPERA_RECORDATORIO_H = 12

export type PagoRecordatorio = { folio: string; concepto: string; monto: number; estado: string; vencimiento: Date | null }

const dinero = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
const dia = (d: Date) => d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })

export function textoRecordatorio(nombre: string, pagos: PagoRecordatorio[]) {
  const total = pagos.reduce((s, p) => s + p.monto, 0)
  const n = pagos.length
  const lineas = pagos.map(p => {
    const extra = p.estado === "VENCIDO" ? " (vencido)" : p.vencimiento ? ` (vence el ${dia(p.vencimiento)})` : ""
    return `• ${p.concepto} — ${dinero(p.monto)}${extra} · Folio ${p.folio}`
  })
  return [
    PREFIJO_RECORDATORIO,
    "",
    `Estimado(a) ${nombre}:`,
    "",
    `Le recordamos que tiene ${n === 1 ? "un pago pendiente" : `${n} pagos pendientes`} con el Colegio:`,
    ...lineas,
    "",
    `Total por cubrir: ${dinero(total)}`,
    "",
    "Puede consultar el detalle y subir su comprobante en la sección de Pagos del portal. Si ya realizó el pago, le agradecemos enviarnos su comprobante para registrarlo.",
    "",
    "Atentamente,",
    "Tesorería · CIME Veracruz",
  ].join("\n")
}
