import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { responderArchivo } from "@/lib/aula"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Descarga o muestra el PDF/XML de una factura: Tesorería, Admin o el propio miembro facturado. */
export async function GET(req: Request, { params }: { params: { archivoId: string } }) {
  const s = await auth()
  const u = s?.user as any
  if (!u?.id) return new Response("No autorizado", { status: 401 })
  const a = await prisma.archivoFactura.findUnique({ where: { id: params.archivoId }, include: { factura: { select: { usuarioId: true } } } })
  if (!a) return new Response("No encontrado", { status: 404 })
  const ok = u.role === "ADMIN" || u.role === "CONTADOR_TESORERO" || (a.factura.usuarioId && a.factura.usuarioId === u.id)
  if (!ok) return new Response("No autorizado", { status: 403 })
  return responderArchivo({ nombre: a.nombre, tipo: a.mime, bytes: a.bytes, datos: a.datos }, new URL(req.url).searchParams.has("descargar") || a.tipo === "XML")
}
