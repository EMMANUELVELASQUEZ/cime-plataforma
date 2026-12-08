"use client"

import { useCallback, useEffect, useState } from "react"
import { History, X, Loader2, Plus, Pencil, Trash2, Wallet } from "lucide-react"

type Item = {
  id: string; actorNombre: string; peritoId: string | null; entidad: string; accion: string
  campo: string | null; antes: string | null; despues: string | null; resumen: string; createdAt: string
}

const fecha = (iso: string) => new Date(iso).toLocaleString("es-MX", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City",
})
const dia = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })
const corto = (s: string | null) => (s && s.startsWith("{") ? "registro completo" : s)

const conDiff = (it: Item) => it.accion === "EDITAR" && !!it.campo && (it.antes !== null || it.despues !== null)

/** Panel lateral con el historial de cambios (todos o de un perito). */
export default function HistorialCambios({ peritoId, peritoNombre, entidades, titulo, onCerrar }: { peritoId?: string | null; peritoNombre?: string; entidades?: string[]; titulo?: string; onCerrar: () => void }) {
  const [items, setItems] = useState<Item[]>([])
  const [siguiente, setSiguiente] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async (antes?: string) => {
    setCargando(true); setError(null)
    try {
      const q = new URLSearchParams({ limite: "50" })
      if (peritoId) q.set("perito", peritoId)
      if (entidades?.length) q.set("entidad", entidades.join(","))
      if (antes) q.set("antes", antes)
      const r = await fetch(`/api/tesoreria/peritos/bitacora?${q}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? "No se pudo cargar el historial.")
      setItems(prev => (antes ? [...prev, ...j.items] : j.items))
      setSiguiente(j.siguiente)
    } catch (e: any) { setError(e.message) } finally { setCargando(false) }
  }, [peritoId, entidades?.join(",")]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { cargar() }, [cargar])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar() }
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k)
  }, [onCerrar])

  let ultimoDia = ""
  return (
    <div className="hc-ov" onMouseDown={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <aside className="hc" role="dialog" aria-modal="true" aria-label="Historial de cambios">
        <header className="hc-h">
          <span className="hc-h__ico"><History size={18} /></span>
          <div>
            <h2>Historial de cambios</h2>
            <p>{titulo ?? (peritoNombre ? `Expediente de ${peritoNombre}` : "Todos los peritos")} · quién cambió qué y cuándo</p>
          </div>
          <button type="button" className="hc-x" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
        </header>
        <div className="hc-body">
          {error && <p className="hc-err">{error}</p>}
          {!cargando && !error && !items.length && <p className="hc-vacio">Aún no hay cambios registrados{peritoNombre ? " en este expediente" : ""}.</p>}
          <ol className="hc-list">
            {items.map(it => {
              const d = dia(it.createdAt)
              const sep = d !== ultimoDia ? (ultimoDia = d) : null
              const Ico = it.entidad === "pago" || (it.entidad === "pagos" && it.accion === "CREAR") ? Wallet : it.accion === "CREAR" ? Plus : it.accion === "BORRAR" ? Trash2 : Pencil
              return (
                <li key={it.id}>
                  {sep && <div className="hc-dia">{sep}</div>}
                  <div className={`hc-it ${it.accion.toLowerCase()}${it.entidad === "pago" ? " pago" : ""}`}>
                    <span className="hc-it__ico"><Ico size={13} /></span>
                    <div className="hc-it__txt">
                      <p>{conDiff(it) ? it.resumen.replace(/: [^:]*→.*?(?= · |$)/, `: ${it.campo}`) : it.resumen}</p>
                      {conDiff(it) && (
                        <div className="hc-diff"><s>{corto(it.antes) ?? "—"}</s><span>→</span><b>{corto(it.despues) ?? "—"}</b></div>
                      )}
                      <small>{it.actorNombre} · {fecha(it.createdAt)}</small>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
          {cargando && <p className="hc-cargando"><Loader2 size={16} className="rp-spin" /> Cargando…</p>}
          {!cargando && siguiente && <button type="button" className="btn sm hc-mas" onClick={() => cargar(siguiente)}>Ver cambios anteriores</button>}
        </div>
      </aside>
    </div>
  )
}
