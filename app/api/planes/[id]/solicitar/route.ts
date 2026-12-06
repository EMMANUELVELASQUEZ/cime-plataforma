import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { desgloseIva, mxn, IVA_PCT } from "@/lib/iva"

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  const userId = (session.user as any)?.id
  const userName: string = (session.user as any)?.name ?? "Colegiado/a"
  try {
    const plan = await prisma.planPago.findUnique({ where: { id: params.id } })
    if (!plan || !plan.activo)
      return NextResponse.json({ error: "Plan no disponible" }, { status: 404 })

    const body = await req.json().catch(() => ({}))
    const d = desgloseIva(plan.monto, plan.iva)
    if (d.aplicaIva && body?.aceptaIva !== true)
      return NextResponse.json(
        { error: `Debes confirmar que el total a pagar es ${mxn(d.total)} (IVA ${IVA_PCT}% incluido).` },
        { status: 400 },
      )

    // Constancia de que la persona vio y aceptó el importe con IVA
    const ahora = new Date()
    const constanciaIva = d.aplicaIva
      ? `Aceptó en la plataforma el total con IVA: ${mxn(d.subtotal)} + IVA ${IVA_PCT}% ${mxn(d.iva)} = ${mxn(d.total)} MXN ` +
        `(${ahora.toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short" })}).`
      : null

    const solicitud = await prisma.solicitudPlan.upsert({
      where:  { planId_usuarioId: { planId: params.id, usuarioId: userId } },
      create: { planId: params.id, usuarioId: userId, estado: "PENDIENTE", notas: constanciaIva },
      update: { estado: "PENDIENTE", notas: constanciaIva },
    })

    //  3 notificaciones profesionales a la administración 
    const fecha = ahora.toLocaleDateString("es-MX", {
      weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/Mexico_City",
    })
    const hora = ahora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" })

    await prisma.mensaje.createMany({
      data: [
        {
          usuarioId: userId,
          deAdmin: false,
          leido: false,
          contenido:
            ` SOLICITUD DE INSCRIPCIÓN — ${plan.nombre}\n\n` +
            `${userName} ha enviado una solicitud formal de inscripción al plan "${plan.nombre}" ` +
            `desde la plataforma del CIME Veracruz.\n\n` +
            `Fecha: ${fecha} a las ${hora}.`,
        },
        {
          usuarioId: userId,
          deAdmin: false,
          leido: false,
          contenido:
            ` DETALLE DEL PLAN SOLICITADO\n\n` +
            `• Plan: ${plan.nombre}\n` +
            `• Tipo: ${plan.tipo}\n` +
            (d.aplicaIva
              ? `• Precio del plan: ${mxn(d.subtotal)}\n` +
                `• IVA (${IVA_PCT}%): ${mxn(d.iva)}\n` +
                `• TOTAL A PAGAR: ${mxn(d.total)} MXN\n` +
                `• El/la solicitante confirmó haber leído el total con IVA.\n`
              : `• Total a pagar: ${mxn(d.total)} MXN (no causa IVA)\n`) +
            (plan.descripcion ? `• Descripción: ${plan.descripcion}\n` : "") +
            `\nEstado actual: PENDIENTE de atención.`,
        },
        {
          usuarioId: userId,
          deAdmin: false,
          leido: false,
          contenido:
            ` SOLICITUD DE CONTACTO\n\n` +
            `${userName} solicita ser contactado/a para coordinar los detalles ` +
            `de su inscripción al plan "${plan.nombre}".\n\n` +
            `Por favor, comuníquese con el/la interesado/a a través de esta plataforma ` +
            `o por vía telefónica para confirmar el proceso. Gracias.`,
        },
      ],
    })
    // 

    return NextResponse.json(solicitud, { status: 201 })
  } catch {
    return NextResponse.json({ error: "Error al procesar solicitud" }, { status: 500 })
  }
}
