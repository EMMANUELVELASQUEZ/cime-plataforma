"use client"

import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { CalendarRange } from "lucide-react"

/**
 * Selector del ciclo de refrendo (Padrón, Evaluaciones y Pericias).
 * Muestra los ciclos con datos y ofrece abrir el siguiente.
 */
export default function SelectorCiclo({ ciclos, actual, vigente, onCambio }: {
  ciclos: number[]; actual: number; vigente: number
  /** Si se da, no navega: avisa al componente (p. ej. la Hoja de Peritos). */
  onCambio?: (ciclo: number) => void
}) {
  const router = useRouter()
  const ruta = usePathname()
  const params = useSearchParams()
  const siguiente = Math.max(...ciclos, actual) + 1
  const opciones = Array.from(new Set([...ciclos, actual])).sort((a, b) => b - a)

  function cambiar(v: number) {
    if (onCambio) return onCambio(v)
    const q = new URLSearchParams(params.toString())
    if (v === vigente) q.delete("ciclo"); else q.set("ciclo", String(v))
    router.push(`${ruta}${q.size ? `?${q}` : ""}`, { scroll: false })
  }

  return (
    <label className="sel-ciclo">
      <CalendarRange size={15} aria-hidden />
      <span>Ciclo de refrendo</span>
      <select className="input" value={actual} onChange={e => cambiar(Number(e.target.value))}>
        <option value={siguiente}>{siguiente} · abrir ciclo nuevo</option>
        {opciones.map(c => <option key={c} value={c}>{c}{c === vigente ? " · vigente" : ""}</option>)}
      </select>
    </label>
  )
}
