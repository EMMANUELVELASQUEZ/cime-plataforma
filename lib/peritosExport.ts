import ExcelJS from "exceljs"
import { CICLO_REFRENDO } from "@/lib/peritosExcel"
import { aniosInversion, ultimosEjercicios } from "@/lib/peritosData"
import { claveBase, SITUACION, type Expediente } from "@/lib/peritosData"

/* Paleta institucional */
export const NAVY = "FF0D2060", NAVY2 = "FF1549B8", GOLD = "FFC89B2A", GOLD_SOFT = "FFFBF3DC"
export const OK = "FF1E7B4A", OK_BG = "FFE5F5EC", BAD = "FFB42318", BAD_BG = "FFFDECEA", WARN_BG = "FFFFF4DB"
export const LINE = "FFD9DEE8", ZEBRA = "FFF6F8FC", MUTED = "FF5A6B7D"
export const MONEY = '"$"#,##0.00'

type WS = ExcelJS.Worksheet
export const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } })
const thin = { style: "thin" as const, color: { argb: LINE } }
const box: Partial<ExcelJS.Borders> = { top: thin, bottom: thin, left: thin, right: thin }

export function titulo(ws: WS, rango: string, texto: string, sub?: string) {
  ws.mergeCells(rango)
  const c = ws.getCell(rango.split(":")[0])
  c.value = texto
  c.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } }
  c.fill = fill(NAVY)
  c.alignment = { vertical: "middle", horizontal: "left", indent: 1, wrapText: true }
  ws.getRow(Number(c.row)).height = 30
  if (sub) {
    const r = Number(c.row) + 1
    const [a, b] = rango.split(":").map(x => x.replace(/\d+/g, ""))
    ws.mergeCells(`${a}${r}:${b}${r}`)
    const s = ws.getCell(`${a}${r}`)
    s.value = sub
    s.font = { size: 10, italic: true, color: { argb: GOLD } }
    s.fill = fill(NAVY2)
    s.alignment = { vertical: "middle", indent: 1 }
    ws.getRow(r).height = 18
  }
}

export function encabezado(row: ExcelJS.Row, desde = 1, hasta = row.cellCount) {
  row.height = 22
  for (let i = desde; i <= hasta; i++) {
    const c = row.getCell(i)
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 }
    c.fill = fill(NAVY)
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
    c.border = { ...box, bottom: { style: "medium", color: { argb: GOLD } } }
  }
}

export function cuerpo(row: ExcelJS.Row, desde: number, hasta: number, zebra: boolean, money: number[] = []) {
  for (let i = desde; i <= hasta; i++) {
    const c = row.getCell(i)
    c.border = box
    c.alignment = { vertical: "top", wrapText: true, ...(money.includes(i) ? { horizontal: "right" } : {}) }
    if (money.includes(i)) c.numFmt = MONEY
    if (zebra) c.fill = fill(ZEBRA)
  }
}

function situacionCelda(c: ExcelJS.Cell, pagado: boolean) {
  c.value = pagado ? "PAGÓ" : "NO PAGÓ"
  c.font = { bold: true, color: { argb: pagado ? OK : BAD } }
  c.fill = fill(pagado ? OK_BG : BAD_BG)
  c.alignment = { horizontal: "center", vertical: "top" }
}

export function totalFila(row: ExcelJS.Row, desde: number, hasta: number, money: number[]) {
  for (let i = desde; i <= hasta; i++) {
    const c = row.getCell(i)
    c.font = { bold: true, color: { argb: NAVY } }
    c.fill = fill(GOLD_SOFT)
    c.border = { ...box, top: { style: "medium", color: { argb: GOLD } } }
    if (money.includes(i)) { c.numFmt = MONEY; c.alignment = { horizontal: "right" } }
  }
}

const sinSaltos = (s: string) => s.replace(/\s*\n\s*/g, " · ")

/* ─── Hojas ─── */

function hojaConcentrado(wb: ExcelJS.Workbook, data: Expediente[], dos: [number, number]) {
  const ws = wb.addWorksheet("CONCENTRADO EJECUTIVO", { views: [{ state: "frozen", ySplit: 4 }], properties: { tabColor: { argb: NAVY } } })
  ws.columns = [{ width: 38 }, { width: 15 }, { width: 15 }, { width: 16 }, { width: 13 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 14 }]
  titulo(ws, "A1:J1", "CIME VERACRUZ  |  EXPEDIENTES HISTÓRICOS DE PERITOS",
    `Concentrado ejecutivo · generado el ${new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })}`)
  const h = ws.getRow(4)
  h.values = ["Ingeniero", `Inversión ${dos[0]}`, `Inversión ${dos[1]}`, "Acumulado", "Movimientos", "Esperado", "Registrado", "Saldo", "Situación", "Hoja individual"]
  encabezado(h, 1, 10)
  data.forEach((p, i) => {
    const r = ws.addRow([p.nombre, p.porEjercicio[dos[0]] ?? 0, p.porEjercicio[dos[1]] ?? 0, p.acumulado, p.movimientosConImporte, p.esperado, p.registrado, p.saldo, SITUACION[p.situacion].label, p.hoja])
    cuerpo(r, 1, 10, i % 2 === 1, [2, 3, 4, 6, 7, 8])
    r.getCell(5).alignment = { horizontal: "center" }
    const s = r.getCell(9)
    s.font = { bold: true, color: { argb: p.situacion === "AL_DIA" ? OK : p.situacion === "SIN_REGISTROS" ? MUTED : BAD } }
    s.alignment = { horizontal: "center" }
    const l = r.getCell(10)
    l.value = { text: p.hoja, hyperlink: `#'${p.hoja}'!A1` }
    l.font = { color: { argb: NAVY2 }, underline: true }
    l.alignment = { horizontal: "center" }
  })
  const n = data.length, a = 5, b = 4 + n
  const t = ws.addRow(["TOTAL", { formula: `SUM(B${a}:B${b})` }, { formula: `SUM(C${a}:C${b})` }, { formula: `SUM(D${a}:D${b})` }, { formula: `SUM(E${a}:E${b})` },
    { formula: `SUM(F${a}:F${b})` }, { formula: `SUM(G${a}:G${b})` }, { formula: `SUM(H${a}:H${b})` }, "", ""])
  totalFila(t, 1, 10, [2, 3, 4, 6, 7, 8])
  ws.autoFilter = { from: "A4", to: `J${b}` }
}

function hojaBase(wb: ExcelJS.Workbook, data: Expediente[]) {
  const ws = wb.addWorksheet("BASE HISTÓRICA", { views: [{ state: "frozen", ySplit: 1 }] })
  ws.columns = [{ width: 34 }, { width: 11 }, { width: 10 }, { width: 20 }, { width: 58 }, { width: 13 }, { width: 11 }, { width: 15 }, { width: 14 }, { width: 44 }, { width: 16 }]
  const h = ws.getRow(1)
  h.values = ["Ingeniero", "Año de pago", "Mes orden", "Periodo", "Concepto / movimiento", "Subtotal", "IVA", "Total registrado", "Año acreditación", "Observaciones", "Contabilizar"]
  encabezado(h, 1, 11)
  let i = 0
  for (const p of data) for (const m of p.movimientos) {
    const r = ws.addRow([p.nombre, m.anio, m.mes, m.periodo, m.concepto, m.subtotal, m.iva, m.total, m.anioAcreditacion, m.observaciones,
      m.contabilizar ? "Sí" : `No - ${m.motivoNoContable ?? "no contable"}`])
    cuerpo(r, 1, 11, i++ % 2 === 1, [6, 7, 8])
    if (!m.contabilizar) r.getCell(11).font = { italic: true, color: { argb: MUTED } }
  }
  ws.autoFilter = { from: "A1", to: `K${Math.max(1, i + 1)}` }
}

function hojaPerito(wb: ExcelJS.Workbook, p: Expediente, ciclo: number) {
  const ws = wb.addWorksheet(p.hoja, { properties: { tabColor: { argb: GOLD } }, pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  ws.columns = [{ width: 20 }, { width: 50 }, { width: 13 }, { width: 11 }, { width: 14 }, { width: 3 }, { width: 8 }, { width: 38 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 12 }, { width: 46 }]

  titulo(ws, "A1:E1", "CIME VERACRUZ · EXPEDIENTE HISTÓRICO DEL PERITO", "Control de formación, inversión y trámites")
  titulo(ws, "G1:M1", "ANÁLISIS INDIVIDUAL | INVERSIÓN Y PENDIENTES", `Comparativo de conceptos esperados vs. movimientos registrados · ${p.porAnio.map(x => x.anio).join("–") || "sin registros"}`)

  ws.mergeCells("A3:E3")
  const nom = ws.getCell("A3")
  nom.value = `Ing. ${p.nombre.replace(/^Ing\.?\s*/i, "")}`
  nom.font = { size: 16, bold: true, color: { argb: NAVY } }
  ws.getRow(3).height = 26

  // KPIs
  const kpi = (col: string, col2: string, label: string, val: number) => {
    ws.mergeCells(`${col}5:${col2}5`); ws.mergeCells(`${col}6:${col2}6`)
    const l = ws.getCell(`${col}5`), v = ws.getCell(`${col}6`)
    l.value = label; l.font = { bold: true, size: 9, color: { argb: GOLD } }; l.fill = fill(NAVY); l.alignment = { horizontal: "center" }
    v.value = val; v.numFmt = MONEY; v.font = { bold: true, size: 14, color: { argb: NAVY } }; v.fill = fill(GOLD_SOFT); v.alignment = { horizontal: "center" }
    v.border = box
  }
  const [a1, a2] = (() => { const u = ultimosEjercicios(p); return u.length > 1 ? u : [u[0] - 1, u[0]] })()
  kpi("A", "A", `INVERSIÓN ${a1}`, p.porEjercicio[a1] ?? 0)
  kpi("B", "B", `INVERSIÓN ${a2}`, p.porEjercicio[a2] ?? 0)
  kpi("C", "E", "ACUMULADO HISTÓRICO", p.acumulado)
  ws.getRow(6).height = 24

  // Historial detallado (izquierda)
  let r = 8
  const sec = (texto: string) => {
    ws.mergeCells(`A${r}:E${r}`)
    const c = ws.getCell(`A${r}`); c.value = texto
    c.font = { bold: true, color: { argb: NAVY } }; c.fill = fill(GOLD_SOFT)
    c.border = { bottom: { style: "medium", color: { argb: GOLD } } }
    r++
  }
  sec("HISTORIAL DETALLADO DE MOVIMIENTOS")
  const anios = Array.from(new Set(p.movimientos.map(m => m.anio))).sort()
  if (!anios.length) { ws.getCell(`A${r}`).value = "Sin movimientos registrados."; ws.getCell(`A${r}`).font = { italic: true, color: { argb: MUTED } }; r += 2 }
  for (const anio of anios) {
    sec(`EJERCICIO ${anio} · PROCESO DE PERITOS ${anio + 1}`)
    const h = ws.getRow(r); h.values = ["Periodo", "Concepto / movimiento", "Subtotal", "IVA", "Total"]; encabezado(h, 1, 5); r++
    const movs = p.movimientos.filter(m => m.anio === anio)
    movs.forEach((m, i) => {
      const row = ws.getRow(r++)
      row.values = [m.periodo, sinSaltos(m.concepto) + (m.contabilizar ? "" : `  (${m.motivoNoContable ?? "no contable"})`), m.subtotal, m.iva, m.total]
      cuerpo(row, 1, 5, i % 2 === 1, [3, 4, 5])
      if (!m.contabilizar) for (let c = 1; c <= 5; c++) row.getCell(c).font = { italic: true, color: { argb: MUTED } }
    })
    const t = ws.getRow(r++)
    t.values = [`TOTAL EJERCICIO ${anio}`, "", null, null, movs.filter(m => m.contabilizar).reduce((s, m) => s + (m.total ?? 0), 0)]
    totalFila(t, 1, 5, [5])
    r++
  }
  const ac = ws.getRow(r)
  ac.values = ["ACUMULADO HISTÓRICO", "", null, null, p.acumulado]
  totalFila(ac, 1, 5, [5]); ac.getCell(1).fill = fill(NAVY); ac.getCell(1).font = { bold: true, color: { argb: "FFFFFFFF" } }
  r += 2
  ws.mergeCells(`A${r}:E${r}`)
  const nota = ws.getCell(`A${r}`)
  nota.value = "Los importes se transcriben según expediente. Las certificaciones de referencia y los movimientos sin importe no se suman al acumulado."
  nota.font = { italic: true, size: 9, color: { argb: MUTED } }; nota.alignment = { wrapText: true }
  ws.getRow(r).height = 28
  const finIzq = r

  // Análisis (derecha)
  let q = 4
  const ha = ws.getRow(q); ["Año", "Curso / concepto", "Esperado $", "Registrado $", "Diferencia $", "Situación", "Observación"].forEach((v, i) => { ha.getCell(7 + i).value = v })
  encabezado(ha, 7, 13); q++
  p.analisis.forEach((a, i) => {
    const row = ws.getRow(q++)
    row.getCell(7).value = a.anio; row.getCell(8).value = a.concepto; row.getCell(9).value = a.monto
    row.getCell(10).value = a.pagado; row.getCell(11).value = a.saldo; row.getCell(13).value = a.notas
    cuerpo(row, 7, 13, i % 2 === 1, [9, 10, 11])
    row.getCell(7).alignment = { horizontal: "center", vertical: "top" }
    situacionCelda(row.getCell(12), a.estado === "PAGO" || a.saldo <= 0)
  })
  if (!p.analisis.length) { ws.getCell(`H${q}`).value = "Sin conceptos registrados."; ws.getCell(`H${q}`).font = { italic: true, color: { argb: MUTED } }; q++ }
  q++
  ws.mergeCells(`G${q}:M${q}`)
  const rc = ws.getCell(`G${q}`); rc.value = "RESUMEN DE CONTROL"; rc.font = { bold: true, color: { argb: NAVY } }; rc.fill = fill(GOLD_SOFT)
  rc.border = { bottom: { style: "medium", color: { argb: GOLD } } }; q++
  for (const [label, val, tone] of [["Esperado (conceptos)", p.esperado, NAVY], ["Registrado (pagado)", p.registrado, OK], ["Saldo pendiente", p.saldo, p.saldo > 0 ? BAD : OK]] as const) {
    ws.mergeCells(`G${q}:H${q}`)
    const l = ws.getCell(`G${q}`); l.value = label; l.font = { bold: true }; l.border = box
    const v = ws.getCell(`I${q}`); v.value = val; v.numFmt = MONEY; v.font = { bold: true, color: { argb: tone } }; v.border = box
    q++
  }
  ws.getCell(`G${q}`).value = `Conceptos pendientes: ${p.pendientes} de ${p.analisis.length}`
  ws.getCell(`G${q}`).font = { italic: true, size: 9, color: { argb: MUTED } }
  q += 2
  const hy = ws.getRow(q); hy.getCell(7).value = "Año"; hy.getCell(8).value = "Esperado"; hy.getCell(9).value = "Registrado"; hy.getCell(10).value = "Saldo"
  encabezado(hy, 7, 10); q++
  p.porAnio.forEach((y, i) => {
    const row = ws.getRow(q++)
    row.getCell(7).value = y.anio; row.getCell(8).value = y.esperado; row.getCell(9).value = y.registrado; row.getCell(10).value = y.saldo
    cuerpo(row, 7, 10, i % 2 === 1, [8, 9, 10])
  })

  // Pericias / evaluaciones (abajo)
  let e = Math.max(finIzq, q) + 2
  ws.mergeCells(`A${e}:E${e}`)
  const pt = ws.getCell(`A${e}`); pt.value = `PERICIAS · COORDINADORES Y REFRENDO ${ciclo}`
  pt.font = { bold: true, color: { argb: "FFFFFFFF" } }; pt.fill = fill(NAVY); e++
  const hp = ws.getRow(e); hp.values = ["Clave", "Pericia / especialidad", "Coordinador", "Registro", "Estatus refrendo"]; encabezado(hp, 1, 5); e++
  if (!p.evaluaciones.length) { ws.mergeCells(`A${e}:E${e}`); ws.getCell(`A${e}`).value = "Sin pericias identificadas en el padrón."; ws.getCell(`A${e}`).font = { italic: true, color: { argb: MUTED } }; e++ }
  p.evaluaciones.forEach((ev, i) => {
    const row = ws.getRow(e++)
    row.values = [claveBase(ev.claveRegistro), ev.pericia, ev.coordinador, ev.claveRegistro, ev.validacion]
    cuerpo(row, 1, 5, i % 2 === 1)
    row.getCell(5).font = { bold: true, color: { argb: ev.validacion === "VALIDADO" ? OK : GOLD } }
  })
  if (p.validacion) {
    e++
    const hv = ws.getRow(e); hv.values = ["Título", "Cédula", "Validación CIME"]; encabezado(hv, 1, 3); e++
    const v = ws.getRow(e); v.values = [p.validacion.titulo, p.validacion.cedula, p.validacion.validacion]; cuerpo(v, 1, 3, false)
  }
}

function hojaSimple(wb: ExcelJS.Workbook, nombre: string, cols: { h: string; w: number; money?: boolean }[], filas: (ExcelJS.CellValue)[][]) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] })
  ws.columns = cols.map(c => ({ width: c.w }))
  const h = ws.getRow(1); h.values = cols.map(c => c.h); encabezado(h, 1, cols.length)
  const money = cols.map((c, i) => (c.money ? i + 1 : 0)).filter(Boolean)
  filas.forEach((f, i) => cuerpo(ws.addRow(f), 1, cols.length, i % 2 === 1, money))
  ws.autoFilter = { from: "A1", to: { row: Math.max(1, filas.length + 1), column: cols.length } }
  return ws
}

/** Libro completo con el mismo formato del expediente unificado. */
export async function generarLibro(data: Expediente[], coordinadores: { numero: number; pericia: string; coordinador: string | null; estatus: string }[], opciones: { individual?: boolean; ciclo?: number } = {}) {
  const ciclo = opciones.ciclo ?? CICLO_REFRENDO
  // Dos columnas de inversión: los dos ejercicios más recientes con datos
  const ult = aniosInversion(data).slice(-2)
  const dos: [number, number] = ult.length === 2 ? [ult[0], ult[1]] : ult.length === 1 ? [ult[0] - 1, ult[0]] : [new Date().getFullYear() - 1, new Date().getFullYear()]
  const wb = new ExcelJS.Workbook()
  wb.creator = "Plataforma CIME Veracruz"
  wb.created = new Date()
  wb.title = "Expedientes de peritos"

  if (opciones.individual) {
    for (const p of data) hojaPerito(wb, p, ciclo)
    hojaBase(wb, data)
  } else {
    hojaConcentrado(wb, data, dos)
    hojaBase(wb, data)
    for (const p of data) hojaPerito(wb, p, ciclo)
  }

  hojaSimple(wb, `PADRÓN ${ciclo}`, [
    { h: "INGENIERO", w: 34 }, { h: `INVERSIÓN ${dos[0]}`, w: 15, money: true }, { h: `INVERSIÓN ${dos[1]}`, w: 15, money: true }, { h: "ACUMULADO", w: 15, money: true },
    { h: "MOVIMIENTOS", w: 13 }, { h: "EXPEDIENTE", w: 13 }, { h: "TÍTULO", w: 24 }, { h: "CÉDULA", w: 24 }, { h: "VALIDACIÓN CIME", w: 17 },
  ], data.map(p => [p.nombre, p.porEjercicio[dos[0]] ?? 0, p.porEjercicio[dos[1]] ?? 0, p.acumulado, p.movimientosConImporte, p.hoja,
    p.validacion?.titulo ?? "PENDIENTE DE VERIFICAR", p.validacion?.cedula ?? "PENDIENTE DE VERIFICAR", p.validacion?.validacion ?? "PENDIENTE"]))

  const evs = data.flatMap(p => p.evaluaciones.map(e => ({ ...e, ing: p.nombre })))
    .sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999) || (a.claveRegistro ?? "").localeCompare(b.claveRegistro ?? ""))
  hojaSimple(wb, `EVALUACIONES ${ciclo}`, [
    { h: "NO.", w: 6 }, { h: "PERICIA", w: 52 }, { h: "COORDINADOR OFICIAL", w: 30 }, { h: "INGENIERO", w: 32 }, { h: "CLAVE DE REGISTRO", w: 20 },
    { h: "DICTAMEN TÉCNICO", w: 18 }, { h: "OBSERVACIONES", w: 36 }, { h: "FECHA REVISIÓN", w: 15 }, { h: "VALIDACIÓN CIME", w: 17 },
  ], evs.map(e => [e.numero, e.pericia, e.coordinador, e.ing, e.claveRegistro, e.dictamen, e.observaciones, e.fechaRevision, e.validacion]))
    .getColumn(8).numFmt = "dd/mm/yyyy"

  hojaSimple(wb, "COORDINADORES OFICIALES", [{ h: "NO.", w: 6 }, { h: "PERICIA", w: 60 }, { h: "COORDINADOR", w: 34 }, { h: "ESTATUS", w: 14 }],
    coordinadores.map(c => [c.numero, c.pericia, c.coordinador, c.estatus]))

  hojaSimple(wb, `CURSOS ${(() => { const a = Array.from(new Set(data.flatMap(p => p.cursos.map(c => c.anio)))).sort(); return a.length ? (a.length > 1 ? `${a[0]}-${a[a.length - 1]}` : String(a[0])) : "" })()}`.trim(), [
    { h: "INGENIERO", w: 32 }, { h: "AÑO", w: 8 }, { h: "MES", w: 12 }, { h: "NOMBRE COMPLETO DEL CURSO", w: 60 }, { h: "CONCEPTO ORIGINAL", w: 50 },
    { h: "AÑO ACREDITACIÓN", w: 16 }, { h: "OBSERVACIONES", w: 30 },
  ], data.flatMap(p => p.cursos.map(c => [p.nombre, c.anio, c.mes, c.nombre, c.conceptoOriginal ? sinSaltos(c.conceptoOriginal) : null, c.anioAcreditacion, c.observaciones])))

  return Buffer.from(await wb.xlsx.writeBuffer())
}
