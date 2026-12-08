import ExcelJS from "exceljs"
import type { Columna } from "@/lib/hojaPeritos"

const NAVY = "FF0D2060", GOLD = "FFE8C060", ZEBRA = "FFF5F7FB"

/** Libro de Excel con el formato institucional: título, encabezado fijo, filtros, totales y formato de moneda. */
export async function libroExcel(o: {
  hoja: string; titulo: string; subtitulo: string
  columnas: (Columna & { exportar?: (f: any) => unknown })[]
  filas: Record<string, any>[]
}) {
  const wb = new ExcelJS.Workbook()
  wb.creator = "CIME Veracruz · Tesorería"
  wb.created = new Date()
  const ws = wb.addWorksheet(o.hoja, { views: [{ state: "frozen", ySplit: 4 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  const n = o.columnas.length
  ws.mergeCells(1, 1, 1, n); ws.mergeCells(2, 1, 2, n)
  Object.assign(ws.getCell(1, 1), { value: o.titulo, font: { bold: true, size: 14, color: { argb: "FFFFFFFF" } }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } } })
  Object.assign(ws.getCell(2, 1), { value: o.subtitulo, font: { size: 10, color: { argb: "FF55607A" } } })
  ws.getRow(1).height = 24
  const head = ws.getRow(4)
  o.columnas.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.label
    cell.font = { bold: true, color: { argb: NAVY }, size: 10 }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GOLD } }
    cell.alignment = { vertical: "middle", horizontal: c.tipo === "dinero" ? "right" : "left" }
    ws.getColumn(i + 1).width = Math.max(9, Math.round(c.ancho / 7))
    if (c.tipo === "dinero") ws.getColumn(i + 1).numFmt = '"$"#,##0.00'
    if (c.tipo === "fecha") ws.getColumn(i + 1).numFmt = "dd/mm/yyyy"
  })
  head.height = 20
  o.filas.forEach((f, r) => {
    const row = ws.getRow(5 + r)
    o.columnas.forEach((c, i) => {
      let v = c.exportar ? c.exportar(f) : f[c.key]
      if (c.tipo === "fecha" && typeof v === "string" && v) v = new Date(`${v}T12:00:00`)
      row.getCell(i + 1).value = (v ?? null) as any
    })
    if (r % 2) row.eachCell({ includeEmpty: true }, cell => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA } } })
  })
  const fin = 4 + o.filas.length
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, fin), column: n } }
  const tot = ws.getRow(fin + 1)
  tot.getCell(1).value = `TOTAL (${o.filas.length})`
  o.columnas.forEach((c, i) => {
    if (c.suma && o.filas.length) {
      const L = ws.getColumn(i + 1).letter
      tot.getCell(i + 1).value = { formula: `SUBTOTAL(9,${L}5:${L}${fin})`, result: o.filas.reduce((s, f) => s + Number(f[c.key] ?? 0), 0) }
    }
  })
  tot.font = { bold: true, color: { argb: NAVY } }
  tot.eachCell({ includeEmpty: true }, cell => { cell.border = { top: { style: "medium", color: { argb: NAVY } } } })
  return Buffer.from(await wb.xlsx.writeBuffer())
}

export const respuestaExcel = (buf: Buffer, nombre: string) => new Response(new Uint8Array(buf), {
  headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${nombre}"`,
    "Cache-Control": "no-store",
  },
})
