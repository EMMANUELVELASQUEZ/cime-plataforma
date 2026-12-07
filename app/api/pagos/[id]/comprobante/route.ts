import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { parseComprobante } from "@/lib/comprobantes"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/pagos/:id/comprobante[?descargar=1] → archivo del comprobante (dueño, ADMIN o tesorería). */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await auth()
  const user = session?.user as any
  if (!user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const staff = user.role === "ADMIN" || user.role === "CONTADOR_TESORERO"

  const pago = await prisma.pago.findUnique({ where: { id: params.id }, select: { usuarioId: true, folio: true, comprobante: true } })
  if (!pago || (!staff && pago.usuarioId !== user.id)) return NextResponse.json({ error: "Comprobante no encontrado" }, { status: 404 })

  const c = parseComprobante(pago.comprobante)
  if (!c) return NextResponse.json({ error: "Este pago no tiene comprobante" }, { status: 404 })
  if (!c.url.startsWith("data:")) return NextResponse.redirect(c.url)

  const coma = c.url.indexOf(",")
  const mime = c.url.slice(5, coma).split(";")[0] || c.tipo || "application/octet-stream"
  const buf = Buffer.from(c.url.slice(coma + 1), "base64")
  const descargar = new URL(req.url).searchParams.has("descargar")
  const nombre = c.nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_") || `comprobante_${pago.folio}`

  return new NextResponse(buf, {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(buf.length),
      "Content-Disposition": `${descargar ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
