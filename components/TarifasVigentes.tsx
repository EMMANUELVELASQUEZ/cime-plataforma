import Link from "next/link"
import PrecioIva from "@/components/PrecioIva"

type Plan = { id: string; nombre: string; tipo: string; monto: number; iva: boolean }

/** Tarifas vigentes del colegio con el IVA desglosado, para las páginas de pagos. */
export default function TarifasVigentes({ planes, href }: { planes: Plan[]; href: string }) {
  if (planes.length === 0) return null
  return (
    <section className="card card-b" style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <span className="eyebrow">Tarifas vigentes</span>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: ".85rem" }}>
            Importes oficiales del colegio. Cuando un concepto causa IVA, el total ya lo incluye.
          </p>
        </div>
        <Link href={href} className="btn" style={{ fontSize: ".82rem" }}>Ver planes y solicitar</Link>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
        {planes.map(p => (
          <div key={p.id} style={{ display: "grid", gap: 8, alignContent: "start" }}>
            <div>
              <span className="eyebrow" style={{ fontSize: ".66rem" }}>{p.tipo}</span>
              <div style={{ fontWeight: 700, fontSize: ".95rem", marginTop: 2 }}>{p.nombre}</div>
            </div>
            <PrecioIva monto={p.monto} iva={p.iva} />
          </div>
        ))}
      </div>
    </section>
  )
}
