import Link from "next/link"
import { Download } from "lucide-react"

type Pub = { id: string; titulo: string; tipo: string; puntos: number | null; fechaEntrega: Date | null; entregas: { usuarioId: string; entregada: boolean; entregadaAt: Date | null; calificacion: number | null }[] }
type Part = { usuarioId: string; nombre: string; numero: string | null; progreso: number; estado: string }

/** Libro de calificaciones: participantes × tareas y exámenes (como en Classroom). */
export default function CalificacionesAdmin({ cursoId, participantes, pubs }: { cursoId: string; participantes: Part[]; pubs: Pub[] }) {
  if (!pubs.length) return <div className="card cu-empty"><p>Cuando asignes tareas o exámenes, aquí verás las calificaciones de todos los participantes.</p></div>
  const ahora = Date.now()
  const celda = (p: Pub, uid: string) => {
    const e = p.entregas.find(x => x.usuarioId === uid)
    if (e?.entregada && e.calificacion !== null) return { v: e.calificacion, t: "cal" }
    if (e?.entregada) return { v: null, t: "ent" }
    if (p.fechaEntrega && ahora > p.fechaEntrega.getTime()) return { v: null, t: "fal" }
    return { v: null, t: "asi" }
  }
  const promedio = (uid: string) => {
    const xs = pubs.map(p => ({ p, c: celda(p, uid) })).filter(x => x.c.t === "cal" && x.p.puntos)
    return xs.length ? xs.reduce((s, x) => s + (x.c.v! / x.p.puntos!) * 100, 0) / xs.length : null
  }
  return (
    <section className="card">
      <div className="card-h">
        <div><h2>Calificaciones</h2><p className="muted" style={{ margin: "2px 0 0", fontSize: ".8rem" }}>Promedio sobre 100 de las actividades calificadas · haz clic en una actividad para revisar entregas</p></div>
        <a className="btn sm ghost" href={`/api/admin/cursos/${cursoId}/calificaciones`}><Download size={14} /> Descargar CSV</a>
      </div>
      <div className="table-wrap au-book">
        <table>
          <thead>
            <tr>
              <th>Participante</th>
              <th className="c">Promedio</th>
              {pubs.map(p => (
                <th key={p.id} className="c au-book__h">
                  <Link href={`/admin/cursos/${cursoId}?vista=trabajo&pub=${p.id}`} title={p.titulo}>
                    <small>{p.tipo === "EXAMEN" ? "Examen" : "Tarea"}{p.fechaEntrega ? ` · ${p.fechaEntrega.toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" })}` : ""}</small>
                    <b>{p.titulo}</b>
                    <small>de {p.puntos ?? 100}</small>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {participantes.map(u => {
              const pr = promedio(u.usuarioId)
              return (
                <tr key={u.usuarioId}>
                  <td><b style={{ fontSize: ".86rem" }}>{u.nombre}</b>{u.numero && <div className="muted mono" style={{ fontSize: ".72rem" }}>CIME-VER-{u.numero}</div>}</td>
                  <td className="c mono" style={{ fontWeight: 800 }}>{pr === null ? "—" : pr.toFixed(1)}</td>
                  {pubs.map(p => {
                    const c = celda(p, u.usuarioId)
                    return (
                      <td key={p.id} className={`c mono au-book__c ${c.t}`}>
                        {c.t === "cal" ? c.v : c.t === "ent" ? "Entregado" : c.t === "fal" ? "Faltante" : "—"}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            {!participantes.length && <tr><td colSpan={pubs.length + 2} className="muted" style={{ textAlign: "center", padding: 24 }}>Aún no hay participantes inscritos.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
