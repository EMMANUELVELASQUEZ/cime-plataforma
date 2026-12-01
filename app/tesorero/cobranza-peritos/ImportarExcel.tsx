"use client"

import { useRef, useState } from "react"
import { FileSpreadsheet, Upload, X, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react"

const SECCIONES = [
  { k: "movimientos", l: "Movimientos (base histórica)" },
  { k: "analisis", l: "Análisis esperado vs. registrado" },
  { k: "cursos", l: "Cursos 2025–2026" },
  { k: "padron", l: "Padrón 2027 (título, cédula)" },
  { k: "evaluaciones", l: "Evaluaciones 2027" },
  { k: "coordinadores", l: "Coordinadores oficiales" },
] as const

interface Resumen {
  hojas: number; advertencias: string[]; coordinadores: number
  totales: { movimientos: number; analisis: number; cursos: number; evaluaciones: number; padron: number }
  peritos: { id: string; nombre: string; nombresExcel: string[]; movimientos: number; analisis: number; cursos: number; evaluaciones: number; padron: boolean
    actuales: { movimientos: number; analisis: number; cursos: number; evaluaciones: number } }[]
  noEncontrados: { nombre: string; movimientos: number; analisis: number; cursos: number; evaluaciones: number }[]
  importado?: boolean
}

export default function ImportarExcel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [sobre, setSobre] = useState(false)
  const [secs, setSecs] = useState<string[]>(SECCIONES.map(s => s.k))
  const [res, setRes] = useState<Resumen | null>(null)
  const [busy, setBusy] = useState<null | "leyendo" | "importando">(null)
  const [err, setErr] = useState<string | null>(null)

  async function enviar(f: File, accion: "previsualizar" | "importar") {
    setBusy(accion === "importar" ? "importando" : "leyendo"); setErr(null)
    try {
      const fd = new FormData()
      fd.set("archivo", f); fd.set("accion", accion); fd.set("secciones", secs.join(","))
      const r = await fetch("/api/tesoreria/peritos/importar", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo procesar el archivo.")
      setRes(j)
      if (accion === "importar") onDone()
    } catch (e: any) { setErr(e.message) } finally { setBusy(null) }
  }

  function elegir(f?: File | null) {
    if (!f) return
    setArchivo(f); setRes(null); enviar(f, "previsualizar")
  }

  const existentes = res?.peritos.filter(p => p.actuales.analisis || p.actuales.movimientos || p.actuales.cursos || p.actuales.evaluaciones).length ?? 0

  return (
    <div className="xp-modal" role="dialog" aria-modal="true" aria-label="Importar Excel de peritos" onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div className="xp-modal__box">
        <div className="xp-modal__head">
          <FileSpreadsheet size={22} style={{ color: "#E8C060" }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: ".7rem", letterSpacing: ".08em", textTransform: "uppercase", color: "#E8C060" }}>Tesorería · Peritos</div>
            <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Importar expediente unificado (Excel)</div>
          </div>
          <button className="btn sm ghost" style={{ color: "#fff" }} onClick={onClose} disabled={!!busy} aria-label="Cerrar"><X size={16} /></button>
        </div>

        <div className="xp-modal__body">
          {!res?.importado && (
            <div className={`xp-drop${sobre ? " on" : ""}`} onClick={() => input.current?.click()}
              onDragOver={e => { e.preventDefault(); setSobre(true) }} onDragLeave={() => setSobre(false)}
              onDrop={e => { e.preventDefault(); setSobre(false); elegir(e.dataTransfer.files[0]) }}>
              <Upload size={26} />
              <b>{archivo ? archivo.name : "Arrastra aquí el Excel o haz clic para elegirlo"}</b>
              <span style={{ fontSize: ".78rem" }}>Formato «CIME Expedientes Peritos»: BASE HISTÓRICA, PERITO 01…, PADRÓN, EVALUACIONES, COORDINADORES y CURSOS</span>
              <input ref={input} type="file" accept=".xlsx,.xls" hidden onChange={e => elegir(e.target.files?.[0])} />
            </div>
          )}

          {busy === "leyendo" && <div className="xp-alert warn" style={{ display: "flex", gap: 8, alignItems: "center" }}><Loader2 size={15} className="spin" /> Leyendo el archivo…</div>}
          {err && <div className="xp-alert bad" role="alert">{err}</div>}

          {res && (
            <>
              {res.importado
                ? <div className="xp-alert ok" style={{ display: "flex", gap: 8, alignItems: "center" }}><CheckCircle2 size={16} /> Importación terminada: {res.peritos.length} peritos actualizados.</div>
                : <div className="xp-mini" style={{ padding: 0, gridTemplateColumns: "repeat(5, 1fr)" }}>
                    <div><span>Peritos</span><b>{res.peritos.length}</b></div>
                    <div><span>Movimientos</span><b>{res.totales.movimientos}</b></div>
                    <div><span>Conceptos</span><b>{res.totales.analisis}</b></div>
                    <div><span>Cursos</span><b>{res.totales.cursos}</b></div>
                    <div><span>Evaluaciones</span><b>{res.totales.evaluaciones}</b></div>
                  </div>}

              {!res.importado && (
                <>
                  <div>
                    <div style={{ fontSize: ".72rem", fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--muted)", marginBottom: 8 }}>Qué importar</div>
                    <div className="xp-checks">
                      {SECCIONES.map(s => (
                        <label key={s.k}>
                          <input type="checkbox" checked={secs.includes(s.k)} onChange={e => setSecs(e.target.checked ? [...secs, s.k] : secs.filter(x => x !== s.k))} />
                          {s.l}
                        </label>
                      ))}
                    </div>
                  </div>
                  {existentes > 0 && (
                    <div className="xp-alert warn" style={{ display: "flex", gap: 8 }}>
                      <AlertTriangle size={16} style={{ flex: "none", marginTop: 1 }} />
                      <span>{existentes} perito{existentes !== 1 ? "s ya tienen" : " ya tiene"} información. Las secciones marcadas se <b>reemplazan</b> por lo que trae el archivo (no se duplican). Si capturaste pagos en la plataforma después de este Excel, desmarca «Análisis».</span>
                    </div>
                  )}
                </>
              )}

              {res.noEncontrados.length > 0 && (
                <div className="xp-alert bad">
                  <b>{res.noEncontrados.length} nombre{res.noEncontrados.length !== 1 ? "s" : ""} del Excel no tiene{res.noEncontrados.length !== 1 ? "n" : ""} cuenta de perito</b> y no se importa{res.noEncontrados.length !== 1 ? "n" : ""}. Dalos de alta en Administración → Peritos y vuelve a importar:
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {res.noEncontrados.map(n => <li key={n.nombre}>{n.nombre} <span style={{ opacity: .75 }}>({[n.movimientos && `${n.movimientos} movs.`, n.analisis && `${n.analisis} conceptos`, n.cursos && `${n.cursos} cursos`, n.evaluaciones && `${n.evaluaciones} evaluaciones`].filter(Boolean).join(", ")})</span></li>)}
                  </ul>
                </div>
              )}

              <div className="card" style={{ padding: 0, overflow: "hidden" }}>
                <div className="xp-scroll" style={{ maxHeight: 280 }}>
                  <table className="xp-table">
                    <thead><tr><th>Perito</th><th className="c">Movs.</th><th className="c">Conceptos</th><th className="c">Cursos</th><th className="c">Evaluaciones</th><th className="c">Padrón</th></tr></thead>
                    <tbody>
                      {res.peritos.map(p => (
                        <tr key={p.id}>
                          <td><b>{p.nombre}</b>{p.nombresExcel.length > 0 && <div style={{ fontSize: ".7rem", color: "var(--muted)" }}>en Excel: {p.nombresExcel.join(" · ")}</div>}</td>
                          <td className="c xp-num">{p.movimientos}</td><td className="c xp-num">{p.analisis}</td><td className="c xp-num">{p.cursos}</td>
                          <td className="c xp-num">{p.evaluaciones}</td><td className="c">{p.padron ? "✓" : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="xp-modal__foot">
          {res?.importado
            ? <button className="btn navy" onClick={onClose}>Listo</button>
            : <>
                <button className="btn ghost" onClick={onClose} disabled={!!busy}>Cancelar</button>
                <button className="btn navy" disabled={!archivo || !res || !res.peritos.length || !secs.length || !!busy} onClick={() => archivo && enviar(archivo, "importar")}>
                  {busy === "importando" ? <><Loader2 size={15} className="spin" /> Importando…</> : <><Upload size={15} /> Importar {res?.peritos.length ?? 0} peritos</>}
                </button>
              </>}
        </div>
      </div>
    </div>
  )
}
