"use client"

import { useEffect, useState } from "react"

/** Cuenta de 0 al valor al montarse (curva suave). Con movimiento reducido muestra el valor directo. */
export default function CountUp({ value, duration = 1100, delay = 0 }: { value: number; duration?: number; delay?: number }) {
  const [n, setN] = useState(value)
  useEffect(() => {
    if (value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(value); return }
    setN(0)
    let raf = 0
    const t0 = performance.now() + delay
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / duration))
      setN(Math.round(value * (1 - Math.pow(1 - k, 4))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, delay])
  return <>{n}</>
}
