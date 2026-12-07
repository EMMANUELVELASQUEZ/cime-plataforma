import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { CICLO_REFRENDO } from "@/lib/peritosExcel"
import { HOJA_IDS, type HojaId } from "@/lib/hojaPeritos"
import HojaPeritos, { type PeritoHoja } from "./HojaPeritos"

export const dynamic = "force-dynamic"

const sinFechas = <T extends Record<string, any>>(f: T) => { const { createdAt, updatedAt, fechaRevision, ...r } = f; return r }

export default async function HojaPeritosPage({ searchParams }: { searchParams: { perito?: string; hoja?: string } }) {
  const session = await auth()
  if (!session) redirect("/login")
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const peritos = await prisma.usuario.findMany({
    where: { rol: "PERITO" },
    orderBy: { nombre: "asc" },
    select: {
      id: true, nombre: true, numeroPerito: true, estado: true,
      movimientosPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      pagosCurso: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      formacionPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
      evaluacionesPerito: { where: { ciclo: CICLO_REFRENDO }, orderBy: [{ numero: "asc" }, { claveRegistro: "asc" }] },
    },
  })

  const data: PeritoHoja[] = peritos.map(p => ({
    id: p.id, nombre: p.nombre, numeroPerito: p.numeroPerito, estado: p.estado as string,
    filas: {
      movimientos: p.movimientosPerito.map(sinFechas),
      adeudos: p.pagosCurso.map(sinFechas),
      cursos: p.formacionPerito.map(sinFechas),
      pericias: p.evaluacionesPerito.map(sinFechas),
    },
  }))

  const hoja = (HOJA_IDS as string[]).includes(searchParams.hoja ?? "") ? searchParams.hoja as HojaId : "movimientos"
  const perito = data.some(p => p.id === searchParams.perito) ? searchParams.perito! : null
  return <HojaPeritos peritos={data} hojaInicial={hoja} peritoInicial={perito} />
}
