import ExcelJS from "exceljs"
import {
  NAVY, NAVY2, GOLD, GOLD_SOFT, OK, OK_BG, BAD, BAD_BG, WARN_BG, MUTED, MONEY,
  fill, titulo, encabezado, cuerpo, totalFila,
} from "@/lib/peritosExport"
import { type Corte, MESES, MESES_CORTOS, TZ, ymd, fechaCorta, fechaLarga, sumarDias } from "@/lib/tesoreria"

/* Corte de tesorería en Excel: resumen ejecutivo, ingresos por miembro,
   movimientos de peritos y calendario diario. Misma identidad que el libro de peritos. */

const hoyLargo = () => new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ })

function etiquetaPeriodo(c: Corte) {
  return c.desde === c.hasta ? fechaLarga(c.desde) : `del ${fechaCorta(c.desde)} al ${fechaCorta(c.hasta)}`
}

function estadoCelda(cell: ExcelJS.Cell, estado: string) {
  const tono = estado === "PAGADO" ? [OK, OK_BG] : estado === "VENCIDO" ? [BAD, BAD_BG] : ["FF906012", WARN_BG]
  cell.font = { bold: true, color: { argb: tono[0] } }
  cell.fill = fill(tono[1])
  cell.alignment = { horizontal: "center", vertical: "top" }
}

function hojaResumen(wb: ExcelJS.Workbook, c: Corte, quien: string) {
  const ws = wb.addWorksheet("RESUMEN", {
    properties: { tabColor: { argb: NAVY } },
    pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .5, right: .5, top: .6, bottom: .6, header: .3, footer: .3 } },
    headerFooter: { oddFooter: "&LCIME Veracruz · Tesorería&RPágina &P de &N" },
  })
  ws.columns = [{ width: 30 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }]
  titulo(ws, "A1:G1", "CIME VERACRUZ  |  CORTE DE TESORERÍA", `Periodo ${etiquetaPeriodo(c)} · generado el ${hoyLargo()}${quien ? ` por ${quien}` : ""}`)

  // Indicadores
  const t = c.totales
  const kpis: [string, number, string][] = [
    ["Cobrado (pagos)", t.cobrado, OK],
    ["Ingresos peritos (libro)", t.peritos, NAVY],
    ["TOTAL INGRESOS", t.ingresos, NAVY],
    ["Por cobrar", t.pendiente, "FF906012"],
    ["Vencido", t.vencido, BAD],
    ["Egresos pagados", t.egresos, BAD],
    ["BALANCE", t.balance, t.balance >= 0 ? OK : BAD],
  ]
  ws.getRow(4).height = 20
  ws.getRow(5).height = 28
  kpis.forEach(([l, v, color], i) => {
    const a = ws.getCell(4, i + 1), b = ws.getCell(5, i + 1)
    a.value = l; a.font = { bold: true, size: 9, color: { argb: GOLD } }; a.fill = fill(NAVY); a.alignment = { horizontal: "center", vertical: "middle", wrapText: true }
    b.value = v; b.numFmt = MONEY; b.font = { bold: true, size: i === 2 || i === 6 ? 15 : 13, color: { argb: color } }
    b.fill = fill(i === 2 || i === 6 ? GOLD_SOFT : "FFFFFFFF"); b.alignment = { horizontal: "center", vertical: "middle" }
    b.border = { bottom: { style: "medium", color: { argb: GOLD } }, left: { style: "thin", color: { argb: "FFD9DEE8" } }, right: { style: "thin", color: { argb: "FFD9DEE8" } } }
  })
  const nota = ws.getCell("A6")
  ws.mergeCells("A6:G6")
  const pl = (n: number, s: string, p = s + "s") => `${n} ${n === 1 ? s : p}`
  nota.value = `${pl(t.operacionesCobradas, "pago cobrado", "pagos cobrados")} · ${pl(t.movimientosPeritos, "movimiento de peritos contabilizado", "movimientos de peritos contabilizados")} · ${pl(c.vencimientos.length, "vencimiento")} en el periodo · ${pl(c.eventos.length, "evento")} · ${pl(c.egresos.length, "gasto")}`
  nota.font = { italic: true, size: 9, color: { argb: MUTED } }

  // Ingresos por mes
  let r = 8
  ws.mergeCells(`A${r}:G${r}`)
  const s1 = ws.getCell(`A${r}`); s1.value = "INGRESOS, EGRESOS Y BALANCE POR MES"; s1.font = { bold: true, size: 11, color: { argb: NAVY } }
  r++
  const h = ws.getRow(r); h.values = ["Mes", "Pagos cobrados", "Peritos (libro)", "Total ingresos", "Por cobrar", "Egresos pagados", "Balance"]; encabezado(h, 1, 7)
  const meses: { k: number; anio: number; mes: number }[] = []
  for (let k = Number(c.desde.slice(0, 4)) * 12 + Number(c.desde.slice(5, 7)) - 1; k <= Number(c.hasta.slice(0, 4)) * 12 + Number(c.hasta.slice(5, 7)) - 1; k++)
    meses.push({ k, anio: Math.floor(k / 12), mes: (k % 12) + 1 })
  const primero = r + 1
  meses.forEach((m, i) => {
    const deMes = (d: Date) => { const s = ymd(d); return Number(s.slice(0, 4)) === m.anio && Number(s.slice(5, 7)) === m.mes }
    const cob = c.pagos.filter(p => p.estado === "PAGADO" && deMes(p.createdAt)).reduce((s, p) => s + p.monto, 0)
    const pen = c.pagos.filter(p => p.estado !== "PAGADO" && deMes(p.createdAt)).reduce((s, p) => s + p.monto, 0)
    const per = c.movimientos.filter(x => x.contabilizar && x.anio === m.anio && x.mes === m.mes).reduce((s, x) => s + (x.total ?? 0), 0)
    const egr = c.egresos.filter(e => e.estado === "PAGADO" && deMes(e.fecha)).reduce((s, e) => s + e.total, 0)
    const row = ws.addRow([`${MESES[m.mes - 1]} ${m.anio}`, cob, per, null, pen, egr, null])
    row.getCell(4).value = { formula: `B${row.number}+C${row.number}`, result: cob + per }
    row.getCell(7).value = { formula: `D${row.number}-F${row.number}`, result: cob + per - egr }
    cuerpo(row, 1, 7, i % 2 === 1, [2, 3, 4, 5, 6, 7])
    row.getCell(4).font = { bold: true, color: { argb: NAVY } }
    row.getCell(7).font = { bold: true, color: { argb: cob + per - egr >= 0 ? OK : BAD } }
  })
  const ult = primero + meses.length - 1
  const tot = ws.addRow(["TOTAL", ...["B", "C", "D", "E", "F", "G"].map(L => ({ formula: `SUM(${L}${primero}:${L}${ult})` }))])
  totalFila(tot, 1, 7, [2, 3, 4, 5, 6, 7])

  // Por concepto
  r = tot.number + 2
  ws.mergeCells(`A${r}:E${r}`)
  const s2 = ws.getCell(`A${r}`); s2.value = "INGRESOS POR CONCEPTO"; s2.font = { bold: true, size: 11, color: { argb: NAVY } }
  const h2 = ws.getRow(r + 1); h2.values = ["Concepto", "Operaciones", "Importe", "% del total", "Origen"]; encabezado(h2, 1, 5)
  const mapa = new Map<string, { n: number; monto: number; origen: Set<string> }>()
  const add = (k: string, monto: number, origen: string) => {
    const key = k.split("\n")[0].trim() || "Sin concepto"
    const e = mapa.get(key) ?? { n: 0, monto: 0, origen: new Set<string>() }
    e.n++; e.monto += monto; e.origen.add(origen); mapa.set(key, e)
  }
  c.pagos.filter(p => p.estado === "PAGADO").forEach(p => add(p.concepto, p.monto, "Pagos"))
  c.movimientos.filter(m => m.contabilizar).forEach(m => add(m.concepto, m.total ?? 0, "Peritos"))
  const conceptos = Array.from(mapa.entries()).sort((a, b) => b[1].monto - a[1].monto)
  const p1 = r + 2
  conceptos.forEach(([k, e], i) => {
    const row = ws.addRow([k, e.n, e.monto, t.ingresos > 0 ? e.monto / t.ingresos : 0, Array.from(e.origen).join(" / ")])
    cuerpo(row, 1, 5, i % 2 === 1, [3])
    row.getCell(2).alignment = { horizontal: "center" }
    row.getCell(4).numFmt = "0.0%"; row.getCell(4).alignment = { horizontal: "right" }
  })
  if (!conceptos.length) ws.addRow(["Sin ingresos en el periodo"]).getCell(1).font = { italic: true, color: { argb: MUTED } }
  else {
    const u = p1 + conceptos.length - 1
    const tt = ws.addRow(["TOTAL", { formula: `SUM(B${p1}:B${u})` }, { formula: `SUM(C${p1}:C${u})` }, { formula: `SUM(D${p1}:D${u})` }, ""])
    totalFila(tt, 1, 5, [3]); tt.getCell(4).numFmt = "0.0%"
  }

  // Firmas
  const f = ws.rowCount + 4
  for (const [col, txt] of [["A", "Elaboró · Tesorería"], ["D", "Vo. Bo. · Presidencia"]] as const) {
    const end = col === "A" ? "B" : "E"
    ws.mergeCells(`${col}${f}:${end}${f}`)
    const cell = ws.getCell(`${col}${f}`)
    cell.value = txt; cell.alignment = { horizontal: "center" }; cell.font = { size: 9, color: { argb: MUTED } }
    cell.border = { top: { style: "thin", color: { argb: NAVY } } }
  }
}

function hojaPagos(wb: ExcelJS.Workbook, c: Corte) {
  const ws = wb.addWorksheet("INGRESOS COLEGIADOS", { views: [{ state: "frozen", ySplit: 3 }], properties: { tabColor: { argb: OK } }, pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  ws.columns = [{ width: 13 }, { width: 22 }, { width: 36 }, { width: 11 }, { width: 11 }, { width: 40 }, { width: 15 }, { width: 13 }, { width: 13 }]
  titulo(ws, "A1:I1", `PAGOS REGISTRADOS · ${etiquetaPeriodo(c).toUpperCase()}`)
  const h = ws.getRow(3); h.values = ["Fecha", "Folio", "Miembro", "Tipo", "Número", "Concepto", "Monto", "Estado", "Vencimiento"]; encabezado(h, 1, 9)
  c.pagos.forEach((p, i) => {
    const row = ws.addRow([
      fechaCorta(ymd(p.createdAt)), p.folio, p.usuario.nombre, p.usuario.rol === "PERITO" ? "Perito" : "Colegiado",
      p.usuario.numeroColegiado ?? p.usuario.numeroPerito ?? "", p.concepto, p.monto, p.estado,
      p.vencimiento ? fechaCorta(ymd(p.vencimiento)) : "",
    ])
    cuerpo(row, 1, 9, i % 2 === 1, [7])
    estadoCelda(row.getCell(8), p.estado)
  })
  const a = 4, b = 3 + Math.max(1, c.pagos.length)
  if (!c.pagos.length) ws.addRow(["Sin pagos en el periodo"]).getCell(1).font = { italic: true, color: { argb: MUTED } }
  const tot = ws.addRow(["", "", "", "", "", "TOTAL COBRADO", { formula: `SUMIF(H${a}:H${b},"PAGADO",G${a}:G${b})` }, "", ""])
  totalFila(tot, 1, 9, [7])
  const pen = ws.addRow(["", "", "", "", "", "POR COBRAR (pendiente + vencido)", { formula: `SUMIF(H${a}:H${b},"<>PAGADO",G${a}:G${b})` }, "", ""])
  totalFila(pen, 1, 9, [7]); pen.getCell(7).font = { bold: true, color: { argb: BAD } }
  ws.autoFilter = { from: "A3", to: `I${b}` }
}

function hojaPeritos(wb: ExcelJS.Workbook, c: Corte) {
  const ws = wb.addWorksheet("MOVIMIENTOS PERITOS", { views: [{ state: "frozen", ySplit: 3 }], properties: { tabColor: { argb: GOLD } }, pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  ws.columns = [{ width: 14 }, { width: 34 }, { width: 12 }, { width: 50 }, { width: 14 }, { width: 12 }, { width: 14 }, { width: 13 }, { width: 36 }]
  titulo(ws, "A1:I1", `MOVIMIENTOS DE PERITOS · ${etiquetaPeriodo(c).toUpperCase()}`)
  const h = ws.getRow(3); h.values = ["Periodo", "Perito", "No. perito", "Concepto / movimiento", "Subtotal", "IVA", "Total", "Contabiliza", "Observaciones"]; encabezado(h, 1, 9)
  c.movimientos.forEach((m, i) => {
    const row = ws.addRow([
      m.mes ? `${MESES_CORTOS[m.mes - 1]} ${m.anio}` : m.periodo, m.usuario.nombre, m.usuario.numeroPerito ?? "",
      m.concepto.replace(/\s*\n\s*/g, " · "), m.subtotal, m.iva, m.total, m.contabilizar ? "Sí" : "No", m.observaciones ?? "",
    ])
    cuerpo(row, 1, 9, i % 2 === 1, [5, 6, 7])
    row.getCell(8).alignment = { horizontal: "center", vertical: "top" }
    if (!m.contabilizar) row.eachCell(cell => { cell.font = { italic: true, color: { argb: MUTED } } })
  })
  const a = 4, b = 3 + Math.max(1, c.movimientos.length)
  if (!c.movimientos.length) ws.addRow(["Sin movimientos de peritos en el periodo"]).getCell(1).font = { italic: true, color: { argb: MUTED } }
  const tot = ws.addRow(["", "", "", "TOTAL CONTABILIZADO",
    { formula: `SUMIF(H${a}:H${b},"Sí",E${a}:E${b})` }, { formula: `SUMIF(H${a}:H${b},"Sí",F${a}:F${b})` }, { formula: `SUMIF(H${a}:H${b},"Sí",G${a}:G${b})` }, "", ""])
  totalFila(tot, 1, 9, [5, 6, 7])
  ws.autoFilter = { from: "A3", to: `I${b}` }
}

function hojaEgresos(wb: ExcelJS.Workbook, c: Corte) {
  const ws = wb.addWorksheet("EGRESOS", { views: [{ state: "frozen", ySplit: 3 }], properties: { tabColor: { argb: BAD } }, pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  ws.columns = [{ width: 13 }, { width: 28 }, { width: 34 }, { width: 16 }, { width: 44 }, { width: 14 }, { width: 13 }, { width: 14 }, { width: 13 }, { width: 38 }]
  titulo(ws, "A1:J1", `EGRESOS · ${etiquetaPeriodo(c).toUpperCase()}`)
  const h = ws.getRow(3); h.values = ["Fecha", "Categoría", "Proveedor", "RFC", "Concepto", "Subtotal", "IVA", "Total", "Estado", "Folio fiscal (UUID)"]; encabezado(h, 1, 10)
  c.egresos.forEach((e, i) => {
    const row = ws.addRow([fechaCorta(ymd(e.fecha)), e.categoria, e.proveedor, e.rfc ?? "", e.concepto, e.subtotal, e.iva, e.total, e.estado, e.uuid ?? ""])
    cuerpo(row, 1, 10, i % 2 === 1, [6, 7, 8])
    estadoCelda(row.getCell(9), e.estado)
  })
  const a = 4, b = 3 + Math.max(1, c.egresos.length)
  if (!c.egresos.length) ws.addRow(["Sin gastos en el periodo"]).getCell(1).font = { italic: true, color: { argb: MUTED } }
  const tot = ws.addRow(["", "", "", "", "TOTAL PAGADO", { formula: `SUMIF(I${a}:I${b},"PAGADO",F${a}:F${b})` }, { formula: `SUMIF(I${a}:I${b},"PAGADO",G${a}:G${b})` }, { formula: `SUMIF(I${a}:I${b},"PAGADO",H${a}:H${b})` }, "", ""])
  totalFila(tot, 1, 10, [6, 7, 8])
  const pen = ws.addRow(["", "", "", "", "POR PAGAR", "", "", { formula: `SUMIF(I${a}:I${b},"PENDIENTE",H${a}:H${b})` }, "", ""])
  totalFila(pen, 1, 10, [8]); pen.getCell(8).font = { bold: true, color: { argb: BAD } }
  ws.autoFilter = { from: "A3", to: `J${b}` }
}

function hojaCalendario(wb: ExcelJS.Workbook, c: Corte) {
  const ws = wb.addWorksheet("CALENDARIO", { views: [{ state: "frozen", ySplit: 3 }], properties: { tabColor: { argb: NAVY2 } } })
  ws.columns = [{ width: 14 }, { width: 12 }, { width: 15 }, { width: 12 }, { width: 16 }, { width: 46 }, { width: 46 }]
  titulo(ws, "A1:G1", `CALENDARIO FINANCIERO · ${etiquetaPeriodo(c).toUpperCase()}`)
  const h = ws.getRow(3); h.values = ["Fecha", "Día", "Cobrado", "Operaciones", "Vence (por cobrar)", "Vencimientos", "Eventos"]; encabezado(h, 1, 7)
  let i = 0
  for (let d = c.desde; d <= c.hasta; d = sumarDias(d, 1)) {
    const cob = c.pagos.filter(p => p.estado === "PAGADO" && ymd(p.createdAt) === d)
    const ven = c.vencimientos.filter(p => p.vencimiento && ymd(p.vencimiento) === d)
    const ev = c.eventos.filter(e => ymd(e.fecha) === d)
    if (!cob.length && !ven.length && !ev.length) continue
    const dia = new Date(`${d}T12:00:00-06:00`).toLocaleDateString("es-MX", { weekday: "long", timeZone: TZ })
    const row = ws.addRow([
      fechaCorta(d), dia, cob.reduce((s, p) => s + p.monto, 0), cob.length, ven.reduce((s, p) => s + p.monto, 0),
      ven.map(p => `${p.usuario.nombre} — ${p.concepto}`).join("\n"),
      ev.map(e => `${e.hora} · ${e.titulo} (${e.lugar})`).join("\n"),
    ])
    cuerpo(row, 1, 7, i++ % 2 === 1, [3, 5])
    row.getCell(4).alignment = { horizontal: "center", vertical: "top" }
    if (ven.length) row.getCell(5).font = { bold: true, color: { argb: BAD } }
  }
  if (!i) ws.addRow(["Sin actividad en el periodo"]).getCell(1).font = { italic: true, color: { argb: MUTED } }
  else {
    const tot = ws.addRow(["TOTAL", "", { formula: `SUM(C4:C${3 + i})` }, { formula: `SUM(D4:D${3 + i})` }, { formula: `SUM(E4:E${3 + i})` }, "", ""])
    totalFila(tot, 1, 7, [3, 5])
  }
}

export async function generarCorte(c: Corte, quien = "") {
  const wb = new ExcelJS.Workbook()
  wb.creator = "CIME Veracruz · Tesorería"
  wb.created = new Date()
  wb.title = `Corte de tesorería ${c.desde} a ${c.hasta}`
  hojaResumen(wb, c, quien)
  hojaPagos(wb, c)
  hojaPeritos(wb, c)
  hojaEgresos(wb, c)
  hojaCalendario(wb, c)
  return Buffer.from(await wb.xlsx.writeBuffer())
}
