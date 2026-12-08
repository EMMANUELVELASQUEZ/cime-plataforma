/**
 * «Hoja de Peritos»: definición de las hojas editables (columnas, tipos y reglas de cálculo),
 * compartida por la interfaz tipo Excel y por la API que guarda cada celda.
 *
 * Las reglas reproducen el libro CIME_Expedientes_Peritos_03_04_Unificados.xlsx:
 *  - Movimientos: Total = Subtotal + IVA; solo «Suma al acumulado = Sí» cuenta para la inversión.
 *  - Pagos y adeudos: Diferencia (saldo) = Esperado − Registrado (mínimo 0);
 *    Situación = PAGÓ si hay pago registrado o no había importe que cubrir, si no NO PAGÓ.
 */

export type HojaId = "movimientos" | "adeudos" | "cursos" | "pericias"
export type TipoCol = "texto" | "entero" | "dinero" | "bool" | "opcion" | "calculado" | "fecha"

export interface Columna {
  key: string
  label: string
  tipo: TipoCol
  ancho: number
  opciones?: readonly string[]
  /** Texto que acompaña a cada opción (p. ej. «G03» → «Gastos en general»). */
  etiquetas?: Record<string, string>
  /** Valor obligatorio (no se puede dejar vacío). */
  requerido?: boolean
  min?: number
  max?: number
  /** La columna suma en los totales por perito y generales. */
  suma?: boolean
  ayuda?: string
}

export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"] as const
export const MESES_CORTOS = ["Ene.", "Feb.", "Mar.", "Abr.", "May.", "Jun.", "Jul.", "Ago.", "Sep.", "Oct.", "Nov.", "Dic."] as const
export const DICTAMEN = ["PENDIENTE", "APROBADO", "NO APROBADO"] as const
export const VALIDACION = ["PENDIENTE", "VALIDADO", "RECHAZADO"] as const
export const DOCUMENTO = ["PENDIENTE DE VERIFICAR", "VERIFICADO", "NO ENTREGADO"] as const
export const ESTATUS_COORD = ["ASIGNADA", "EN REVISIÓN", "VACANTE"] as const
export const ESTADO_PERITO = ["VIGENTE", "POR_RENOVAR", "SUSPENDIDO"] as const

export const HOJAS: Record<HojaId, { titulo: string; corto: string; descripcion: string; columnas: Columna[] }> = {
  movimientos: {
    titulo: "Movimientos", corto: "Movimientos",
    descripcion: "Historial de pagos e inversión (hoja BASE HISTÓRICA). Solo los marcados «Sí» suman al acumulado.",
    columnas: [
      { key: "anio", label: "Año", tipo: "entero", ancho: 70, requerido: true, min: 2015, max: 2100 },
      { key: "mes", label: "Mes", tipo: "entero", ancho: 58, min: 1, max: 12, ayuda: "1 a 12" },
      { key: "periodo", label: "Periodo", tipo: "texto", ancho: 120, requerido: true },
      { key: "concepto", label: "Concepto / movimiento", tipo: "texto", ancho: 340, requerido: true },
      { key: "subtotal", label: "Subtotal", tipo: "dinero", ancho: 112 },
      { key: "iva", label: "IVA", tipo: "dinero", ancho: 96 },
      { key: "total", label: "Total", tipo: "dinero", ancho: 118, suma: true, ayuda: "Se calcula como Subtotal + IVA; se puede capturar directo si no hay subtotal." },
      { key: "contabilizar", label: "Suma", tipo: "bool", ancho: 70, ayuda: "Sí = suma al acumulado; No = solo referencia" },
      { key: "anioAcreditacion", label: "Acredita", tipo: "entero", ancho: 78, min: 2015, max: 2100 },
      { key: "observaciones", label: "Observaciones", tipo: "texto", ancho: 260 },
    ],
  },
  adeudos: {
    titulo: "Pagos y adeudos", corto: "Pagos y adeudos",
    descripcion: "Análisis individual: lo esperado por cada curso o concepto contra lo registrado.",
    columnas: [
      { key: "anio", label: "Año", tipo: "entero", ancho: 70, requerido: true, min: 2015, max: 2100 },
      { key: "concepto", label: "Curso / concepto", tipo: "texto", ancho: 300, requerido: true },
      { key: "monto", label: "Esperado", tipo: "dinero", ancho: 118, suma: true },
      { key: "pagado", label: "Registrado", tipo: "dinero", ancho: 118, suma: true },
      { key: "saldo", label: "Diferencia", tipo: "calculado", ancho: 118, suma: true, ayuda: "Esperado − Registrado" },
      { key: "estado", label: "Situación", tipo: "calculado", ancho: 112 },
      { key: "notas", label: "Observación", tipo: "texto", ancho: 320 },
    ],
  },
  cursos: {
    titulo: "Cursos", corto: "Cursos",
    descripcion: "Cursos tomados por cada perito y el año en que acreditan.",
    columnas: [
      { key: "anio", label: "Año", tipo: "entero", ancho: 70, requerido: true, min: 2015, max: 2100 },
      { key: "mes", label: "Mes", tipo: "opcion", ancho: 120, opciones: MESES },
      { key: "nombre", label: "Nombre del curso", tipo: "texto", ancho: 380, requerido: true },
      { key: "anioAcreditacion", label: "Acredita", tipo: "entero", ancho: 82, min: 2015, max: 2100 },
      { key: "observaciones", label: "Observaciones", tipo: "texto", ancho: 300 },
    ],
  },
  pericias: {
    titulo: "Pericias y refrendo", corto: "Pericias",
    descripcion: "Pericias, coordinador oficial y estatus del refrendo del ciclo elegido (hoja EVALUACIONES).",
    columnas: [
      { key: "numero", label: "No.", tipo: "entero", ancho: 58, min: 1, max: 999 },
      { key: "pericia", label: "Pericia", tipo: "texto", ancho: 330, requerido: true },
      { key: "coordinador", label: "Coordinador oficial", tipo: "texto", ancho: 220 },
      { key: "claveRegistro", label: "Clave de registro", tipo: "texto", ancho: 150 },
      { key: "dictamen", label: "Dictamen técnico", tipo: "opcion", ancho: 140, opciones: DICTAMEN },
      { key: "validacion", label: "Validación CIME", tipo: "opcion", ancho: 130, opciones: VALIDACION },
      { key: "observaciones", label: "Observaciones", tipo: "texto", ancho: 260 },
    ],
  },
}

export const HOJA_IDS = Object.keys(HOJAS) as HojaId[]

/* ── Hojas «planas»: una fila por perito o por pericia (sin agrupar) ───── */

export type HojaPlanaId = "peritos" | "padron" | "coordinadores"
export type HojaTodas = HojaId | HojaPlanaId

export const HOJAS_PLANAS: Record<HojaPlanaId, { titulo: string; corto: string; descripcion: string; columnas: Columna[]; porCiclo?: boolean }> = {
  peritos: {
    titulo: "Datos de peritos", corto: "Peritos",
    descripcion: "Datos generales de cada perito. Para dar de baja a un perito cambia su Estado a SUSPENDIDO; su expediente se conserva.",
    columnas: [
      { key: "numeroHoja", label: "Hoja", tipo: "entero", ancho: 70, requerido: true, min: 1, max: 999, ayuda: "Número fijo del expediente: PERITO 01, 02…" },
      { key: "nombre", label: "Nombre completo", tipo: "texto", ancho: 280, requerido: true },
      { key: "numeroPerito", label: "No. perito", tipo: "texto", ancho: 100 },
      { key: "especialidad", label: "Especialidad", tipo: "texto", ancho: 220 },
      { key: "correo", label: "Correo (acceso)", tipo: "texto", ancho: 240, requerido: true, ayuda: "Es su usuario para entrar al portal." },
      { key: "telefono", label: "Teléfono", tipo: "texto", ancho: 130 },
      { key: "ciudad", label: "Ciudad", tipo: "texto", ancho: 130 },
      { key: "cedula", label: "Cédula", tipo: "texto", ancho: 120 },
      { key: "estado", label: "Estado", tipo: "opcion", ancho: 130, opciones: ESTADO_PERITO, requerido: true },
    ],
  },
  padron: {
    titulo: "Padrón y validación", corto: "Padrón", porCiclo: true,
    descripcion: "Validación documental del refrendo: título, cédula y validación CIME de cada perito en el ciclo elegido.",
    columnas: [
      { key: "nombre", label: "Perito", tipo: "calculado", ancho: 280 },
      { key: "titulo", label: "Título", tipo: "opcion", ancho: 190, opciones: DOCUMENTO, requerido: true },
      { key: "cedula", label: "Cédula", tipo: "opcion", ancho: 190, opciones: DOCUMENTO, requerido: true },
      { key: "validacion", label: "Validación CIME", tipo: "opcion", ancho: 150, opciones: VALIDACION, requerido: true },
      { key: "notas", label: "Notas", tipo: "texto", ancho: 320 },
    ],
  },
  coordinadores: {
    titulo: "Coordinadores oficiales", corto: "Coordinadores",
    descripcion: "Pericias del Colegio y su coordinador oficial. Agrega pericias nuevas o reasigna coordinadores.",
    columnas: [
      { key: "numero", label: "No.", tipo: "entero", ancho: 64, requerido: true, min: 1, max: 999 },
      { key: "pericia", label: "Pericia", tipo: "texto", ancho: 380, requerido: true },
      { key: "coordinador", label: "Coordinador oficial", tipo: "texto", ancho: 260 },
      { key: "estatus", label: "Estatus", tipo: "opcion", ancho: 140, opciones: ESTATUS_COORD, requerido: true },
    ],
  },
}
export const HOJA_PLANA_IDS = Object.keys(HOJAS_PLANAS) as HojaPlanaId[]
export const esPlana = (h: string): h is HojaPlanaId => (HOJA_PLANA_IDS as string[]).includes(h)

/** Definición de cualquier hoja (agrupada o plana). */
export const defHoja = (h: HojaTodas) => (esPlana(h) ? HOJAS_PLANAS[h] : HOJAS[h])

/** Etiqueta de «hoja individual»: 7 → «PERITO 07». */
export const etiquetaHoja = (n: number | null | undefined) => (n ? `PERITO ${String(n).padStart(2, "0")}` : "PERITO —")

/** Hoja «pericias» también depende del ciclo de refrendo. */
export const porCiclo = (h: HojaTodas) => h === "pericias" || h === "padron"

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const correoValido = (c: string) => CORREO_RE.test(c)

/* ── Reglas de cálculo ─────────────────────────────────────────────────── */

export function calcularAdeudo(monto: number, pagado: number) {
  const saldo = Math.max(0, Math.round((monto - pagado) * 100) / 100)
  const estado = pagado > 0 || monto <= 0 ? "PAGO" : "NO_PAGO"
  return { saldo, estado }
}

/** Etiqueta visible de la situación (la hoja muestra «Parcial» cuando hay abono con saldo). */
export function situacion(f: { estado: string; saldo: number; pagado: number }): { label: string; tone: "ok" | "warn" | "bad" } {
  if (f.estado === "PAGO" && f.saldo > 0) return { label: "PARCIAL", tone: "warn" }
  if (f.estado === "PAGO" || f.saldo <= 0) return { label: "PAGÓ", tone: "ok" }
  return { label: "NO PAGÓ", tone: "bad" }
}

export function periodoDe(anio: number, mes: number | null) {
  return mes && mes >= 1 && mes <= 12 ? `${MESES_CORTOS[mes - 1]} ${anio}` : String(anio)
}

/** Convierte lo que se escribe en una celda al valor que se guarda; devuelve un error legible si no es válido. */
export function interpretar(col: Columna, crudo: unknown): { ok: true; valor: string | number | boolean | null } | { ok: false; error: string } {
  const s = typeof crudo === "string" ? crudo.trim() : crudo
  if (col.tipo === "calculado") return { ok: false, error: `«${col.label}» se calcula automáticamente.` }
  if (s === "" || s === null || s === undefined) {
    if (col.requerido) return { ok: false, error: `«${col.label}» no puede quedar vacío.` }
    return { ok: true, valor: col.tipo === "bool" ? false : null }
  }
  switch (col.tipo) {
    case "texto": return { ok: true, valor: String(s).slice(0, 600) }
    case "fecha": {
      const f = fechaIso(String(s))
      return f ? { ok: true, valor: f } : { ok: false, error: `«${col.label}» debe ser una fecha (dd/mm/aaaa).` }
    }
    case "bool": {
      if (typeof s === "boolean") return { ok: true, valor: s }
      const v = String(s).toLowerCase()
      if (["sí", "si", "s", "true", "1", "x"].includes(v)) return { ok: true, valor: true }
      if (["no", "n", "false", "0"].includes(v)) return { ok: true, valor: false }
      return { ok: false, error: "Escribe Sí o No." }
    }
    case "opcion": {
      const v = String(s)
      const hit = col.opciones?.find(o => o.toLowerCase() === v.toLowerCase())
      return hit ? { ok: true, valor: hit } : { ok: false, error: `Elige una opción válida para «${col.label}».` }
    }
    case "entero": case "dinero": {
      const num = Number(String(s).replace(/[$,\s]/g, ""))
      if (!Number.isFinite(num)) return { ok: false, error: `«${col.label}» debe ser un número.` }
      if (col.tipo === "dinero" && num < 0) return { ok: false, error: "No se permiten importes negativos." }
      if (col.tipo === "entero" && !Number.isInteger(num)) return { ok: false, error: `«${col.label}» debe ser un número entero.` }
      if (col.min !== undefined && num < col.min) return { ok: false, error: `«${col.label}» debe ser al menos ${col.min}.` }
      if (col.max !== undefined && num > col.max) return { ok: false, error: `«${col.label}» debe ser como máximo ${col.max}.` }
      return { ok: true, valor: col.tipo === "dinero" ? Math.round(num * 100) / 100 : num }
    }
  }
}

/** «2026-12-08», «08/12/2026» u «8-12-26» → «2026-12-08» (o null si no es una fecha real). */
export function fechaIso(v: string): string | null {
  const t = v.trim()
  let a: number, m: number, d: number
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/)
  if (r) { a = +r[1]; m = +r[2]; d = +r[3] }
  else if ((r = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) { d = +r[1]; m = +r[2]; a = +r[3] < 100 ? 2000 + +r[3] : +r[3] }
  else return null
  const f = new Date(Date.UTC(a, m - 1, d))
  if (a < 2000 || a > 2100 || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

/** «2026-12-08» → «08/12/2026». */
export const fechaMx = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "")
