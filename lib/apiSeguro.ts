import { NextResponse } from "next/server"

/**
 * Convierte los errores previsibles de una ruta API en respuestas claras
 * (en lugar de un 500 genérico):
 *  - registro inexistente (Prisma P2025)         → 404
 *  - dato duplicado (P2002)                      → 409
 *  - registro ligado a otros datos (P2003/P2014) → 409
 *  - cuerpo que no es JSON / formulario inválido → 400
 * Cualquier otro error se registra en el log y responde 500.
 */
export function respuestaDeError(e: unknown, ruta = "api", mensaje500 = "Ocurrió un error en el servidor. Inténtalo de nuevo.") {
  const code = (e as { code?: string })?.code
  const msg = e instanceof Error ? e.message : ""
  if (code === "P2025") return NextResponse.json({ error: "Ese registro ya no existe. Recarga la página." }, { status: 404 })
  if (code === "P2002") return NextResponse.json({ error: "Ya existe un registro con esos datos." }, { status: 409 })
  if (code === "P2003" || code === "P2014") return NextResponse.json({ error: "No se puede completar: el registro está ligado a otros datos." }, { status: 409 })
  if (code === "P2023" || code === "P2006" || code === "P2007" || code === "P2009" || code === "P2012" || code === "P2011") return NextResponse.json({ error: "Faltan datos o tienen un formato inválido." }, { status: 400 })
  if ((e as { name?: string })?.name === "PrismaClientValidationError") return NextResponse.json({ error: "Faltan datos o tienen un formato inválido." }, { status: 400 })
  if (e instanceof SyntaxError || /Content-Type was not one of|Unexpected end of JSON|is not valid JSON/.test(msg)) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  console.error(`[${ruta}]`, e)
  return NextResponse.json({ error: mensaje500 }, { status: 500 })
}

/** Envuelve un manejador de ruta: `export const PATCH = seguro(_PATCH)` */
export function seguro<A extends unknown[]>(fn: (...a: A) => Promise<Response> | Response, ruta?: string) {
  return async (...a: A): Promise<Response> => {
    try { return await fn(...a) }
    catch (e) {
      // Errores internos de Next.js (render dinámico, redirect, notFound) deben propagarse
      if (typeof (e as { digest?: unknown })?.digest === "string") throw e
      return respuestaDeError(e, ruta)
    }
  }
}
