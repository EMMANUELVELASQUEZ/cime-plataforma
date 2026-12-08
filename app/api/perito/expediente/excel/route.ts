import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { cargarExpedientes, cargarCoordinadores } from "@/lib/peritosData"
import { generarLibro } from "@/lib/peritosExport"
import { ciclosRefrendo } from "@/lib/ejercicios"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/perito/expediente/excel → expediente individual del perito con sesión (solo sus datos). */
export async function GET() {
  const session = await auth()
  const user = session?.user as any
  if (user?.role !== "PERITO" || !user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  // Solo el expediente del propio perito (el número de hoja es fijo y viene en su registro).
  const { vigente } = await ciclosRefrendo()
  const data = await cargarExpedientes([user.id], vigente)
  if (!data.length) return NextResponse.json({ error: "Expediente no encontrado" }, { status: 404 })

  const buf = await generarLibro(data, await cargarCoordinadores(), { individual: true, ciclo: vigente })
  const archivo = `Mi_Expediente_CIME_${data[0].nombre}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_")
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
