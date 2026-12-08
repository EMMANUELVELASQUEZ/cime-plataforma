import * as XLSX from "xlsx"

/* ──────────────────────────────────────────────────────────────────────────
   Lectura del libro «CIME Expedientes Peritos» (formato unificado; cualquier año y ciclo).
   Hojas reconocidas:
     BASE HISTÓRICA · PERITO NN · PADRÓN 2027 · EVALUACIONES 2027 ·
     COORDINADORES OFICIALES · CURSOS 2025-2026
   ────────────────────────────────────────────────────────────────────────── */

export type Fila = (string | number | null)[]

export interface MovimientoX {
  anio: number; mes: number | null; periodo: string; concepto: string
  subtotal: number | null; iva: number | null; total: number | null
  anioAcreditacion: number | null; observaciones: string | null
  contabilizar: boolean; motivoNoContable: string | null; orden: number
}
export interface AnalisisX {
  anio: number; concepto: string; monto: number; pagado: number; saldo: number
  estado: "PAGO" | "NO_PAGO"; notas: string | null; orden: number
}
export interface CursoX {
  anio: number; mes: string | null; nombre: string; conceptoOriginal: string | null
  anioAcreditacion: number | null; observaciones: string | null; orden: number
}
export interface PadronX { titulo: string; cedula: string; validacion: string }
export interface EvaluacionX {
  numero: number | null; pericia: string; coordinador: string | null; claveRegistro: string | null
  dictamen: string; observaciones: string | null; fechaRevision: Date | null; validacion: string
}
export interface CoordinadorX { numero: number; pericia: string; coordinador: string | null; estatus: string }

export interface PeritoX {
  nombre: string
  movimientos: MovimientoX[]
  analisis: AnalisisX[]
  cursos: CursoX[]
  padron: PadronX | null
  evaluaciones: EvaluacionX[]
}

export interface LibroPeritos {
  peritos: Map<string, PeritoX> // clave: nombre normalizado
  coordinadores: CoordinadorX[]
  hojas: string[]
  advertencias: string[]
  /** Ciclo de refrendo leído del nombre de la hoja (PADRÓN AAAA). */
  ciclo: number
}

export const CICLO_REFRENDO = 2027

/* ─── Utilidades ─── */

export function normNombre(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/^(ing|lic|dr|arq|mtro|mtra|c\.?p)\.?\s+/, "")
    .replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim()
}

function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** Empareja un nombre del Excel con un perito de la plataforma. Tolera acentos, títulos,
 *  errores de una o dos letras y apellidos faltantes en la plataforma. */
export function emparejar<T extends { id: string; nombre: string }>(nombre: string, usuarios: T[]): T | null {
  const n = normNombre(nombre)
  const exacto = usuarios.find(u => normNombre(u.nombre) === n)
  if (exacto) return exacto
  const tok = new Set(n.split(" "))
  const contenidos = usuarios.filter(u => {
    const t = normNombre(u.nombre).split(" ")
    return t.length >= 2 && t.every(x => tok.has(x))
  })
  if (contenidos.length === 1) return contenidos[0]
  const cercanos = usuarios
    .map(u => ({ u, d: lev(normNombre(u.nombre), n) }))
    .filter(x => x.d <= 2)
    .sort((a, b) => a.d - b.d)
  if (cercanos.length && (cercanos.length === 1 || cercanos[0].d < cercanos[1].d)) return cercanos[0].u
  return null
}

const txt = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim())
const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""))
  return Number.isFinite(n) ? n : null
}
const int = (v: unknown) => { const n = num(v); return n === null ? null : Math.trunc(n) }

function filas(wb: XLSX.WorkBook, hoja: string): Fila[] {
  const ws = wb.Sheets[hoja]
  if (!ws) return []
  return XLSX.utils.sheet_to_json<Fila>(ws, { header: 1, blankrows: false, defval: null, raw: true })
}

function fechaExcel(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (typeof v === "number") { const d = XLSX.SSF.parse_date_code(v); return d ? new Date(Date.UTC(d.y, d.m - 1, d.d)) : null }
  const s = txt(v); if (!s) return null
  const d = new Date(s); return isNaN(+d) ? null : d
}

/* ─── Lectura ─── */

export function leerLibro(buf: ArrayBuffer | Buffer): LibroPeritos {
  const wb = XLSX.read(buf, { type: buf instanceof ArrayBuffer ? "array" : "buffer", cellDates: true })
  const advertencias: string[] = []
  const peritos = new Map<string, PeritoX>()
  const get = (nombre: string) => {
    const k = normNombre(nombre)
    if (!peritos.has(k)) peritos.set(k, { nombre: nombre.replace(/^Ing\.?\s+/i, "").trim(), movimientos: [], analisis: [], cursos: [], padron: null, evaluaciones: [] })
    return peritos.get(k)!
  }
  const busca = (re: RegExp) => wb.SheetNames.find(s => re.test(s.trim()))

  // BASE HISTÓRICA → movimientos
  const hBase = busca(/^BASE HIST/i)
  if (hBase) {
    filas(wb, hBase).slice(1).forEach((r, i) => {
      const nombre = txt(r[0]); const concepto = txt(r[4]); const anio = int(r[1])
      if (!nombre || !concepto || !anio) return
      const cont = (txt(r[10]) ?? "Sí").toLowerCase()
      const contabilizar = cont.startsWith("s")
      get(nombre).movimientos.push({
        anio, mes: int(r[2]), periodo: txt(r[3]) ?? String(anio), concepto,
        subtotal: num(r[5]), iva: num(r[6]), total: num(r[7]),
        anioAcreditacion: int(r[8]), observaciones: txt(r[9]),
        contabilizar, motivoNoContable: contabilizar ? null : (txt(r[10])?.replace(/^No\s*-\s*/i, "") ?? "no contable"),
        orden: i,
      })
    })
  } else advertencias.push("No se encontró la hoja «BASE HISTÓRICA»; no se importarán movimientos.")

  // PERITO NN → análisis individual (esperado vs registrado)
  for (const hoja of wb.SheetNames.filter(s => /^PERITO\s*\d+/i.test(s.trim()))) {
    const rows = filas(wb, hoja)
    const titulo = txt(rows[2]?.[0]) ?? ""
    if (!titulo || /MISMA PERSONA|UNIFICADO/i.test(titulo)) continue // registro duplicado ya unificado
    const p = get(titulo.replace(/^Ing\.?\s+/i, ""))
    let on = false, visto = false, orden = 0
    for (const r of rows) {
      if (r[6] === "Año" && !visto) { on = true; visto = true; continue }
      if (txt(r[6])?.startsWith("RESUMEN")) on = false
      if (!on) continue
      const concepto = txt(r[7]); const anio = int(r[6])
      if (!concepto || !anio) continue
      const monto = num(r[8]) ?? 0, pagado = num(r[9]) ?? 0
      const sit = (txt(r[11]) ?? "").toUpperCase()
      p.analisis.push({
        anio, concepto, monto, pagado, saldo: num(r[10]) ?? Math.max(0, monto - pagado),
        estado: sit.startsWith("PAG") ? "PAGO" : "NO_PAGO", notas: txt(r[12]), orden: orden++,
      })
    }
  }

  // CURSOS 2025-2026 → formación
  const hCursos = busca(/^CURSOS/i)
  if (hCursos) filas(wb, hCursos).slice(1).forEach((r, i) => {
    const nombre = txt(r[0]); const curso = txt(r[3]); const anio = int(r[1])
    if (!nombre || !curso || !anio) return
    get(nombre).cursos.push({ anio, mes: txt(r[2]), nombre: curso, conceptoOriginal: txt(r[4]), anioAcreditacion: int(r[5]), observaciones: txt(r[6]), orden: i })
  })

  // PADRÓN 2027 → validación documental
  const hPadron = busca(/^PADR/i)
  if (hPadron) filas(wb, hPadron).slice(1).forEach(r => {
    const nombre = txt(r[0]); if (!nombre) return
    get(nombre).padron = { titulo: txt(r[6]) ?? "PENDIENTE DE VERIFICAR", cedula: txt(r[7]) ?? "PENDIENTE DE VERIFICAR", validacion: txt(r[8]) ?? "PENDIENTE" }
  })

  // EVALUACIONES 2027
  const hEval = busca(/^EVALUACION/i)
  if (hEval) filas(wb, hEval).slice(1).forEach(r => {
    const nombre = txt(r[3]); const pericia = txt(r[1]); if (!nombre || !pericia) return
    get(nombre).evaluaciones.push({
      numero: int(r[0]), pericia, coordinador: txt(r[2]), claveRegistro: txt(r[4]),
      dictamen: txt(r[5]) ?? "PENDIENTE", observaciones: txt(r[6]), fechaRevision: fechaExcel(r[7]), validacion: txt(r[8]) ?? "PENDIENTE",
    })
  })

  // COORDINADORES OFICIALES
  const coordinadores: CoordinadorX[] = []
  const hCoord = busca(/^COORDINADOR/i)
  if (hCoord) filas(wb, hCoord).slice(1).forEach(r => {
    const n = int(r[0]); const pericia = txt(r[1]); if (!n || !pericia) return
    coordinadores.push({ numero: n, pericia, coordinador: txt(r[2]), estatus: txt(r[3]) ?? "ASIGNADA" })
  })

  if (!peritos.size) advertencias.push("El archivo no contiene información de peritos con el formato esperado.")
  // Ciclo de refrendo: el año del nombre de la hoja («PADRÓN 2028», «EVALUACIONES 2028»)
  const anioHoja = (h: string | undefined | null) => { const m = h?.match(/(20\d{2})/); return m ? Number(m[1]) : null }
  const ciclo = anioHoja(hPadron) ?? anioHoja(hEval) ?? CICLO_REFRENDO
  return { peritos, coordinadores, hojas: wb.SheetNames, advertencias, ciclo }
}

/* ─── Cálculos compartidos (pantalla y Excel) ─── */

export function inversion(movs: { anio: number; total: number | null; contabilizar: boolean }[], anio?: number) {
  return movs.filter(m => m.contabilizar && (anio === undefined || m.anio === anio)).reduce((s, m) => s + (m.total ?? 0), 0)
}
