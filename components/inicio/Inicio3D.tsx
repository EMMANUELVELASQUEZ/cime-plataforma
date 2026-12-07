import Link from "next/link"
import { ArrowRight, AlertCircle } from "lucide-react"
import CimeLogo3D from "@/components/CimeLogo3D"
import Tilt3D from "@/components/Tilt3D"
import HeroParallax from "@/components/HeroParallax"
import CountUp from "@/components/CountUp"

/**
 * Piezas del inicio 3D compartidas por todos los roles (colegiado, perito, tesorería y administración).
 * Estilos: bloque «Inicio del colegiado» (hx-*) en app/globals.css.
 */

const TZ = "America/Mexico_City"

/** Chispas doradas: posición, retraso, duración y tamaño fijos (sin aleatoriedad en el render). */
const CHISPAS = [
  [6, 0, 7, 3], [14, 2.6, 9, 2], [23, 5.1, 8, 3], [31, 1.2, 10, 2], [42, 3.9, 7.5, 2], [51, 6.3, 9.5, 3],
  [58, .6, 8.5, 2], [66, 4.4, 7, 3], [73, 2.1, 10.5, 2], [79, 5.8, 8, 2], [86, 1.7, 9, 3], [93, 3.3, 7.8, 2],
] as const

export type Tono = "blue" | "gold" | "teal" | "violet" | "warn" | "ok" | "bad"

export function saludoActual() {
  const h = Number(new Intl.DateTimeFormat("es-MX", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(new Date()))
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"
}
export function fechaHoy() {
  return new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(new Date())
}

export type Chip = { texto: string; tipo?: "gold" | "mono" | "ok" | "warn" | "bad" }

export type PanelHero = {
  etiqueta: string
  /** Cifra grande; si es número, se anima contando. */
  valor: number | string
  /** Texto junto a la cifra, p. ej. «de 60 horas». */
  unidad?: string
  /** Línea inferior (admite negritas). */
  nota?: React.ReactNode
  /** 0–100: muestra el anillo dorado. Si no se da, se muestra `icono`. */
  anillo?: number
  icono?: React.ReactNode
}

export type AlertaHero = { titulo: string; detalle?: string; href: string; accion: string }

export function HeroInicio({ eyebrow, saludo, nombre, chips, panel, alerta }: {
  eyebrow: string; saludo: string; nombre: string; chips: Chip[]; panel?: PanelHero
  /** Aviso importante dentro del encabezado (p. ej. pago pendiente). */
  alerta?: AlertaHero
}) {
  return (
    <HeroParallax className="hx">
      <div className="hx-bg" aria-hidden>
        <span className="hx-floor" />
        <span className="hx-glow a" />
        <span className="hx-glow b" />
        {CHISPAS.map(([x, d, t, z], i) => (
          <span key={i} className="hx-spark" style={{ left: `${x}%`, animationDelay: `${d}s`, animationDuration: `${t}s`, width: z, height: z }} />
        ))}
        <span className="hx-shine" />
      </div>

      <div className="hx-copy">
        <p className="hx-eyebrow"><span className="hx-live" />{eyebrow}</p>
        <h1>{saludo},<br /><span>{nombre}</span></h1>
        {chips.length > 0 && (
          <ul className="hx-chips">
            {chips.map((c, i) => (
              <li key={i} className={
                c.tipo === "gold" ? "gold hm-num"
                  : c.tipo === "mono" ? "hm-num"
                  : c.tipo ? `st ${c.tipo}` : undefined
              }>{c.texto}</li>
            ))}
          </ul>
        )}

        {panel && (
          <div className="hx-goal" aria-label={`${panel.etiqueta}: ${panel.valor}${panel.unidad ? ` ${panel.unidad}` : ""}`}>
            {panel.anillo !== undefined ? (
              <div className="hx-ring">
                <svg viewBox="0 0 72 72" aria-hidden>
                  <defs>
                    <linearGradient id="hxRing" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#F5D77A" /><stop offset="1" stopColor="#C8952A" />
                    </linearGradient>
                  </defs>
                  <circle cx="36" cy="36" r="30" className="trk" />
                  <circle cx="36" cy="36" r="30" className="val" style={panel.anillo <= 0 ? { opacity: 0 } : undefined} pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, panel.anillo))} 100`} />
                </svg>
                <b><CountUp value={Math.round(panel.anillo)} duration={1200} /><small>%</small></b>
              </div>
            ) : panel.icono ? <span className="hx-goal__ico">{panel.icono}</span> : null}
            <div className="hx-goal__txt">
              <small>{panel.etiqueta}</small>
              <p>
                <strong>{typeof panel.valor === "number" ? <CountUp value={panel.valor} duration={1200} /> : panel.valor}</strong>
                {panel.unidad && <> {panel.unidad}</>}
              </p>
              {panel.nota && <span>{panel.nota}</span>}
            </div>
          </div>
        )}

        {alerta && (
          <Link href={alerta.href} className="hx-alert">
            <span className="hx-alert__ico"><AlertCircle size={18} /></span>
            <span className="hx-alert__txt"><b>{alerta.titulo}</b>{alerta.detalle && <small>{alerta.detalle}</small>}</span>
            <span className="hx-alert__go">{alerta.accion} <ArrowRight size={14} /></span>
          </Link>
        )}
      </div>

      <div className="hx-stage">
        <span className="hx-orbit o1" aria-hidden />
        <span className="hx-orbit o2" aria-hidden />
        <span className="hx-plinth" aria-hidden />
        <CimeLogo3D size={196} spin glow float shadow priority alt="Logotipo de CIME Veracruz" className="hx-logo" />
      </div>
    </HeroParallax>
  )
}

export type Ficha = {
  href: string
  icon: React.ElementType
  /** Número (se anima) o texto ya formateado, p. ej. «$12,400». */
  valor: number | string
  label: string
  /** Línea secundaria opcional bajo la etiqueta. */
  nota?: string
  tono: Tono
  /** Marca la ficha con un punto que late (requiere atención). */
  atencion?: boolean
}

export function FichasInicio({ items, etiqueta = "Resumen", vertical = false, titulo }: {
  items: Ficha[]; etiqueta?: string
  /** Columna vertical compacta (junto a los avisos). */
  vertical?: boolean
  /** Encabezado visible sobre la columna. */
  titulo?: string
}) {
  const nav = (
    <nav className={`hx-stats${vertical ? " vert" : ""}`} aria-label={etiqueta} data-n={items.length}>
      {items.map((s, i) => (
        <Tilt3D key={s.href + s.label} className={`hx-tile ${s.tono}${s.atencion ? " atn" : ""}`} max={vertical ? 4 : 7}>
          <Link href={s.href} className="hx-tile__in">
            <span className="hx-tile__ico"><s.icon size={20} />{s.atencion && <i className="hx-ping" aria-label="Requiere atención" />}</span>
            {vertical ? (
              <>
                <span className="hx-tile__txt">
                  <b aria-label={String(s.valor)} className={typeof s.valor === "string" ? "txt" : undefined}>
                    {typeof s.valor === "number" ? <CountUp value={s.valor} delay={200 + i * 90} /> : s.valor}
                  </b>
                  <small>{s.label}</small>
                  {s.nota && <em className="hx-tile__note">{s.nota}</em>}
                </span>
                <span className="hx-tile__arrow" aria-hidden><ArrowRight size={16} /></span>
              </>
            ) : (
              <>
                <b aria-label={String(s.valor)} className={typeof s.valor === "string" ? "txt" : undefined}>
                  {typeof s.valor === "number" ? <CountUp value={s.valor} delay={200 + i * 90} /> : s.valor}
                </b>
                <small>{s.label}</small>
                {s.nota && <em className="hx-tile__note">{s.nota}</em>}
                <span className="hx-tile__go">Abrir <ArrowRight size={13} /></span>
              </>
            )}
          </Link>
        </Tilt3D>
      ))}
    </nav>
  )
  if (!titulo) return nav
  return (
    <section className="hx-side">
      <div className="ac-h"><h2>{titulo}</h2></div>
      {nav}
    </section>
  )
}
