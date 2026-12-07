import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { cargarExpedientes, cargarCoordinadores } from "@/lib/peritosData"
import { generarLibro } from "@/lib/peritosExport"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/perito/expediente/excel → expediente individual del perito con sesión (solo sus datos). */
export async function GET() {
  const session = await auth()
  const user = session?.user as any
  if (user?.role !== "PERITO" || !user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  // Se carga el padrón completo solo para conservar el número de hoja («PERITO NN») del libro;
  // al archivo únicamente se exporta el expediente del propio perito.
  const data = (await cargarExpedientes()).filter(p => p.id === user.id)
  if (!data.length) return NextResponse.json({ error: "Expediente no encontrado" }, { status: 404 })

  const buf = await generarLibro(data, await cargarCoordinadores(), { individual: true })
  const archivo = `Mi_Expediente_CIME_${data[0].nombre}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_")
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
