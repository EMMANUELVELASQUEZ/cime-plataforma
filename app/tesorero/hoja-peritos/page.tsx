import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { HOJA_IDS, HOJA_PLANA_IDS, type HojaTodas } from "@/lib/hojaPeritos"
import { ciclosRefrendo, elegirCiclo } from "@/lib/ejercicios"
import HojaPeritos, { type PeritoHoja, type Planas } from "./HojaPeritos"

export const dynamic = "force-dynamic"

const sinFechas = <T extends Record<string, any>>(f: T) => { const { createdAt, updatedAt, fechaRevision, ...r } = f; return r }

export default async function HojaPeritosPage({ searchParams }: { searchParams: { perito?: string; hoja?: string; ciclo?: string } }) {
  const session = await auth()
  if (!session) redirect("/login")
  const role = (session.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")

  const { ciclos, vigente } = await ciclosRefrendo()
  const ciclo = elegirCiclo(searchParams.ciclo, ciclos, vigente)

  const [peritos, coordinadores] = await Promise.all([
    prisma.usuario.findMany({
      where: { rol: "PERITO" },
      orderBy: [{ numeroHoja: "asc" }, { nombre: "asc" }],
      select: {
        id: true, nombre: true, numeroPerito: true, numeroHoja: true, estado: true,
        especialidad: true, correo: true, telefono: true, ciudad: true, cedula: true,
        movimientosPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
        pagosCurso: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
        formacionPerito: { orderBy: [{ anio: "asc" }, { orden: "asc" }] },
        evaluacionesPerito: { where: { ciclo }, orderBy: [{ numero: "asc" }, { claveRegistro: "asc" }] },
        validacionesPerito: { where: { ciclo } },
      },
    }),
    prisma.coordinadorPericia.findMany({ orderBy: { numero: "asc" } }),
  ])

  const data: PeritoHoja[] = peritos.map(p => ({
    id: p.id, nombre: p.nombre, numeroPerito: p.numeroPerito, numeroHoja: p.numeroHoja, estado: p.estado as string,
    filas: {
      movimientos: p.movimientosPerito.map(sinFechas),
      adeudos: p.pagosCurso.map(sinFechas),
      cursos: p.formacionPerito.map(sinFechas),
      pericias: p.evaluacionesPerito.map(sinFechas),
    },
  }))

  const planas: Planas = {
    peritos: peritos.map(p => ({
      id: p.id, numeroHoja: p.numeroHoja, nombre: p.nombre, numeroPerito: p.numeroPerito, especialidad: p.especialidad,
      correo: p.correo, telefono: p.telefono, ciudad: p.ciudad, cedula: p.cedula, estado: p.estado as string,
    })),
    padron: peritos.map(p => {
      const v = p.validacionesPerito[0]
      return { id: p.id, nombre: p.nombre, titulo: v?.titulo ?? "PENDIENTE DE VERIFICAR", cedula: v?.cedula ?? "PENDIENTE DE VERIFICAR", validacion: v?.validacion ?? "PENDIENTE", notas: v?.notas ?? null }
    }),
    coordinadores: coordinadores.map(c => ({ id: c.id, numero: c.numero, pericia: c.pericia, coordinador: c.coordinador, estatus: c.estatus })),
  }

  const todas = [...HOJA_IDS, ...HOJA_PLANA_IDS] as string[]
  const hoja = (todas.includes(searchParams.hoja ?? "") ? searchParams.hoja : "movimientos") as HojaTodas
  const perito = data.some(p => p.id === searchParams.perito) ? searchParams.perito! : null
  return <HojaPeritos key={ciclo} peritos={data} planas={planas} hojaInicial={hoja} peritoInicial={perito} ciclo={ciclo} ciclos={ciclos} vigente={vigente} />
}
