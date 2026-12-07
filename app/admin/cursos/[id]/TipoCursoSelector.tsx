"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"

const OPC = {
  AUTOGESTIONADO: { label: "Autogestionado · estilo Cisco", aviso: "El curso mostrará a los participantes sus módulos y lecciones para avanzar a su ritmo. Las tareas y exámenes del aula se conservan, pero dejarán de mostrarse." },
  AULA: { label: "Aula virtual · estilo Classroom", aviso: "El curso mostrará a los participantes el Tablón, el Trabajo de clase (grabaciones, materiales, tareas y exámenes) y sus calificaciones. Los módulos y lecciones se conservan, pero dejarán de mostrarse." },
} as const
type T = keyof typeof OPC

export default function TipoCursoSelector({ cursoId, tipo }: { cursoId: string; tipo: T }) {
  const router = useRouter()
  const [guardando, setGuardando] = useState(false)
  async function cambiar(nuevo: T) {
    if (nuevo === tipo) return
    if (!confirm(`¿Cambiar el formato a «${OPC[nuevo].label}»?\n\n${OPC[nuevo].aviso}`)) return
    setGuardando(true)
    const r = await fetch(`/api/admin/cursos/${cursoId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: nuevo }) })
    setGuardando(false)
    if (!r.ok) { alert("No se pudo cambiar el formato."); return }
    router.push(`/admin/cursos/${cursoId}`)
    router.refresh()
  }
  return (
    <label className="au-format">
      <span>Formato</span>
      <select className="input" value={tipo} onChange={e => cambiar(e.target.value as T)} disabled={guardando} aria-label="Formato del curso">
        {(Object.keys(OPC) as T[]).map(k => <option key={k} value={k}>{OPC[k].label}</option>)}
      </select>
      {guardando && <Loader2 size={15} className="rp-spin" />}
    </label>
  )
}
