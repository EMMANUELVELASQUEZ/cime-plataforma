import { prisma } from "@/lib/prisma"
import { Receipt, FileText, Code2 } from "lucide-react"

const dinero = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" })

/** Facturas emitidas al miembro, con su PDF y XML (las pendientes de timbrar no se muestran). */
export default async function MisFacturas({ usuarioId }: { usuarioId: string }) {
  const fs = await prisma.factura.findMany({
    where: { usuarioId, estado: { in: ["EMITIDA", "CANCELADA"] } },
    orderBy: { fechaEmision: "desc" },
    select: {
      id: true, serie: true, folio: true, uuid: true, fechaEmision: true, concepto: true, total: true, estado: true, rfc: true,
      archivos: { select: { id: true, tipo: true } },
    },
  })
  if (!fs.length) return null
  return (
    <div className="card mf">
      <div className="card-h"><h2><Receipt size={16} style={{ verticalAlign: -3, marginRight: 6 }} />Mis facturas</h2><small className="muted">{fs.length} factura{fs.length !== 1 ? "s" : ""}</small></div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Folio</th><th>Fecha</th><th>Concepto</th><th>RFC</th><th style={{ textAlign: "right" }}>Total</th><th>Estado</th><th>Archivos</th></tr></thead>
          <tbody>
            {fs.map(f => {
              const pdf = f.archivos.find(a => a.tipo === "PDF"), xml = f.archivos.find(a => a.tipo === "XML")
              return (
                <tr key={f.id} style={f.estado === "CANCELADA" ? { opacity: .6 } : undefined}>
                  <td className="mono" style={{ fontSize: ".8rem" }} title={f.uuid ?? undefined}>{f.serie ? `${f.serie}-` : ""}{f.folio}</td>
                  <td className="num">{f.fechaEmision.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" })}</td>
                  <td>{f.concepto}</td>
                  <td className="mono" style={{ fontSize: ".78rem" }}>{f.rfc}</td>
                  <td className="mono" style={{ textAlign: "right" }}>{dinero(f.total)}</td>
                  <td><span className={`chip nodot ${f.estado === "EMITIDA" ? "ok" : "bad"}`}>{f.estado === "EMITIDA" ? "Vigente" : "Cancelada"}</span></td>
                  <td>
                    <span style={{ display: "inline-flex", gap: 6 }}>
                      {pdf && <a className="lx-chip ok" href={`/api/tesoreria/facturas/archivo/${pdf.id}`} target="_blank" rel="noopener noreferrer"><FileText size={12} /> PDF</a>}
                      {xml && <a className="lx-chip info" href={`/api/tesoreria/facturas/archivo/${xml.id}`}><Code2 size={12} /> XML</a>}
                      {!pdf && !xml && <span className="muted" style={{ fontSize: ".76rem" }}>En preparación</span>}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
