import { prisma } from "@/lib/prisma"
import { COLS_PAGOS } from "@/lib/libros"
import { ymd } from "@/lib/tesoreria"
import { libroExcel, respuestaExcel } from "@/lib/librosExcel"
import { sesionTesoreria, err, SELECT_PAGO, filaPago, infoComprobantes } from "@/lib/librosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET ?anio=AAAA → Libro de Pagos en Excel (todos los años si no se indica). */
export async function GET(req: Request) {
  if (!(await sesionTesoreria())) return err("No autorizado", 401)
  const anio = Number(new URL(req.url).searchParams.get("anio"))
  const where = anio >= 2000 && anio <= 2100 ? { createdAt: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}
  const ps = await prisma.pago.findMany({ where, orderBy: { createdAt: "asc" }, select: SELECT_PAGO })
  const comp = await infoComprobantes(ps.map(p => p.id))
  const filas = ps.map(p => filaPago(p, comp.get(p.id)))
  const REV: Record<string, string> = { ADJUNTO: "Sí", EN_REVISION: "En revisión", RECHAZADO: "Rechazado" }
  const columnas = [
    ...COLS_PAGOS.slice(0, 3), { key: "clave", label: "Clave", tipo: "texto" as const, ancho: 120 }, ...COLS_PAGOS.slice(3),
  ].map(c => c.key === "comprobante" ? { ...c, exportar: (f: any) => (f.comprobante ? REV[f.comprobante] : "") } : c)
  const buf = await libroExcel({
    hoja: "Pagos", titulo: `CIME Veracruz · Libro de Pagos${anio ? ` ${anio}` : ""}`,
    subtitulo: `Generado el ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · ${filas.length} pagos`,
    columnas, filas,
  })
  return respuestaExcel(buf, `CIME_Libro_Pagos${anio ? "_" + anio : ""}_${ymd(new Date())}.xlsx`)
}
