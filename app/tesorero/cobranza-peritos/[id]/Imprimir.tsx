"use client"

import { Printer } from "lucide-react"

export default function Imprimir() {
  return <button className="btn" onClick={() => window.print()}><Printer size={15} /> Imprimir</button>
}
