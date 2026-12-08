import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Tags } from "lucide-react"
import { TesHero } from "@/components/tesoreria/TesUI"
import { SELECT_TARIFA, filaTarifa } from "@/lib/tarifasServer"
import TablaTarifas from "./TablaTarifas"

export const dynamic = "force-dynamic"

export default async function TarifasPage() {
  const role = ((await auth())?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") redirect("/")
  const planes = await prisma.planPago.findMany({ orderBy: [{ activo: "desc" }, { tipo: "asc" }, { createdAt: "desc" }], select: SELECT_TARIFA })
  const filas = planes.map(filaTarifa)
  const vigentes = filas.filter(f => f.activo)
  return (
    <>
      <TesHero
        eyebrow="Tesorería · Tarifas"
        title="Tarifas y"
        highlight="planes de pago"
        sub="Precios oficiales que ven colegiados y peritos en «Planes de pago» y en «Tarifas vigentes». Cada cambio se aplica al instante y queda en el historial."
        icon={<Tags size={26} strokeWidth={1.6} />}
        figure={String(vigentes.length)}
        figureLabel={`Plan${vigentes.length !== 1 ? "es" : ""} vigente${vigentes.length !== 1 ? "s" : ""}`}
      />
      <TablaTarifas filas={filas} />
    </>
  )
}
