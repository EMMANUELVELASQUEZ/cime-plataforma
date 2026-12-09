/**
 * Peticiones del navegador con manejo de errores uniforme.
 * Si el servidor responde con error (o no hay conexión) se muestra un aviso
 * en pantalla con el motivo, en lugar de fallar en silencio.
 */
export type TipoNotificacion = "error" | "ok"
export const EVENTO_NOTIFICACION = "cime:notificacion"

export function notificar(texto: string, tipo: TipoNotificacion = "error") {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(EVENTO_NOTIFICACION, { detail: { texto, tipo } }))
}

const POR_ESTADO: Record<number, string> = {
  401: "Tu sesión expiró. Vuelve a iniciar sesión.",
  403: "No tienes permiso para hacer esta acción.",
  404: "Ese registro ya no existe. Recarga la página.",
  409: "Hay un conflicto con otro registro. Recarga la página e inténtalo de nuevo.",
  413: "El archivo es demasiado grande.",
}

/** Hace la petición; devuelve la respuesta si salió bien o `null` (y avisa) si falló. */
export async function peticion(url: string, init?: RequestInit): Promise<Response | null> {
  try {
    const r = await fetch(url, init)
    if (r.ok) return r
    const j = await r.clone().json().catch(() => null)
    notificar((j && typeof j.error === "string" && j.error) || POR_ESTADO[r.status] || "No se pudo completar la acción. Inténtalo de nuevo en un momento.")
    return null
  } catch {
    notificar("Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.")
    return null
  }
}

/** Atajo para enviar JSON. */
export const peticionJson = (url: string, method: string, body?: unknown) =>
  peticion(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
