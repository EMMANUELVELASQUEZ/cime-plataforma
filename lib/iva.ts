// Cálculo y formato del IVA para planes y cuotas.
// En PlanPago, `monto` es el precio ANTES de impuestos y `iva = true` indica
// que al pagar se agrega el 16 % de IVA.

export const IVA_TASA = 0.16
export const IVA_PCT = Math.round(IVA_TASA * 100)

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export type Desglose = { subtotal: number; iva: number; total: number; aplicaIva: boolean }

export function desgloseIva(monto: number, aplicaIva: boolean): Desglose {
  const subtotal = r2(monto)
  const iva = aplicaIva ? r2(subtotal * IVA_TASA) : 0
  return { subtotal, iva, total: r2(subtotal + iva), aplicaIva }
}

/** $1,160.00 — siempre con centavos, para que el importe no se preste a dudas. */
export const mxn = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
