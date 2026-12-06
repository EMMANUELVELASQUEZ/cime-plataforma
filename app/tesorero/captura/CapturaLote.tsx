"use client"

import { useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Plus, Copy, Trash2, Save, FileSpreadsheet, CheckCircle2, CalendarDays, Search, X } from "lucide-react"

export interface Miembro { id: string; nombre: string; rol: string; numero: string | null; especialidad: string | null }

interface Fila {
  key: number; usuarioId: string; fecha: string; concepto: string
  subtotal: string; conIva: boolean; estado: "PAGADO" | "PENDIENTE"; vencimiento: string
  referencia: string; contabilizar: boolean
}

const IVA = 0.16
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })
const r2 = (n: number) => Math.round(n * 100) / 100
const quitarAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

let seq = 1
const nueva = (fecha: string, base?: Partial<Fila>): Fila => ({
  key: seq++, usuarioId: "", fecha, concepto: "", subtotal: "", conIva: false, estado: "PAGADO",
  vencimiento: "", referencia: "", contabilizar: true, ...base,
})

function calc(f: Fila) {
  const sub = Number(f.subtotal) || 0
  const iva = f.conIva ? r2(sub * IVA) : 0
  return { sub, iva, total: r2(sub + iva) }
}

function MiembroPicker({ miembros, valor, onChange, invalido }: { miembros: Miembro[]; valor: string; onChange: (id: string) => void; invalido?: boolean }) {
  const sel = miembros.find(m => m.id === valor)
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [idx, setIdx] = useState(0)
  const ref = useRef<HTMLInputElement>(null)

  const lista = useMemo(() => {
    const t = quitarAcentos(q.trim())
    const base = t ? miembros.filter(m => quitarAcentos(`${m.nombre} ${m.numero ?? ""}`).includes(t)) : miembros
    return base.slice(0, 8)
  }, [q, miembros])

  function elegir(m: Miembro) { onChange(m.id); setQ(""); setOpen(false) }

  if (sel && !open) {
    return (
      <button type="button" className={`cap-member is-set ${sel.rol === "PERITO" ? "perito" : ""}`} onClick={() => { setOpen(true); setTimeout(() => ref.current?.focus(), 0) }} title="Cambiar miembro">
        <span className="cap-member__tag">{sel.rol === "PERITO" ? "Perito" : "Colegiado"}</span>
        <span className="cap-member__name">{sel.nombre}</span>
        {sel.numero && <span className="cap-member__num">#{sel.numero}</span>}
      </button>
    )
  }

  return (
    <div className="cap-picker">
      <Search size={13} className="cap-picker__ico" />
      <input
        ref={ref} className={`input cap-in ${invalido ? "is-bad" : ""}`} placeholder="Buscar nombre o número…" value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); setIdx(0) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 140)}
        onKeyDown={e => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx(i => Math.min(i + 1, lista.length - 1)) }
          else if (e.key === "ArrowUp") { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)) }
          else if (e.key === "Enter") { e.preventDefault(); if (lista[idx]) elegir(lista[idx]) }
          else if (e.key === "Escape") setOpen(false)
        }}
        role="combobox" aria-expanded={open} aria-autocomplete="list"
      />
      {open && (
        <ul className="cap-picker__list" role="listbox">
          {lista.map((m, i) => (
            <li key={m.id} role="option" aria-selected={i === idx} className={i === idx ? "on" : ""} onMouseDown={e => { e.preventDefault(); elegir(m) }} onMouseEnter={() => setIdx(i)}>
              <span className={`cap-dot ${m.rol === "PERITO" ? "perito" : ""}`} />
              <span className="cap-picker__n">{m.nombre}</span>
              <span className="cap-picker__m">{m.rol === "PERITO" ? "Perito" : "Colegiado"}{m.numero ? ` · #${m.numero}` : ""}</span>
            </li>
          ))}
          {!lista.length && <li className="cap-picker__empty">Sin coincidencias</li>}
        </ul>
      )}
    </div>
  )
}

export default function CapturaLote({ hoy, miembros, conceptos, corteMes }: { hoy: string; miembros: Miembro[]; conceptos: string[]; corteMes: string }) {
  const router = useRouter()
  const [fechaBase, setFechaBase] = useState(hoy)
  const [filas, setFilas] = useState<Fila[]>(() => [nueva(hoy), nueva(hoy), nueva(hoy)])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [intento, setIntento] = useState(false)
  const [ok, setOk] = useState<{ guardados: number; pagos: number; movimientosPeritos: number; total: number; desde: string; hasta: string } | null>(null)

  const rolDe = useMemo(() => new Map(miembros.map(m => [m.id, m.rol])), [miembros])
  const set = (key: number, patch: Partial<Fila>) => setFilas(fs => fs.map(f => (f.key === key ? { ...f, ...patch } : f)))

  // Filas con algo escrito cuentan; las vacías se ignoran al guardar.
  const usadas = filas.filter(f => f.usuarioId || f.concepto || f.subtotal)
  const validas = (f: Fila) => !!f.usuarioId && !!f.concepto.trim() && Number(f.subtotal) > 0 && !!f.fecha
  const resumen = usadas.reduce((s, f) => {
    const { total } = calc(f)
    const perito = rolDe.get(f.usuarioId) === "PERITO"
    if (perito) s.peritos += f.contabilizar ? total : 0
    else if (f.estado === "PAGADO") s.cobrado += total
    else s.pendiente += total
    return s
  }, { cobrado: 0, pendiente: 0, peritos: 0 })

  async function guardar() {
    setIntento(true); setErr(null)
    if (!usadas.length) { setErr("Captura al menos un registro."); return }
    const malas = usadas.filter(f => !validas(f))
    if (malas.length) { setErr(`Revisa ${malas.length === 1 ? "la fila marcada" : `las ${malas.length} filas marcadas`}: falta miembro, concepto o importe.`); return }
    setBusy(true)
    try {
      const r = await fetch("/api/tesoreria/captura", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registros: usadas.map(f => {
            const c = calc(f)
            return { usuarioId: f.usuarioId, fecha: f.fecha, concepto: f.concepto, subtotal: c.sub, iva: c.iva, estado: f.estado, vencimiento: f.estado === "PENDIENTE" ? f.vencimiento : "", referencia: f.referencia, contabilizar: f.contabilizar }
          }),
        }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.")
      const fechas = usadas.map(f => f.fecha).sort()
      setOk({ ...j, total: resumen.cobrado + resumen.pendiente + resumen.peritos, desde: fechas[0], hasta: fechas[fechas.length - 1] })
      setFilas([nueva(fechaBase), nueva(fechaBase), nueva(fechaBase)])
      setIntento(false)
      router.refresh()
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <section className="card cap" aria-labelledby="cap-t">
      <header className="cap-head">
        <div>
          <span className="cap-head__eyebrow">Lote de captura</span>
          <h2 id="cap-t">Registrar cantidades</h2>
          <p>Elige al miembro y escribe el importe. Los <b>colegiados</b> se guardan como pagos con folio; los <b>peritos</b> se suman a su expediente del libro de Excel.</p>
        </div>
        <label className="cap-head__date">
          <span>Fecha para filas nuevas</span>
          <input type="date" className="input" value={fechaBase} onChange={e => setFechaBase(e.target.value)} />
        </label>
      </header>

      {ok && (
        <div className="cap-ok" role="status">
          <CheckCircle2 size={22} />
          <div>
            <b>Se guardaron {ok.guardados} registro{ok.guardados !== 1 ? "s" : ""} por {money(ok.total)}.</b>
            <span>{ok.pagos} pago{ok.pagos !== 1 ? "s" : ""} de colegiados · {ok.movimientosPeritos} movimiento{ok.movimientosPeritos !== 1 ? "s" : ""} de peritos</span>
          </div>
          <div className="cap-ok__acts">
            <a className="btn sm gold" href={`/api/tesoreria/corte?desde=${ok.desde}&hasta=${ok.hasta}`}><FileSpreadsheet size={14} /> Excel de esta captura</a>
            <Link className="btn sm" href={`/tesorero/calendario?mes=${ok.desde.slice(0, 7)}&dia=${ok.desde}`}><CalendarDays size={14} /> Ver en calendario</Link>
            <button className="xp-icon" onClick={() => setOk(null)} aria-label="Cerrar aviso"><X size={14} /></button>
          </div>
        </div>
      )}

      <div className="cap-grid-wrap">
        <table className="cap-grid">
          <thead>
            <tr>
              <th style={{ width: 30 }}>#</th>
              <th style={{ minWidth: 210 }}>Miembro</th>
              <th style={{ width: 140 }}>Fecha de pago</th>
              <th style={{ minWidth: 170 }}>Concepto</th>
              <th className="r" style={{ width: 112 }}>Importe</th>
              <th className="r" style={{ width: 118 }}>IVA 16% · Total</th>
              <th style={{ width: 148 }}>Estado</th>
              <th style={{ minWidth: 120 }}>Referencia</th>
              <th style={{ width: 66 }} aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => {
              const { iva, total } = calc(f)
              const perito = rolDe.get(f.usuarioId) === "PERITO"
              const usada = !!(f.usuarioId || f.concepto || f.subtotal)
              const bad = intento && usada
              return (
                <tr key={f.key} className={usada ? "" : "is-empty"}>
                  <td className="cap-n">{i + 1}</td>
                  <td><MiembroPicker miembros={miembros} valor={f.usuarioId} onChange={id => set(f.key, { usuarioId: id })} invalido={bad && !f.usuarioId} /></td>
                  <td><input type="date" className="input cap-in" value={f.fecha} onChange={e => set(f.key, { fecha: e.target.value })} /></td>
                  <td><input className={`input cap-in ${bad && !f.concepto.trim() ? "is-bad" : ""}`} list="cap-conceptos" placeholder="Cuota, curso, refrendo…" value={f.concepto} onChange={e => set(f.key, { concepto: e.target.value })} /></td>
                  <td><input className={`input cap-in r ${bad && !(Number(f.subtotal) > 0) ? "is-bad" : ""}`} type="number" inputMode="decimal" min={0} step="0.01" placeholder="0.00" value={f.subtotal} onChange={e => set(f.key, { subtotal: e.target.value })} /></td>
                  <td className="r cap-total">
                    <b>{total ? money(total) : "—"}</b>
                    <label className="cap-check" title="Agregar IVA del 16 %">
                      <input type="checkbox" checked={f.conIva} onChange={e => set(f.key, { conIva: e.target.checked })} />
                      <span>{f.conIva ? `IVA ${money(iva)}` : "Sin IVA"}</span>
                    </label>
                  </td>
                  <td>
                    {perito ? (
                      <select className="input cap-in" value={f.contabilizar ? "si" : "no"} onChange={e => set(f.key, { contabilizar: e.target.value === "si" })}>
                        <option value="si">Suma al libro</option>
                        <option value="no">Solo referencia</option>
                      </select>
                    ) : (
                      <div className="cap-estado">
                        <select className={`input cap-in ${f.estado === "PAGADO" ? "ok" : "warn"}`} value={f.estado} onChange={e => set(f.key, { estado: e.target.value as Fila["estado"] })}>
                          <option value="PAGADO">Pagado</option>
                          <option value="PENDIENTE">Pendiente</option>
                        </select>
                        {f.estado === "PENDIENTE" && <input type="date" className="input cap-in" title="Fecha límite de pago" value={f.vencimiento} onChange={e => set(f.key, { vencimiento: e.target.value })} />}
                      </div>
                    )}
                  </td>
                  <td><input className="input cap-in" placeholder="Transferencia, recibo…" value={f.referencia} onChange={e => set(f.key, { referencia: e.target.value })} /></td>
                  <td>
                    <div className="xp-actions">
                      <button type="button" className="xp-icon" title="Duplicar fila" onClick={() => setFilas(fs => { const k = fs.findIndex(x => x.key === f.key); const c = [...fs]; const { key: _k, ...resto } = f; c.splice(k + 1, 0, nueva(f.fecha, { ...resto, usuarioId: "", referencia: "" })); return c })}><Copy size={13} /></button>
                      <button type="button" className="xp-icon bad" title="Quitar fila" onClick={() => setFilas(fs => (fs.length > 1 ? fs.filter(x => x.key !== f.key) : [nueva(fechaBase)]))}><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <datalist id="cap-conceptos">{conceptos.map(c => <option key={c} value={c} />)}</datalist>
      </div>

      <div className="cap-add">
        <button type="button" className="btn sm" onClick={() => setFilas(fs => [...fs, nueva(fechaBase)])}><Plus size={14} /> Agregar fila</button>
        <button type="button" className="btn sm ghost" onClick={() => setFilas(fs => [...fs, ...Array.from({ length: 5 }, () => nueva(fechaBase))])}>+5 filas</button>
        <span className="cap-hint">Las filas vacías no se guardan. Duplica una fila para capturar el mismo concepto a varios miembros.</span>
      </div>

      {err && <div className="xp-alert bad" role="alert" style={{ margin: "0 18px 14px" }}>{err}</div>}

      <footer className="cap-foot">
        <dl>
          <div><dt>Registros</dt><dd>{usadas.length}</dd></div>
          <div><dt>Cobrado</dt><dd className="ok">{money(resumen.cobrado)}</dd></div>
          <div><dt>Por cobrar</dt><dd className="warn">{money(resumen.pendiente)}</dd></div>
          <div><dt>Peritos</dt><dd>{money(resumen.peritos)}</dd></div>
          <div className="gold"><dt>Total del lote</dt><dd>{money(resumen.cobrado + resumen.pendiente + resumen.peritos)}</dd></div>
        </dl>
        <div className="cap-foot__acts">
          <a className="btn" href={corteMes}><FileSpreadsheet size={15} /> Excel del mes</a>
          <button className="btn navy" onClick={guardar} disabled={busy || !usadas.length}><Save size={15} /> {busy ? "Guardando…" : `Guardar ${usadas.length || ""} registro${usadas.length === 1 ? "" : "s"}`}</button>
        </div>
      </footer>
    </section>
  )
}
