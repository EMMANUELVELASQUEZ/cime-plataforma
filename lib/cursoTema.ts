/* Color de identidad por área del curso (mismo cálculo que el catálogo). */
const COLORES = ["#0ea5e9", "#10b981", "#f59e0b", "#6366f1", "#ec4899", "#14b8a6", "#f97316", "#8b5cf6", "#06b6d4", "#84cc16"]
const FONDOS = [
  ["#052233", "#0e4a6e"], ["#05231a", "#0a5c3a"], ["#231a05", "#7a5000"], ["#14102e", "#312e81"], ["#1a0520", "#831843"],
  ["#042021", "#0d4f52"], ["#1e1005", "#7c3608"], ["#140e22", "#3730a3"], ["#042030", "#0e7490"], ["#0f1a04", "#365314"],
]
function hash(area: string) {
  let h = 0
  for (let i = 0; i < area.length; i++) h = (h * 31 + area.charCodeAt(i)) & 0xffff
  return h
}
export function temaCurso(area: string | null | undefined) {
  const h = hash(area || "General")
  const [a, b] = FONDOS[h % FONDOS.length]
  return { color: COLORES[h % COLORES.length], desde: a, hasta: b }
}
