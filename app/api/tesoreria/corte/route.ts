import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { cargarCorte, esYmd, limitesMes, ymd } from "@/lib/tesoreria"
import { generarCorte } from "@/lib/tesoreriaExport"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/tesoreria/corte?desde=YYYY-MM-DD&hasta=YYYY-MM-DD  → Excel del corte (por defecto, el mes en curso). */
export async function GET(req: Request) {
  const session = await auth()
  const role = (session?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const sp = new URL(req.url).searchParams
  const mes = limitesMes(ymd(new Date()).slice(0, 7))
  const desde = esYmd(sp.get("desde")) ? sp.get("desde")! : mes.desde
  const hasta = esYmd(sp.get("hasta")) ? sp.get("hasta")! : mes.hasta
  if (desde > hasta) return NextResponse.json({ error: "La fecha inicial es posterior a la final." }, { status: 400 })
  const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000
  if (dias > 366 * 5) return NextResponse.json({ error: "El periodo máximo es de 5 años." }, { status: 400 })

  const buf = await generarCorte(await cargarCorte(desde, hasta), session?.user?.name ?? "")
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="CIME_Corte_Tesoreria_${desde}_a_${hasta}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
