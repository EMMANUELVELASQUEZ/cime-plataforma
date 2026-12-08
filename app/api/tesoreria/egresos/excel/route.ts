import { prisma } from "@/lib/prisma"
import { COLS_EGRESOS, FORMA_PAGO } from "@/lib/libros"
import { ymd } from "@/lib/tesoreria"
import { libroExcel, respuestaExcel } from "@/lib/librosExcel"
import { sesionTesoreria, err } from "@/lib/librosServer"
import { SELECT_EGRESO, filaEgreso } from "@/lib/egresosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET ?anio=AAAA → Libro de Egresos en Excel. */
export async function GET(req: Request) {
  if (!(await sesionTesoreria())) return err("No autorizado", 401)
  const anio = Number(new URL(req.url).searchParams.get("anio"))
  const where = anio >= 2000 && anio <= 2100 ? { fecha: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}
  const es = await prisma.egreso.findMany({ where, orderBy: { fecha: "asc" }, select: SELECT_EGRESO })
  const filas = es.map(filaEgreso)
  const columnas = COLS_EGRESOS.map(c =>
    c.key === "formaPago" ? { ...c, ancho: 170, exportar: (f: any) => (f.formaPago ? `${f.formaPago} · ${FORMA_PAGO[f.formaPago] ?? ""}` : "") }
    : c.key === "archivos" ? { ...c, exportar: (f: any) => f.archivos.map((a: any) => a.tipo).join(" · ") }
    : c)
  const buf = await libroExcel({
    hoja: "Egresos", titulo: `CIME Veracruz · Libro de Egresos${anio ? ` ${anio}` : ""}`,
    subtitulo: `Generado el ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · ${filas.length} gastos (los CANCELADOS se incluyen; filtra la columna Estado)`,
    columnas, filas,
  })
  return respuestaExcel(buf, `CIME_Libro_Egresos${anio ? "_" + anio : ""}_${ymd(new Date())}.xlsx`)
}
