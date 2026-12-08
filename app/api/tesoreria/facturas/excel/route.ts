import { prisma } from "@/lib/prisma"
import { COLS_FACTURAS, USO_CFDI, METODO_PAGO, FORMA_PAGO } from "@/lib/libros"
import { ymd } from "@/lib/tesoreria"
import { libroExcel, respuestaExcel } from "@/lib/librosExcel"
import { sesionTesoreria, err, SELECT_FACTURA, filaFactura } from "@/lib/librosServer"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET ?anio=AAAA → Libro de Facturas en Excel. */
export async function GET(req: Request) {
  if (!(await sesionTesoreria())) return err("No autorizado", 401)
  const anio = Number(new URL(req.url).searchParams.get("anio"))
  const where = anio >= 2000 && anio <= 2100 ? { fechaEmision: { gte: new Date(`${anio}-01-01T06:00:00Z`), lt: new Date(`${anio + 1}-01-01T06:00:00Z`) } } : {}
  const fs = await prisma.factura.findMany({ where, orderBy: [{ fechaEmision: "asc" }, { folio: "asc" }], select: SELECT_FACTURA })
  const filas = fs.map(filaFactura)
  const cat = (m: Record<string, string>) => (f: any, k: string) => (f[k] ? `${f[k]} · ${m[f[k]] ?? ""}` : "")
  const columnas = COLS_FACTURAS.map(c =>
    c.key === "usoCfdi" ? { ...c, ancho: 200, exportar: (f: any) => cat(USO_CFDI)(f, "usoCfdi") }
    : c.key === "metodoPago" ? { ...c, ancho: 170, exportar: (f: any) => cat(METODO_PAGO)(f, "metodoPago") }
    : c.key === "formaPago" ? { ...c, ancho: 170, exportar: (f: any) => cat(FORMA_PAGO)(f, "formaPago") }
    : c.key === "archivos" ? { ...c, exportar: (f: any) => f.archivos.map((a: any) => a.tipo).join(" · ") }
    : c)
  const buf = await libroExcel({
    hoja: "Facturas", titulo: `CIME Veracruz · Libro de Facturas${anio ? ` ${anio}` : ""}`,
    subtitulo: `Generado el ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · ${filas.length} facturas (las CANCELADAS se incluyen; filtra la columna Estado)`,
    columnas, filas,
  })
  return respuestaExcel(buf, `CIME_Libro_Facturas${anio ? "_" + anio : ""}_${ymd(new Date())}.xlsx`)
}
