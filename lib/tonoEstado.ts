const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** Color de las etiquetas de estado según su valor. */
export function tono(v: string | number | null | undefined): "ok" | "warn" | "bad" | "mute" | "info" {
  const s = norm(v)
  if (!s) return "mute"
  if (/^(si|pago|al dia|validado|verificado|aprobado|asignada)$/.test(s)) return "ok"
  if (/^no - |sin registros/.test(s)) return "mute"
  if (/rechazado|no aprobado|no entregado|vacante|con saldo|no pago/.test(s)) return "bad"
  if (/pendiente|revision|saldo menor/.test(s)) return "warn"
  return "info"
}

