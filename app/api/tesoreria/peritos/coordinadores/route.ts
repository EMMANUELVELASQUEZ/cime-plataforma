import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { actorActual, registrarCambios, diferencias } from "@/lib/bitacora"

export const dynamic = "force-dynamic"

const ESTATUS = ["ASIGNADA", "EN REVISIÓN", "VACANTE"]
const t = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim())

/** PATCH { numero, estatus?, coordinador? } — actualiza la hoja «COORDINADORES OFICIALES». */
export async function PATCH(req: Request) {
  const s = await auth()
  const role = (s?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 403 })

  const b = await req.json().catch(() => ({}))
  const numero = Number(b.numero)
  if (!Number.isInteger(numero)) return NextResponse.json({ error: "Número de pericia no válido" }, { status: 400 })
  const estatus = t(b.estatus)
  if (estatus && !ESTATUS.includes(estatus)) return NextResponse.json({ error: "Estatus no válido" }, { status: 400 })

  const existe = await prisma.coordinadorPericia.findUnique({ where: { numero } })
  if (!existe) return NextResponse.json({ error: "Pericia no encontrada" }, { status: 404 })

  const c = await prisma.coordinadorPericia.update({
    where: { numero },
    data: { ...(estatus && { estatus }), ...("coordinador" in b && { coordinador: t(b.coordinador) }) },
  })
  await registrarCambios(await actorActual(), diferencias(
    { entidad: "coordinadores", entidadId: c.id, titulo: `Coordinador · No. ${c.numero} ${c.pericia}` },
    existe as any, c as any, { estatus: "Estatus", coordinador: "Coordinador oficial" }))
  return NextResponse.json(c)
}
