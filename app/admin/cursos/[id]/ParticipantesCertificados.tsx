"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Award, Upload, Download, Eye, Trash2, Loader2, CheckCircle2, AlertTriangle, Search, FileText, X } from "lucide-react"

type Fila = {
  inscripcionId: string; usuarioId: string; nombre: string; correo: string; numero: string | null; estado: string; progreso: number
  certificado: { nombre: string; bytes: number; tipo: string; nota: string | null; subidoPor: string | null; fecha: string } | null
}
const ESTADO: Record<string, { label: string; tone: string }> = {
  INSCRITO: { label: "Inscrito", tone: "info" }, EN_CURSO: { label: "En curso", tone: "info" },
  COMPLETADO: { label: "Concluido", tone: "ok" }, BLOQUEADO: { label: "Suspendido", tone: "bad" },
}
const peso = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** Participantes del curso: avance, conclusión y certificado en Word o PDF. */
export default function ParticipantesCertificados({ cursoId, tipo, filas }: { cursoId: string; tipo: "AULA" | "AUTOGESTIONADO"; filas: Fila[] }) {
  const [q, setQ] = useState("")
  const [subir, setSubir] = useState<Fila | null>(null)
  const lista = filas.filter(f => !q || sinAcentos(`${f.nombre} ${f.correo} ${f.numero ?? ""}`).includes(sinAcentos(q)))
  const conCert = filas.filter(f => f.certificado).length
  const concluidos = filas.filter(f => f.estado === "COMPLETADO").length

  return (
    <section className="au-admin">
      <div className="au-admin__bar">
        <div>
          <h2>Participantes y certificados</h2>
          <p>Cuando un participante termine el curso, sube su certificado en <b>Word o PDF</b>. Aparecerá en su curso para descargarlo y el curso quedará como concluido.</p>
        </div>
        <div className="au-stats">
          <span><b>{filas.length}</b>Inscritos</span>
          <span><b>{concluidos}</b>Concluidos</span>
          <span><b>{conCert}</b>Con certificado</span>
        </div>
      </div>

      {filas.length > 6 && (
        <label className="hp-search" style={{ maxWidth: 360 }}>
          <Search size={15} />
          <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar participante…" />
        </label>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Participante</th><th>Avance</th><th>Estado</th><th>Certificado</th><th style={{ textAlign: "right" }}>Acciones</th></tr></thead>
            <tbody>
              {lista.map(f => <FilaP key={f.inscripcionId} f={f} cursoId={cursoId} tipo={tipo} onSubir={() => setSubir(f)} />)}
              {!lista.length && <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: 24 }}>{filas.length ? "Sin resultados." : "Aún no hay participantes inscritos."}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {subir && <SubirCertificado cursoId={cursoId} f={subir} onCerrar={() => setSubir(null)} />}
    </section>
  )
}

function FilaP({ f, cursoId, tipo, onSubir }: { f: Fila; cursoId: string; tipo: string; onSubir: () => void }) {
  const router = useRouter()
  const [ocupado, setOcupado] = useState(false)
  const e = ESTADO[f.estado] ?? ESTADO.INSCRITO
  async function quitar() {
    if (!confirm(`¿Quitar el certificado de ${f.nombre}? Dejará de verlo en su curso. Su curso seguirá como «${e.label}».`)) return
    const reabrir = false
    setOcupado(true)
    const r = await fetch(`/api/admin/cursos/${cursoId}/certificados`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inscripcionId: f.inscripcionId, reabrir }) })
    setOcupado(false)
    if (!r.ok) { alert("No se pudo quitar el certificado."); return }
    router.refresh()
  }
  return (
    <tr>
      <td><b style={{ fontSize: ".88rem" }}>{f.nombre}</b><div className="muted" style={{ fontSize: ".74rem" }}>{f.numero ? `CIME-VER-${f.numero} · ` : ""}{f.correo}</div></td>
      <td style={{ minWidth: 120 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <span className="mono" style={{ fontSize: ".76rem" }}>{f.estado === "COMPLETADO" ? 100 : f.progreso}%</span>
          <div className="meter" style={{ height: 5 }}><i style={{ width: `${f.estado === "COMPLETADO" ? 100 : f.progreso}%`, background: f.estado === "COMPLETADO" ? "var(--ok)" : "var(--volt)" }} /></div>
        </div>
      </td>
      <td><span className={`chip nodot ${e.tone}`}>{e.label}</span></td>
      <td>
        {f.certificado ? (
          <a className="au-certlink" href={`/api/certificados/${f.inscripcionId}?descargar=1`} title={`Subido por ${f.certificado.subidoPor ?? "—"}`}>
            <FileText size={15} /><span><b>{f.certificado.nombre}</b><small>{peso(f.certificado.bytes)} · {new Date(f.certificado.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</small></span>
          </a>
        ) : <span className="muted" style={{ fontSize: ".8rem" }}>Sin certificado</span>}
      </td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        {f.certificado && f.certificado.tipo === "application/pdf" && <a className="hp-ico" title="Ver" href={`/api/certificados/${f.inscripcionId}`} target="_blank" rel="noopener noreferrer"><Eye size={15} /></a>}
        {f.certificado && <a className="hp-ico" title="Descargar" href={`/api/certificados/${f.inscripcionId}?descargar=1`}><Download size={15} /></a>}
        {f.certificado && <button type="button" className="hp-ico bad" title="Quitar certificado" onClick={quitar} disabled={ocupado}>{ocupado ? <Loader2 size={15} className="rp-spin" /> : <Trash2 size={15} />}</button>}
        {f.estado !== "BLOQUEADO" && (
          <button type="button" className={`btn sm ${f.certificado ? "ghost" : "gold"}`} onClick={onSubir} style={{ marginLeft: 6 }}>
            {f.certificado ? <><Upload size={13} /> Reemplazar</> : <><Award size={13} /> Subir certificado</>}
          </button>
        )}
      </td>
    </tr>
  )
}

function SubirCertificado({ cursoId, f, onCerrar }: { cursoId: string; f: Fila; onCerrar: () => void }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [nota, setNota] = useState(f.certificado?.nota ?? "")
  const [concluir, setConcluir] = useState(f.estado !== "COMPLETADO")
  const [arrastre, setArrastre] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function elegir(fs: FileList | null) {
    const x = fs?.[0]; if (!x) return
    setError(null)
    const e = (x.name.split(".").pop() ?? "").toLowerCase()
    if (!["pdf", "doc", "docx"].includes(e)) { setError("El certificado debe ser Word (.doc, .docx) o PDF."); return }
    if (x.size > 10 * 1048576) { setError("El archivo supera 10 MB."); return }
    setArchivo(x)
  }

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!archivo && !concluir) { setError("Selecciona el certificado."); return }
    setEnviando(true); setError(null)
    const fd = new FormData()
    fd.set("inscripcionId", f.inscripcionId)
    if (archivo) fd.set("archivo", archivo)
    fd.set("nota", nota)
    fd.set("concluir", concluir ? "1" : "0")
    try {
      const r = await fetch(`/api/admin/cursos/${cursoId}/certificados`, { method: "POST", body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "No se pudo subir el certificado.")
      onCerrar(); router.refresh()
    } catch (err: any) { setError(err?.message === "Failed to fetch" ? "Sin conexión. Inténtalo de nuevo." : err.message); setEnviando(false) }
  }

  return (
    <div className="rp-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !enviando) onCerrar() }}>
      <div className="rp-modal" role="dialog" aria-modal="true" aria-labelledby="cert-t">
        <header className="rp-head">
          <span className="rp-head__ico"><Award size={20} /></span>
          <div className="rp-head__txt">
            <span className="rp-eyebrow">Certificado del curso</span>
            <h2 id="cert-t" className="rp-ref" style={{ fontFamily: "inherit" }}>{f.nombre}</h2>
          </div>
          <button type="button" className="rp-close" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><X size={17} /></button>
        </header>
        <form className="rp-body" onSubmit={guardar} noValidate>
          {archivo ? (
            <div className="au-file">
              <span className="au-file__ext">{(archivo.name.split(".").pop() ?? "").toUpperCase()}</span>
              <span><b>{archivo.name}</b><small>{peso(archivo.size)}</small></span>
              <button type="button" className="au-x" onClick={() => setArchivo(null)} aria-label="Quitar" disabled={enviando}><X size={14} /></button>
            </div>
          ) : (
            <button type="button" className={`au-drop${arrastre ? " on" : ""}`} onClick={() => input.current?.click()}
              onDragOver={e => { e.preventDefault(); setArrastre(true) }} onDragLeave={() => setArrastre(false)}
              onDrop={e => { e.preventDefault(); setArrastre(false); elegir(e.dataTransfer.files) }}>
              <Upload size={22} />
              <b>{f.certificado ? "Arrastra el nuevo certificado o haz clic" : "Arrastra el certificado o haz clic para elegirlo"}</b>
              <small>Word (.doc, .docx) o PDF · hasta 10 MB</small>
            </button>
          )}
          <input ref={input} type="file" accept=".pdf,.doc,.docx" hidden onChange={e => { elegir(e.target.files); e.target.value = "" }} />
          {f.certificado && !archivo && <p className="au-muted" style={{ margin: 0 }}>Certificado actual: <b>{f.certificado.nombre}</b>. Si subes uno nuevo, lo reemplaza.</p>}

          <label className="rp-field">
            <span className="rp-label">Nota para el participante <i>opcional</i></span>
            <input className="input" value={nota} onChange={e => setNota(e.target.value)} maxLength={300} placeholder="Ej. Folio CIME-2026-014 · 40 horas" disabled={enviando} />
          </label>
          {f.estado !== "COMPLETADO" && (
            <label className="rp-check" style={{ gridTemplateColumns: "auto 1fr" }}>
              <input type="checkbox" checked={concluir} onChange={e => setConcluir(e.target.checked)} disabled={enviando} />
              <span className="rp-check__txt"><b>Dar por concluido el curso</b><small>Marca el curso como terminado para este participante y le acredita las horas</small></span>
            </label>
          )}
          {error && <div className="rp-note bad" role="alert"><AlertTriangle size={15} /><span>{error}</span></div>}
          <div className="rp-actions rp-actions--split">
            <button type="button" className="btn ghost" onClick={onCerrar} disabled={enviando}>Cancelar</button>
            <button type="submit" className="btn gold" disabled={enviando || (!archivo && !concluir)}>
              {enviando ? <><Loader2 size={15} className="rp-spin" /> Subiendo…</> : archivo ? <><CheckCircle2 size={15} /> Publicar certificado</> : <><CheckCircle2 size={15} /> Concluir sin certificado</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
