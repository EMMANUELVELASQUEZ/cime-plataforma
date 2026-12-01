"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Upload, FileSpreadsheet, Wallet } from "lucide-react"
import Link from "next/link"
import ImportarExcel from "../cobranza-peritos/ImportarExcel"

export default function AccionesLibro() {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="lb-actions">
      <p>
        Los cambios que hagas aquí se reflejan en <b>Cobranza Peritos</b> y en el Excel que descargas.
        Para actualizar todo de golpe, importa el libro completo.
      </p>
      <div className="lb-actions__btns">
        <Link className="btn sm ghost" href="/tesorero/cobranza-peritos"><Wallet size={14} /> Cobranza Peritos</Link>
        <button className="btn sm" onClick={() => setAbierto(true)}><Upload size={14} /> Importar Excel</button>
        <a className="btn sm navy" href="/api/tesoreria/peritos/excel" download><FileSpreadsheet size={14} /> Descargar libro completo</a>
      </div>
      {abierto && <ImportarExcel onClose={() => setAbierto(false)} onDone={() => { setAbierto(false); router.refresh() }} />}
    </div>
  )
}
