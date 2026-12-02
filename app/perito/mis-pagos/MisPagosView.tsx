"use client"

interface PagoCursoPerito {
  id: string
  usuarioId: string
  anio: number
  mes: number | null
  concepto: string
  monto: number
  pagado: number
  saldo: number
  estado: string
  notas: string | null
  orden: number
  createdAt: string | Date
  updatedAt: string | Date
}

interface Props {
  pagos: PagoCursoPerito[]
  /** Contenido extra bajo el aviso de saldo (p. ej. tarifas vigentes con IVA). */
  children?: React.ReactNode
  nombre: string
  numeroPerito: string | null
}

// Estado → etiqueta y tono del sistema de diseño (chip ok/bad/warn/info)
function estadoInfo(estado: string): { label: string; tono: string } {
  const e = estado.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[_\s]+/g, " ").trim()
  if (e === "PAGO" || e === "PAGADO") return { label: "Pagó", tono: "ok" }
  if (e === "NO PAGO") return { label: "No pagó", tono: "bad" }
  if (e === "PARCIAL") return { label: "Parcial", tono: "warn" }
  if (e === "EXENTO") return { label: "Exento", tono: "" }
  return { label: "Pendiente", tono: "info" }
}

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]

const fmt = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })

export default function MisPagosView({ pagos, nombre, numeroPerito, children }: Props) {
  const totalMonto = pagos.reduce((s, p) => s + p.monto, 0)
  const totalPagado = pagos.reduce((s, p) => s + p.pagado, 0)
  const totalSaldo = pagos.reduce((s, p) => s + p.saldo, 0)

  const resumen = [
    { label: "Total facturado", value: fmt(totalMonto), color: "var(--fg)" },
    { label: "Total pagado", value: fmt(totalPagado), color: "var(--ok)" },
    { label: "Saldo pendiente", value: fmt(totalSaldo), color: totalSaldo > 0 ? "var(--bad)" : "var(--ok)" },
    { label: "Cursos registrados", value: String(pagos.length), color: "var(--fg)" },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Estado de cuenta</h1>
          <p>
            {nombre}
            {numeroPerito && <span className="mono" style={{ marginLeft: 10 }}>CIME-PER-{numeroPerito}</span>}
          </p>
        </div>
      </div>

      {totalSaldo > 0 ? (
        <div className="mp-alert bad" role="status">
          <b>Tienes un saldo pendiente de {fmt(totalSaldo)}</b>
          <span>Comunícate con la administración para regularizar tu situación.</span>
        </div>
      ) : pagos.length > 0 ? (
        <div className="mp-alert ok" role="status">
          <b>Tus pagos están al día.</b>
        </div>
      ) : null}

      {children}

      <div className="grid g-4 mp-resumen">
        {resumen.map(c => (
          <div key={c.label} className="card stat">
            <span className="eyebrow">{c.label}</span>
            <b className="mono" style={{ color: c.color, fontFamily: "var(--f-body)", fontSize: "1.5rem" }}>{c.value}</b>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-h"><h2>Historial de cursos y pagos</h2></div>
        {pagos.length === 0 ? (
          <div className="empty">
            No tienes registros de pago en el sistema.
            <span style={{ fontSize: ".8rem" }}>Contacta a la administración si crees que esto es un error.</span>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Año</th>
                  <th>Mes</th>
                  <th>Concepto / curso</th>
                  <th style={{ textAlign: "right" }}>Monto</th>
                  <th style={{ textAlign: "right" }}>Pagado</th>
                  <th style={{ textAlign: "right" }}>Saldo</th>
                  <th>Estado</th>
                  <th>Notas</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map(pago => {
                  const ec = estadoInfo(pago.estado)
                  return (
                    <tr key={pago.id}>
                      <td className="num">{pago.anio}</td>
                      <td className="muted">{pago.mes ? MESES[pago.mes] : "—"}</td>
                      <td style={{ fontWeight: 500 }}>{pago.concepto}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{fmt(pago.monto)}</td>
                      <td className="mono" style={{ textAlign: "right", color: "var(--ok)" }}>{fmt(pago.pagado)}</td>
                      <td className="mono" style={{ textAlign: "right", fontWeight: 700, color: pago.saldo > 0 ? "var(--bad)" : "var(--ok)" }}>{fmt(pago.saldo)}</td>
                      <td><span className={`chip nodot ${ec.tono}`}>{ec.label}</span></td>
                      <td className="muted" style={{ fontSize: ".8rem" }}>{pago.notas || "—"}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="mp-total">
                  <td colSpan={3}>Totales</td>
                  <td className="mono" style={{ textAlign: "right" }}>{fmt(totalMonto)}</td>
                  <td className="mono" style={{ textAlign: "right", color: "var(--ok)" }}>{fmt(totalPagado)}</td>
                  <td className="mono" style={{ textAlign: "right", color: totalSaldo > 0 ? "var(--bad)" : "var(--ok)" }}>{fmt(totalSaldo)}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <p className="muted" style={{ fontSize: ".78rem", lineHeight: 1.6, margin: 0, maxWidth: "75ch" }}>
        Este estado de cuenta es de solo lectura. Si detectas algún error o discrepancia en tus registros,
        ponte en contacto con la tesorería del Colegio de Ingenieros Mecánicos y Electricistas de Veracruz.
      </p>
    </>
  )
}
