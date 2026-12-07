"use client"

import { useRef } from "react"

/**
 * Inclina su contenido en 3D siguiendo el puntero (solo mouse; en táctil queda quieto)
 * y publica la posición del reflejo en --gx/--gy. Respeta prefers-reduced-motion.
 * El aspecto lo define la clase .t3d en globals.css.
 */
export default function Tilt3D({ children, className = "", max = 7 }: { children: React.ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef(0)

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || e.pointerType !== "mouse") return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--rx", `${((0.5 - y) * max * 2).toFixed(2)}deg`)
      el.style.setProperty("--ry", `${((x - 0.5) * max * 2).toFixed(2)}deg`)
      el.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`)
      el.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`)
      el.dataset.tilt = "on"
    })
  }

  const leave = () => {
    const el = ref.current
    if (!el) return
    cancelAnimationFrame(frame.current)
    el.style.setProperty("--rx", "0deg")
    el.style.setProperty("--ry", "0deg")
    delete el.dataset.tilt
  }

  return (
    <div ref={ref} className={`t3d ${className}`} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </div>
  )
}
