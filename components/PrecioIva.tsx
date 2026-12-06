import { desgloseIva, mxn, IVA_PCT } from "@/lib/iva"

type Props = {
  monto: number
  iva: boolean
  /** "card": bloque completo (planes). "compact": versión para tablas/resúmenes. */
  variant?: "card" | "compact"
}

/**
 * Precio con el IVA a la vista: el TOTAL a pagar en grande, el desglose
 * (subtotal + IVA 16 %) debajo y un aviso que no se puede pasar por alto.
 */
export default function PrecioIva({ monto, iva, variant = "card" }: Props) {
  const d = desgloseIva(monto, iva)

  if (variant === "compact") {
    return (
      <div className="piva-compact">
        <b className="piva-compact-total">{mxn(d.total)}</b>
        {d.aplicaIva ? (
          <span className="piva-compact-note">
            {mxn(d.subtotal)} + {mxn(d.iva)} de IVA ({IVA_PCT}%)
          </span>
        ) : (
          <span className="piva-compact-note">No causa IVA</span>
        )}
      </div>
    )
  }

  return (
    <div className={`piva ${d.aplicaIva ? "con-iva" : "sin-iva"}`}>
      <div className="piva-head">
        <span className="piva-label">Total a pagar</span>
        {d.aplicaIva ? (
          <span className="piva-badge">IVA {IVA_PCT}% incluido en el total</span>
        ) : (
          <span className="piva-badge neutral">No causa IVA</span>
        )}
      </div>

      <div className="piva-total">
        {mxn(d.total)} <small>MXN</small>
      </div>

      {d.aplicaIva && (
        <>
          <dl className="piva-rows">
            <dt>Precio del plan</dt>
            <dd>{mxn(d.subtotal)}</dd>
            <dt>IVA ({IVA_PCT}%)</dt>
            <dd className="piva-iva">+ {mxn(d.iva)}</dd>
            <dt className="piva-sum">Total</dt>
            <dd className="piva-sum">{mxn(d.total)}</dd>
          </dl>
          <p className="piva-aviso" role="note">
            <strong>Importante:</strong> el precio del plan ({mxn(d.subtotal)}) <strong>no incluye IVA</strong>.
            El importe que deberás cubrir es de <strong>{mxn(d.total)}</strong>. Se emite factura electrónica (CFDI).
          </p>
        </>
      )}
    </div>
  )
}
