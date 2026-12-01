import { cargarExpedientes, cargarCoordinadores, claveBase, SITUACION, type Expediente } from "@/lib/peritosData"

/* ──────────────────────────────────────────────────────────────────────────
   «Libro de expedientes de peritos»: réplica en la plataforma de cada hoja del
   libro CIME_Expedientes_Peritos (mismas columnas, títulos y cálculos).
   ────────────────────────────────────────────────────────────────────────── */

export type Valor = string | number | null
export type Fila = Record<string, Valor>

export type TipoCol = "texto" | "multilinea" | "dinero" | "entero" | "anio" | "chip" | "fecha" | "enlace"
export interface Columna {
  k: string
  t: string
  tipo?: TipoCol
  total?: boolean
  filtro?: boolean
  min?: number
  /** Edición en línea con lista de opciones (guarda en la API de tesorería). */
  edit?: { api: "validacion" | "evaluacion" | "coordinador"; campo: string; opciones: string[] }
}

export const HOJAS = [
  { id: "concentrado",   nombre: "Concentrado ejecutivo",   excel: "CONCENTRADO EJECUTIVO" },
  { id: "base",          nombre: "Base histórica",          excel: "BASE HISTÓRICA" },
  { id: "expedientes",   nombre: "Expedientes individuales", excel: "PERITO 01 … PERITO NN" },
  { id: "padron",        nombre: "Padrón 2027",             excel: "PADRÓN 2027" },
  { id: "evaluaciones",  nombre: "Evaluaciones 2027",       excel: "EVALUACIONES 2027" },
  { id: "coordinadores", nombre: "Coordinadores oficiales", excel: "COORDINADORES OFICIALES" },
  { id: "cursos",        nombre: "Cursos 2025-2026",        excel: "CURSOS 2025-2026" },
] as const
export type HojaId = (typeof HOJAS)[number]["id"]

export const OPC = {
  documento: ["PENDIENTE DE VERIFICAR", "VERIFICADO", "NO ENTREGADO"],
  validacion: ["PENDIENTE", "VALIDADO", "RECHAZADO"],
  dictamen: ["PENDIENTE", "APROBADO", "NO APROBADO"],
  estatus: ["ASIGNADA", "EN REVISIÓN", "VACANTE"],
}

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const ordenMes = (m: string | null) => { const i = MESES.findIndex(x => x.toLowerCase() === (m ?? "").toLowerCase()); return i < 0 ? 99 : i }
const fecha = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)

export async function cargarLibro() {
  const [exp, coords] = await Promise.all([cargarExpedientes(), cargarCoordinadores()])
  const coordPorNumero = new Map(coords.map(c => [c.numero, c]))

  /* CONCENTRADO EJECUTIVO */
  const concentrado = {
    columnas: [
      { k: "ingeniero", t: "Ingeniero", tipo: "enlace", min: 240 },
      { k: "inv2025", t: "Inversión 2025", tipo: "dinero", total: true },
      { k: "inv2026", t: "Inversión 2026", tipo: "dinero", total: true },
      { k: "acumulado", t: "Acumulado", tipo: "dinero", total: true },
      { k: "movimientos", t: "Movimientos", tipo: "entero", total: true },
      { k: "hoja", t: "Hoja individual", tipo: "texto" },
      { k: "situacion", t: "Situación de pagos", tipo: "chip", filtro: true },
    ] as Columna[],
    filas: exp.map(p => ({
      _id: p.id, _href: `/tesorero/cobranza-peritos/${p.id}`,
      ingeniero: p.nombre, inv2025: p.inv2025, inv2026: p.inv2026, acumulado: p.acumulado,
      movimientos: p.movimientosConImporte, hoja: p.hoja, situacion: SITUACION[p.situacion].label,
    })) as Fila[],
  }

  /* BASE HISTÓRICA */
  const base = {
    columnas: [
      { k: "ingeniero", t: "Ingeniero", tipo: "enlace", filtro: true, min: 200 },
      { k: "anio", t: "Año de pago", tipo: "anio", filtro: true },
      { k: "mes", t: "Mes orden", tipo: "entero" },
      { k: "periodo", t: "Periodo", tipo: "texto" },
      { k: "concepto", t: "Concepto / movimiento", tipo: "multilinea", min: 300 },
      { k: "subtotal", t: "Subtotal", tipo: "dinero", total: true },
      { k: "iva", t: "IVA", tipo: "dinero", total: true },
      { k: "total", t: "Total registrado", tipo: "dinero", total: true },
      { k: "acreditacion", t: "Año acreditación", tipo: "anio", filtro: true },
      { k: "observaciones", t: "Observaciones", tipo: "multilinea", min: 220 },
      { k: "contabilizar", t: "Contabilizar", tipo: "chip", filtro: true },
    ] as Columna[],
    filas: exp.flatMap(p => p.movimientos.map(m => ({
      _id: p.id, _href: `/tesorero/cobranza-peritos/${p.id}`,
      ingeniero: p.nombre, anio: m.anio, mes: m.mes, periodo: m.periodo, concepto: m.concepto,
      subtotal: m.subtotal, iva: m.iva, total: m.total, acreditacion: m.anioAcreditacion, observaciones: m.observaciones,
      contabilizar: m.contabilizar ? "Sí" : `No - ${m.motivoNoContable ?? "referencia"}`,
    }))) as Fila[],
  }

  /* PADRÓN 2027 */
  const padron = {
    columnas: [
      { k: "ingeniero", t: "Ingeniero", tipo: "enlace", min: 220 },
      { k: "inv2025", t: "Inversión 2025", tipo: "dinero", total: true },
      { k: "inv2026", t: "Inversión 2026", tipo: "dinero", total: true },
      { k: "acumulado", t: "Acumulado", tipo: "dinero", total: true },
      { k: "movimientos", t: "Movimientos", tipo: "entero", total: true },
      { k: "expediente", t: "Expediente", tipo: "texto" },
      { k: "titulo", t: "Título", tipo: "chip", filtro: true, edit: { api: "validacion", campo: "titulo", opciones: OPC.documento } },
      { k: "cedula", t: "Cédula", tipo: "chip", filtro: true, edit: { api: "validacion", campo: "cedula", opciones: OPC.documento } },
      { k: "validacion", t: "Validación CIME", tipo: "chip", filtro: true, edit: { api: "validacion", campo: "validacion", opciones: OPC.validacion } },
    ] as Columna[],
    filas: exp.map(p => ({
      _id: p.id, _href: `/tesorero/cobranza-peritos/${p.id}`,
      ingeniero: p.nombre, inv2025: p.inv2025, inv2026: p.inv2026, acumulado: p.acumulado,
      movimientos: p.movimientosConImporte, expediente: p.hoja,
      titulo: p.validacion?.titulo ?? "PENDIENTE DE VERIFICAR",
      cedula: p.validacion?.cedula ?? "PENDIENTE DE VERIFICAR",
      validacion: p.validacion?.validacion ?? "PENDIENTE",
    })) as Fila[],
  }

  /* EVALUACIONES 2027 */
  const evalFilas = exp.flatMap(p => p.evaluaciones.map(e => ({
    _id: p.id, _eval: e.id, _href: `/tesorero/cobranza-peritos/${p.id}`,
    _grupo: `${String(e.numero ?? 0).padStart(2, "0")} · ${e.pericia}`,
    no: e.numero, pericia: e.pericia,
    coordinador: e.coordinador ?? coordPorNumero.get(e.numero ?? -1)?.coordinador ?? null,
    ingeniero: p.nombre, clave: e.claveRegistro, dictamen: e.dictamen, observaciones: e.observaciones,
    fecha: fecha(e.fechaRevision), validacion: e.validacion,
  }))).sort((a, b) => (a.no ?? 99) - (b.no ?? 99) || String(a.clave).localeCompare(String(b.clave), "es", { numeric: true }))
  const evaluaciones = {
    columnas: [
      { k: "no", t: "No.", tipo: "entero" },
      { k: "pericia", t: "Pericia", tipo: "texto", filtro: true, min: 260 },
      { k: "coordinador", t: "Coordinador oficial", tipo: "texto", filtro: true, min: 180 },
      { k: "ingeniero", t: "Ingeniero", tipo: "enlace", filtro: true, min: 200 },
      { k: "clave", t: "Clave de registro", tipo: "texto" },
      { k: "dictamen", t: "Dictamen técnico", tipo: "chip", filtro: true, edit: { api: "evaluacion", campo: "dictamen", opciones: OPC.dictamen } },
      { k: "observaciones", t: "Observaciones", tipo: "multilinea" },
      { k: "fecha", t: "Fecha revisión", tipo: "fecha" },
      { k: "validacion", t: "Validación CIME", tipo: "chip", filtro: true, edit: { api: "evaluacion", campo: "validacion", opciones: OPC.validacion } },
    ] as Columna[],
    filas: evalFilas as Fila[],
  }

  /* COORDINADORES OFICIALES (+ avance de evaluaciones por pericia) */
  const coordinadores = {
    columnas: [
      { k: "no", t: "No.", tipo: "entero" },
      { k: "clave", t: "Clave", tipo: "texto" },
      { k: "pericia", t: "Pericia", tipo: "texto", min: 300 },
      { k: "coordinador", t: "Coordinador", tipo: "texto", min: 200 },
      { k: "estatus", t: "Estatus", tipo: "chip", filtro: true, edit: { api: "coordinador", campo: "estatus", opciones: OPC.estatus } },
      { k: "peritos", t: "Peritos en evaluación", tipo: "entero", total: true },
      { k: "aprobados", t: "Dictámenes aprobados", tipo: "entero", total: true },
      { k: "pendientes", t: "Por dictaminar", tipo: "entero", total: true },
    ] as Columna[],
    filas: coords.map(c => {
      const ev = evalFilas.filter(e => e.no === c.numero)
      const muestra = ev.find(e => e.clave)?.clave ?? null
      return {
        _num: c.numero, no: c.numero, clave: muestra ? claveBase(muestra) : null, pericia: c.pericia, coordinador: c.coordinador,
        estatus: c.estatus, peritos: ev.length, aprobados: ev.filter(e => e.dictamen === "APROBADO").length,
        pendientes: ev.filter(e => e.dictamen === "PENDIENTE").length,
      }
    }) as Fila[],
  }

  /* CURSOS 2025-2026 */
  const cursoFilas = exp.flatMap(p => p.cursos.map(c => ({
    _id: p.id, _href: `/tesorero/cobranza-peritos/${p.id}`,
    ingeniero: p.nombre, anio: c.anio, mes: c.mes, curso: c.nombre, concepto: c.conceptoOriginal,
    acreditacion: c.anioAcreditacion, observaciones: c.observaciones,
  })))
  const cursos = {
    columnas: [
      { k: "ingeniero", t: "Ingeniero", tipo: "enlace", filtro: true, min: 200 },
      { k: "anio", t: "Año", tipo: "anio", filtro: true },
      { k: "mes", t: "Mes", tipo: "texto", filtro: true },
      { k: "curso", t: "Nombre completo del curso", tipo: "texto", filtro: true, min: 300 },
      { k: "concepto", t: "Concepto original", tipo: "multilinea", min: 260 },
      { k: "acreditacion", t: "Año acreditación", tipo: "anio", filtro: true },
      { k: "observaciones", t: "Observaciones", tipo: "multilinea" },
    ] as Columna[],
    filas: cursoFilas as Fila[],
  }
  const resumen = new Map<string, { anio: number; mes: string | null; curso: string; asistentes: Set<string>; acreditacion: number | null }>()
  for (const c of cursoFilas) {
    const k = `${c.anio}|${c.mes}|${c.curso}`
    const r = resumen.get(k) ?? { anio: c.anio, mes: c.mes, curso: c.curso, asistentes: new Set<string>(), acreditacion: c.acreditacion }
    r.asistentes.add(c.ingeniero); resumen.set(k, r)
  }
  const cursosResumen = {
    columnas: [
      { k: "anio", t: "Año", tipo: "anio", filtro: true },
      { k: "mes", t: "Mes", tipo: "texto" },
      { k: "curso", t: "Curso", tipo: "texto", min: 340 },
      { k: "acreditacion", t: "Acredita para", tipo: "anio" },
      { k: "asistentes", t: "Peritos que lo tomaron", tipo: "entero", total: true },
    ] as Columna[],
    filas: Array.from(resumen.values())
      .sort((a, b) => a.anio - b.anio || ordenMes(a.mes) - ordenMes(b.mes) || a.curso.localeCompare(b.curso))
      .map(r => ({ anio: r.anio, mes: r.mes, curso: r.curso, acreditacion: r.acreditacion, asistentes: r.asistentes.size })) as Fila[],
  }

  return { exp, concentrado, base, padron, evaluaciones, coordinadores, cursos, cursosResumen }
}

export type Libro = Awaited<ReturnType<typeof cargarLibro>>
export type { Expediente }
