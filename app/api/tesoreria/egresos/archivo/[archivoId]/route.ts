import { prisma } from "@/lib/prisma"
import { responderArchivo } from "@/lib/aula"
import { sesionTesoreria } from "@/lib/librosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Muestra o descarga el PDF/XML de un gasto (solo Tesorería y Admin). */
export async function GET(req: Request, { params }: { params: { archivoId: string } }) {
  if (!(await sesionTesoreria())) return new Response("No autorizado", { status: 401 })
  const a = await prisma.archivoEgreso.findUnique({ where: { id: params.archivoId } })
  if (!a) return new Response("No encontrado", { status: 404 })
  return responderArchivo({ nombre: a.nombre, tipo: a.mime, bytes: a.bytes, datos: a.datos }, new URL(req.url).searchParams.has("descargar") || a.tipo === "XML")
}
