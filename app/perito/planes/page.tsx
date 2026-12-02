import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import PlanesView, { type PlanConSolicitud } from "@/app/dashboard/planes/PlanesView"

export const dynamic = "force-dynamic"

export default async function PeritoPlanesPage() {
  const session = await auth()
  if (!session) redirect("/login")
  const user = session.user as any
  if (user?.role !== "PERITO") redirect("/")
  const userId = user.id as string
  const userName: string = user.name ?? "Perito"

  const planes = await prisma.planPago.findMany({
    where: { activo: true },
    orderBy: { createdAt: "asc" },
    include: {
      solicitudes: {
        where: { usuarioId: userId },
        select: { id: true, estado: true, createdAt: true },
      },
    },
  })

  const serialized: PlanConSolicitud[] = JSON.parse(JSON.stringify(planes))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Planes de pago</h1>
          <p>Refrendos y cuotas del colegio. Revisa el total con IVA antes de solicitar tu inscripción.</p>
        </div>
      </div>
      <PlanesView planes={serialized} userId={userId} userName={userName} />
    </>
  )
}
