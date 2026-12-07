"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Receipt, Copy, Check, MessageCircle, X, Upload, FileText, ImageIcon, ArrowLeft,
  Send, Loader2, CircleCheck, AlertTriangle, ShieldCheck, Trash2, Clock,
} from "lucide-react"
import {
  METODOS_PAGO, TIPOS_COMPROBANTE, MAX_COMPROBANTE_BYTES, REVISION_UI, pesoLegible, dinero, fechaLarga,
  type EstadoRevision,
} from "@/lib/comprobantes"

const WA_NUMBER = "522292654241"
const WA_VISIBLE = "229 265 4241"

export interface PendienteRef {
  id: string
  folio: string
  concepto: string
  monto: number
  revision: EstadoRevision | null
  motivo: string | null
}

type Vista = "referencia" | "enviar" | "enviado"
interface Acuse { acuse: string; enviadoAt: string; total: number; pagos: { folio: string; concepto: string; monto: number }[] }

const hoyMx = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })

/** Copia texto con la API moderna y, si el navegador la bloquea, con el método clásico. */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); return true }
  } catch {}
  try {
    const ta = document.createElement("textarea")
    ta.value = texto; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(ta)
    return ok
  } catch { return false }
}

/** Reduce fotos pesadas (cámara del celular) a JPEG de hasta 2000 px; los PDF se envían tal cual. */
async function optimizarImagen(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 1.2 * 1024 * 1024) return file
  try {
    const bmp = await createImageBitmap(file)
    const escala = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bmp.width * escala); canvas.height = Math.round(bmp.height * escala)
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob: Blob | null = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" })
  } catch { return file }
}

export default function ReferenciaPago({ nombre, numero, pendientes, total }: {
  nombre: string
  numero: string | null
  pendientes: PendienteRef[]
  total: number
}) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [vista, setVista] = useState<Vista>("referencia")
  const [aviso, setAviso] = useState<{ tono: "ok" | "bad"; texto: string } | null>(null)

  // Formulario de envío
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [archivo, setArchivo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [fechaPago, setFechaPago] = useState(hoyMx())
  const [metodo, setMetodo] = useState<string>(METODOS_PAGO[0])
  const [refBanco, setRefBanco] = useState("")
  const [nota, setNota] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [acuse, setAcuse] = useState<Acuse | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const referencia = `CIME-${numero ?? "S/N"}-${pendientes.map(p => p.folio).join("-")}`.slice(0, 60)
  const enRevision = pendientes.filter(p => p.revision === "EN_REVISION")
  const rechazados = pendientes.filter(p => p.revision === "RECHAZADO")

  const textoReferencia =
    `Referencia de pago · CIME Veracruz\n` +
    `Nombre: ${nombre}${numero ? ` (No. ${numero})` : ""}\n` +
    `Referencia: ${referencia}\n` +
    pendientes.map(p => `• ${p.folio} — ${p.concepto}: ${dinero(p.monto)}`).join("\n") +
    `\nTotal a pagar: ${dinero(total)}`

  const textoWhatsApp =
    `Buen día, Tesorería CIME Veracruz.\n\n` +
    `Les comparto mi referencia de pago:\n\n${textoReferencia}\n\n` +
    `Quedo atento(a) a sus indicaciones. Gracias.`

  const seleccionados = useMemo(() => pendientes.filter(p => sel.has(p.id)), [pendientes, sel])
  const totalSel = seleccionados.reduce((s, p) => s + p.monto, 0)

  const abrir = () => {
    setVista("referencia"); setAviso(null); setError(null); setAcuse(null)
    // Se preseleccionan los pagos sin comprobante en revisión; si todos lo tienen, todos (reenvío).
    const sinRevision = pendientes.filter(p => p.revision !== "EN_REVISION")
    setSel(new Set((sinRevision.length ? sinRevision : pendientes).map(p => p.id)))
    setAbierto(true)
  }

  const limpiarArchivo = useCallback(() => {
    setArchivo(null)
    setPreview(prev => { if (prev) URL.revokeObjectURL(prev); return null })
    if (inputRef.current) inputRef.current.value = ""
  }, [])

  const cerrar = useCallback(() => {
    if (enviando) return
    setAbierto(false)
    if (vista === "enviado") { limpiarArchivo(); setRefBanco(""); setNota(""); router.refresh() }
  }, [enviando, vista, limpiarArchivo, router])

  // Esc para cerrar, bloqueo del scroll de fondo y foco inicial
  useEffect(() => {
    if (!abierto) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar() }
    document.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialogRef.current?.focus()
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow }
  }, [abierto, cerrar])

  useEffect(() => { if (aviso) { const t = setTimeout(() => setAviso(null), 2600); return () => clearTimeout(t) } }, [aviso])

  async function copiar(texto: string, que: string) {
    const ok = await copiarTexto(texto)
    setAviso(ok ? { tono: "ok", texto: `${que} copiada al portapapeles` } : { tono: "bad", texto: "Tu navegador bloqueó el copiado. Selecciona la referencia y cópiala manualmente." })
  }

  async function elegirArchivo(f: File | undefined | null) {
    setError(null)
    if (!f) return
    if (!TIPOS_COMPROBANTE[f.type]) { setError("Formato no admitido. Sube tu comprobante en PDF, JPG, PNG o WEBP."); return }
    setProcesando(true)
    const listo = await optimizarImagen(f)
    setProcesando(false)
    if (listo.size > MAX_COMPROBANTE_BYTES) { setError(`El archivo pesa ${pesoLegible(listo.size)}. El máximo es ${pesoLegible(MAX_COMPROBANTE_BYTES)}.`); return }
    setPreview(prev => { if (prev) URL.revokeObjectURL(prev); return listo.type.startsWith("image/") ? URL.createObjectURL(listo) : null })
    setArchivo(listo)
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!seleccionados.length) { setError("Selecciona al menos un pago que cubre este comprobante."); return }
    if (!archivo) { setError("Adjunta tu comprobante de pago."); return }
    setEnviando(true)
    try {
      const fd = new FormData()
      fd.append("archivo", archivo)
      fd.append("pagoIds", seleccionados.map(p => p.id).join(","))
      fd.append("fechaPago", fechaPago)
      fd.append("metodo", metodo)
      fd.append("referenciaBancaria", refBanco)
      fd.append("nota", nota)
      fd.append("referenciaCime", referencia)
      const r = await fetch("/api/pagos/comprobante", { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo enviar el comprobante. Intenta de nuevo.")
      setAcuse(j)
      setVista("enviado")
    } catch (err: any) {
      setError(err?.message === "Failed to fetch" ? "Sin conexión. Revisa tu internet e inténtalo de nuevo." : err.message)
    } finally { setEnviando(false) }
  }

  const toggle = (id: string) => setSel(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })

  return (
    <>
      <button className="btn primary" onClick={abrir}>
        <Receipt size={15} /> Generar referencia
      </button>

      {abierto && (
        <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget) cerrar() }}>
          <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="rp-titulo" tabIndex={-1} ref={dialogRef}>
            {/* ── Encabezado ── */}
            <header className="rp-head">
              <span className="rp-head__ico">{vista === "enviado" ? <CircleCheck size={22} /> : vista === "enviar" ? <Upload size={20} /> : <Receipt size={20} />}</span>
              <div className="rp-head__txt">
                <span className="rp-eyebrow">{vista === "referencia" ? "Referencia de pago" : vista === "enviar" ? "Enviar comprobante a Tesorería" : "Comprobante recibido"}</span>
                {vista === "enviado" && acuse
                  ? <h2 id="rp-titulo" className="rp-ref">Acuse {acuse.acuse}</h2>
                  : <h2 id="rp-titulo" className="rp-ref">
                      {referencia}
                      {vista === "referencia" && (
                        <button type="button" className="rp-mini" onClick={() => copiar(referencia, "Referencia")} aria-label="Copiar referencia" title="Copiar referencia"><Copy size={13} /></button>
                      )}
                    </h2>}
              </div>
              <button type="button" className="rp-close" onClick={cerrar} aria-label="Cerrar" disabled={enviando}><X size={17} /></button>
            </header>

            {vista !== "enviado" && (
              <ol className="rp-steps" aria-label="Pasos">
                <li className={vista === "referencia" ? "on" : "done"}><span>1</span> Referencia</li>
                <li className={vista === "enviar" ? "on" : ""}><span>2</span> Comprobante</li>
                <li><span>3</span> Acuse</li>
              </ol>
            )}

            {/* ── Paso 1: referencia ── */}
            {vista === "referencia" && (
              <div className="rp-body">
                {enRevision.length > 0 && (
                  <div className="rp-note info"><Clock size={15} /><span><b>{enRevision.length === 1 ? "1 pago tiene" : `${enRevision.length} pagos tienen`} comprobante en revisión.</b> Tesorería te confirmará por Mensajes.</span></div>
                )}
                {rechazados.length > 0 && (
                  <div className="rp-note bad"><AlertTriangle size={15} /><span><b>Comprobante no validado</b>{rechazados[0].motivo ? `: ${rechazados[0].motivo}` : "."} Envíalo de nuevo.</span></div>
                )}
                <div className="rp-table">
                  {pendientes.map(p => (
                    <div className="rp-row" key={p.id}>
                      <span className="rp-folio">{p.folio}</span>
                      <span className="rp-concepto">{p.concepto}{p.revision && <em className={`rp-chip ${REVISION_UI[p.revision].tone}`}>{REVISION_UI[p.revision].label}</em>}</span>
                      <span className="rp-monto">{dinero(p.monto)}</span>
                    </div>
                  ))}
                  <div className="rp-row rp-total"><span>Total a pagar</span><span className="rp-monto">{dinero(total)}</span></div>
                </div>
                <p className="rp-help">
                  Indica esta referencia al realizar tu pago y después envía tu comprobante a Tesorería desde aquí, o por WhatsApp al <b>{WA_VISIBLE}</b>.
                </p>
                <div className="rp-actions">
                  <button type="button" className="btn" onClick={() => copiar(textoReferencia, "Referencia")}><Copy size={15} /> Copiar</button>
                  <a className="btn rp-wa" href={`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(textoWhatsApp)}`} target="_blank" rel="noopener noreferrer">
                    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>
                    WhatsApp
                  </a>
                  <button type="button" className="btn primary" onClick={() => { setError(null); setVista("enviar") }}><MessageCircle size={15} /> Enviar comprobante</button>
                </div>
              </div>
            )}

            {/* ── Paso 2: formulario ── */}
            {vista === "enviar" && (
              <form className="rp-body" onSubmit={enviar} noValidate>
                <fieldset className="rp-field">
                  <legend>Pagos que cubre este comprobante</legend>
                  <div className="rp-checks">
                    {pendientes.map(p => (
                      <label key={p.id} className={`rp-check ${sel.has(p.id) ? "on" : ""}`}>
                        <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} disabled={enviando} />
                        <span className="rp-check__txt"><b>{p.concepto}</b><small className="mono">{p.folio}{p.revision === "EN_REVISION" ? " · reemplaza el comprobante en revisión" : ""}</small></span>
                        <span className="rp-monto">{dinero(p.monto)}</span>
                      </label>
                    ))}
                  </div>
                  <div className="rp-sum"><span>{seleccionados.length} de {pendientes.length} seleccionados</span><b className="mono">{dinero(totalSel)}</b></div>
                </fieldset>

                <div className="rp-field">
                  <span className="rp-label">Comprobante <i>PDF, JPG, PNG o WEBP · máx. {pesoLegible(MAX_COMPROBANTE_BYTES)}</i></span>
                  {!archivo ? (
                    <div
                      className={`rp-drop ${arrastrando ? "on" : ""}`}
                      role="button" tabIndex={0}
                      onClick={() => inputRef.current?.click()}
                      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click() } }}
                      onDragOver={e => { e.preventDefault(); setArrastrando(true) }}
                      onDragLeave={() => setArrastrando(false)}
                      onDrop={e => { e.preventDefault(); setArrastrando(false); elegirArchivo(e.dataTransfer.files?.[0]) }}
                    >
                      {procesando ? <Loader2 size={22} className="rp-spin" /> : <Upload size={22} />}
                      <b>{procesando ? "Optimizando imagen…" : "Arrastra tu comprobante o haz clic para elegirlo"}</b>
                      <small>Puedes tomar una foto desde el celular</small>
                    </div>
                  ) : (
                    <div className="rp-file">
                      {preview ? <img src={preview} alt="Vista previa del comprobante" /> : <span className="rp-file__ico"><FileText size={22} /></span>}
                      <span className="rp-file__txt">
                        <b title={archivo.name}>{archivo.name}</b>
                        <small>{TIPOS_COMPROBANTE[archivo.type]} · {pesoLegible(archivo.size)}</small>
                      </span>
                      <button type="button" className="btn sm ghost" onClick={() => inputRef.current?.click()} disabled={enviando}><ImageIcon size={14} /> Cambiar</button>
                      <button type="button" className="rp-mini bad" onClick={limpiarArchivo} disabled={enviando} aria-label="Quitar archivo"><Trash2 size={14} /></button>
                    </div>
                  )}
                  <input ref={inputRef} type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => elegirArchivo(e.target.files?.[0])} />
                </div>

                <div className="rp-grid">
                  <label className="rp-field">
                    <span className="rp-label">Fecha de pago</span>
                    <input className="input" type="date" value={fechaPago} max={hoyMx()} min="2020-01-01" onChange={e => setFechaPago(e.target.value)} required disabled={enviando} />
                  </label>
                  <label className="rp-field">
                    <span className="rp-label">Método de pago</span>
                    <select className="input" value={metodo} onChange={e => setMetodo(e.target.value)} disabled={enviando}>
                      {METODOS_PAGO.map(m => <option key={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className="rp-field rp-wide">
                    <span className="rp-label">Referencia bancaria o clave de rastreo <i>opcional</i></span>
                    <input className="input" value={refBanco} maxLength={60} onChange={e => setRefBanco(e.target.value)} placeholder="Ej. 2026120740014TRANS0000123" disabled={enviando} />
                  </label>
                  <label className="rp-field rp-wide">
                    <span className="rp-label">Nota para Tesorería <i>opcional</i></span>
                    <textarea className="input" rows={2} value={nota} maxLength={500} onChange={e => setNota(e.target.value)} placeholder="Ej. Pago realizado desde la cuenta de mi empresa." disabled={enviando} />
                  </label>
                </div>

                {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}

                <div className="rp-actions rp-actions--split">
                  <button type="button" className="btn ghost" onClick={() => { setError(null); setVista("referencia") }} disabled={enviando}><ArrowLeft size={15} /> Atrás</button>
                  <button type="submit" className="btn primary" disabled={enviando || procesando}>
                    {enviando ? <><Loader2 size={15} className="rp-spin" /> Enviando…</> : <><Send size={15} /> Enviar a Tesorería</>}
                  </button>
                </div>
                <p className="rp-secure"><ShieldCheck size={13} /> Tu comprobante solo lo ven tú, Administración y Tesorería.</p>
              </form>
            )}

            {/* ── Paso 3: acuse ── */}
            {vista === "enviado" && acuse && (
              <div className="rp-body">
                <div className="rp-success">
                  <span className="rp-success__ico"><Check size={28} strokeWidth={2.6} /></span>
                  <b>¡Comprobante enviado!</b>
                  <p>Tesorería revisará tu pago y te confirmará por <b>Mensajes</b>. Mientras tanto, tu pago aparecerá como <em className="rp-chip info">En revisión</em>.</p>
                </div>
                <dl className="rp-acuse">
                  <div><dt>Acuse</dt><dd className="mono">{acuse.acuse}</dd></div>
                  <div><dt>Recibido</dt><dd>{new Date(acuse.enviadoAt).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "America/Mexico_City" })}</dd></div>
                  <div><dt>Fecha de pago</dt><dd>{fechaLarga(fechaPago)} · {metodo}</dd></div>
                  {acuse.pagos.map(p => <div key={p.folio}><dt className="mono">{p.folio}</dt><dd>{p.concepto} · <b className="mono">{dinero(p.monto)}</b></dd></div>)}
                  <div className="rp-acuse__total"><dt>Total reportado</dt><dd className="mono">{dinero(acuse.total)}</dd></div>
                </dl>
                <div className="rp-actions">
                  <button type="button" className="btn" onClick={() => copiar(`Acuse ${acuse.acuse} · ${dinero(acuse.total)} · ${new Date(acuse.enviadoAt).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })}`, "Acuse")}><Copy size={15} /> Copiar acuse</button>
                  <Link className="btn" href="/dashboard/mensajes"><MessageCircle size={15} /> Ver en Mensajes</Link>
                  <button type="button" className="btn primary" onClick={cerrar}><Check size={15} /> Listo</button>
                </div>
              </div>
            )}

            {aviso && <div className={`rp-toast ${aviso.tono}`} role="status">{aviso.tono === "ok" ? <Check size={14} /> : <AlertTriangle size={14} />}{aviso.texto}</div>}
          </div>
        </div>
      )}
    </>
  )
}
