"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Copy, Check } from "lucide-react"

/** Marca como leídos los avisos del curso al abrir la pestaña de avisos. */
export function MarcarAvisosLeidos({ cursoId, pendientes }: { cursoId: string; pendientes: number }) {
  const router = useRouter()
  useEffect(() => {
    if (!pendientes) return
    const t = setTimeout(() => {
      fetch(`/api/cursos/${cursoId}/avisos`, { method: "POST" }).then(r => r.ok && router.refresh()).catch(() => {})
    }, 1200)
    return () => clearTimeout(t)
  }, [cursoId, pendientes, router])
  return null
}

/** Botón para copiar enlace, ID o código de una reunión. */
export function Copiar({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button type="button" className="cu-copy" onClick={() => navigator.clipboard?.writeText(valor).then(() => { setOk(true); setTimeout(() => setOk(false), 1600) })} aria-label={`Copiar ${etiqueta}`}>
      {ok ? <Check size={12} /> : <Copy size={12} />} {ok ? "Copiado" : etiqueta}
    </button>
  )
}
