import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { cargarExpedientes, cargarCoordinadores } from "@/lib/peritosData"
import { generarLibro } from "@/lib/peritosExport"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/tesoreria/peritos/excel            → libro completo (concentrado + una hoja por perito)
 *  GET /api/tesoreria/peritos/excel?perito=ID  → expediente individual */
export async function GET(req: Request) {
  const session = await auth()
  const role = (session?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const perito = new URL(req.url).searchParams.get("perito")
  const todos = await cargarExpedientes()
  const data = perito ? todos.filter(p => p.id === perito) : todos
  if (perito && !data.length) return NextResponse.json({ error: "Perito no encontrado" }, { status: 404 })

  const buf = await generarLibro(data, await cargarCoordinadores(), { individual: !!perito })
  const fecha = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })
  const base = perito
    ? `Expediente_${data[0].hoja.replace(" ", "_")}_${data[0].nombre}`
    : `CIME_Expedientes_Peritos_${fecha}`
  const archivo = base.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_")
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
