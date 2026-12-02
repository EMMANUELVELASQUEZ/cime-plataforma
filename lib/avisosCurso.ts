/* Avisos de curso: tipos, plataformas de reunión y formato del mensaje que reciben los inscritos. */

export const TZ = "America/Mexico_City"

export const TIPOS_AVISO = {
  AVISO:      { label: "Aviso",            tono: "info" },
  IMPORTANTE: { label: "Importante",       tono: "warn" },
  REUNION:    { label: "Reunión en línea", tono: "ok" },
} as const
export type TipoAviso = keyof typeof TIPOS_AVISO

export const PLATAFORMAS = {
  ZOOM:  { label: "Zoom",            color: "#2D8CFF" },
  MEET:  { label: "Google Meet",     color: "#00897B" },
  TEAMS: { label: "Microsoft Teams", color: "#5B5FC7" },
  OTRA:  { label: "Enlace",          color: "#64748B" },
} as const
export type Plataforma = keyof typeof PLATAFORMAS

/** Detecta la plataforma por el dominio del enlace. */
export function detectarPlataforma(url: string): Plataforma {
  try {
    const h = new URL(url).hostname.toLowerCase()
    if (h === "zoom.us" || h.endsWith(".zoom.us")) return "ZOOM"
    if (h === "meet.google.com") return "MEET"
    if (h.endsWith("teams.microsoft.com") || h.endsWith("teams.live.com")) return "TEAMS"
  } catch {}
  return "OTRA"
}

/** Solo enlaces https bien formados. */
export function enlaceValido(url: string) {
  try { const u = new URL(url); return u.protocol === "https:" && !!u.hostname.includes(".") } catch { return false }
}

export const fechaHora = (d: Date) =>
  d.toLocaleString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ })

/** Texto que llega a la bandeja de Mensajes de cada inscrito. */
export function textoMensaje(a: {
  tipo: string; titulo: string; mensaje: string; plataforma: string | null; enlace: string | null
  fechaReunion: Date | null; duracionMin: number | null; idReunion: string | null; codigoAcceso: string | null
}, curso: string) {
  const l: string[] = []
  l.push(`📢 ${a.tipo === "REUNION" ? "Reunión en línea" : a.tipo === "IMPORTANTE" ? "Aviso importante" : "Aviso"} · ${curso}`)
  l.push("", a.titulo, "", a.mensaje)
  if (a.fechaReunion) l.push("", `🗓 ${fechaHora(a.fechaReunion)}${a.duracionMin ? ` · ${a.duracionMin} min` : ""}`)
  if (a.enlace) l.push(`🔗 ${a.plataforma ? PLATAFORMAS[a.plataforma as Plataforma]?.label ?? "Enlace" : "Enlace"}: ${a.enlace}`)
  if (a.idReunion) l.push(`ID de reunión: ${a.idReunion}`)
  if (a.codigoAcceso) l.push(`Código de acceso: ${a.codigoAcceso}`)
  return l.join("\n").slice(0, 4000)
}
