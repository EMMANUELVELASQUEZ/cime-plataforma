"use client"

import { useEffect, useRef } from "react"

/**
 * Contenedor del encabezado con paralaje: publica la posición del puntero
 * en --mx/--my (de -1 a 1) para que cada capa se desplace a distinta profundidad.
 */
export default function HeroParallax({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null)
  const frame = useRef(0)

  // Ahorro de CPU: las animaciones infinitas se pausan fuera de pantalla o con la pestaña oculta.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let visible = true
    const sync = () => { if (visible && !document.hidden) delete el.dataset.off; else el.dataset.off = "1" }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() })
    io.observe(el)
    document.addEventListener("visibilitychange", sync)
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", sync) }
  }, [])

  const move = (e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current
    if (!el || e.pointerType !== "mouse") return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const r = el.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 2 - 1
    const y = ((e.clientY - r.top) / r.height) * 2 - 1
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--mx", x.toFixed(3))
      el.style.setProperty("--my", y.toFixed(3))
      el.dataset.par = "on"
    })
  }
  const leave = () => {
    const el = ref.current
    if (!el) return
    cancelAnimationFrame(frame.current)
    el.style.setProperty("--mx", "0")
    el.style.setProperty("--my", "0")
    delete el.dataset.par
  }

  return <header ref={ref} className={className} onPointerMove={move} onPointerLeave={leave}>{children}</header>
}
