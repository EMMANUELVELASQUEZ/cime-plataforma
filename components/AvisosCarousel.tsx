"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, ChevronLeft, ChevronRight, Pin, CalendarDays } from "lucide-react"
import type { AvisoItem } from "./AvisosGrid"

/**
 * Portada de avisos del Colegio, estilo «noticia destacada».
 * - Con foto: la foto a todo el ancho con acercamiento lento.
 * - Sin foto: ilustración 3D de marca (mapa de Veracruz o emblema CIME) teñida con el color del tipo.
 * - Pestañas inferiores con barra de progreso; avanza sola y se pausa al pasar el mouse o con el foco.
 * Estilos: bloque «Avisos destacados (ac-*)» en app/globals.css.
 */

const TIPO: Record<string, string> = {
  Urgente: "#F05252", Importante: "#F2B33D", Informativo: "#4C8DF0", Convocatoria: "#2FBF85",
}
const colorTipo = (t: string) => TIPO[t] ?? "#E8C060"

const ARTE = ["/brand/veracruz-3d-mapa.webp", "/brand/cime-3d.webp"] as const

function fotoDe(raw: string | null): string | null {
  if (!raw) return null
  try { return (JSON.parse(raw) as { url?: string }).url ?? null } catch { return raw.startsWith("/") || raw.startsWith("http") || raw.startsWith("data:image/") ? raw : null }
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" })

/** Duración de cada aviso en pantalla (ms). */
const DURACION = 7000

export default function AvisosCarousel({ avisos, titulo = "Avisos del Colegio", href }: {
  avisos: AvisoItem[]; titulo?: string; href?: string
}) {
  const [actual, setActual] = useState(0)
  const [pausa, setPausa] = useState(false)
  // Fuera de pantalla o con la pestaña oculta: no avanza ni anima (ahorra CPU).
  const [oculto, setOculto] = useState(false)
  const raiz = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = raiz.current
    if (!el) return
    let visible = true
    const sync = () => setOculto(!visible || document.hidden)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() })
    io.observe(el)
    document.addEventListener("visibilitychange", sync)
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", sync) }
  }, [])
  const detenido = pausa || oculto
  const total = avisos.length

  const ir = useCallback((i: number) => setActual((i + total) % total), [total])
  const sig = useCallback(() => ir(actual + 1), [actual, ir])
  const ant = useCallback(() => ir(actual - 1), [actual, ir])

  if (total === 0) return null
  const a = avisos[actual]

  return (
    <section ref={raiz} className={`ac${oculto ? " is-off" : ""}`} aria-roledescription="carrusel" aria-label={titulo}>
      <div className="ac-h">
        <h2>{titulo}</h2>
        <span className="ac-count" aria-live="polite">{String(actual + 1).padStart(2, "0")}<i>/</i>{String(total).padStart(2, "0")}</span>
        {href && <Link href={href} className="ac-all">Ver todos <ChevronRight size={15} /></Link>}
      </div>

      <div
        className={`ac-stage${detenido ? " is-paused" : ""}`}
        onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)}
        onFocus={() => setPausa(true)} onBlur={() => setPausa(false)}
        onKeyDown={e => { if (e.key === "ArrowRight") sig(); if (e.key === "ArrowLeft") ant() }}
      >
        {avisos.map((av, i) => {
          const foto = fotoDe(av.imagen)
          const activo = i === actual
          return (
            <article key={av.id} className={`ac-slide${activo ? " on" : ""}`} aria-hidden={!activo} style={{ ["--t" as any]: colorTipo(av.tipo) }}>
              {foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="ac-photo" src={foto} alt="" loading={i === 0 ? "eager" : "lazy"} decoding="async" />
              ) : (
                <div className="ac-art" aria-hidden>
                  <span className="ac-art__grid" />
                  <span className="ac-art__glow" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={`ac-art__img ${i % 2 ? "logo" : "map"}`} src={ARTE[i % ARTE.length]} alt="" loading={i === 0 ? "eager" : "lazy"} decoding="async" />
                </div>
              )}
              <span className="ac-shade" aria-hidden />

              <div className="ac-copy">
                <div className="ac-badges">
                  <span className="ac-badge tipo">{av.tipo}</span>
                  {av.categoria && <span className="ac-badge">{av.categoria}</span>}
                  {av.fijado && <span className="ac-badge gold"><Pin size={11} /> Fijado</span>}
                </div>
                <h3>{av.titulo}</h3>
                <p>{av.contenido}</p>
                <div className="ac-meta">
                  <span><CalendarDays size={14} /> {fecha(av.createdAt)}</span>
                  {href && (
                    <Link href={href} className="ac-cta" tabIndex={activo ? 0 : -1}>
                      Leer aviso <ArrowRight size={15} />
                    </Link>
                  )}
                </div>
              </div>
            </article>
          )
        })}

        {total > 1 && (
          <div className="ac-nav">
            <button type="button" onClick={ant} aria-label="Aviso anterior"><ChevronLeft size={18} /></button>
            <button type="button" onClick={sig} aria-label="Aviso siguiente"><ChevronRight size={18} /></button>
          </div>
        )}
      </div>

      {total > 1 && (
        <div className="ac-tabs" role="tablist" aria-label="Elegir aviso">
          {avisos.map((av, i) => (
            <button
              key={av.id} type="button" role="tab" aria-selected={i === actual}
              className={`ac-tab${i === actual ? " on" : ""}`} onClick={() => ir(i)}
              style={{ ["--t" as any]: colorTipo(av.tipo) }}
            >
              <span className="ac-tab__bar">
                {i === actual && (
                  <i key={`${av.id}-${actual}`} style={{ animationDuration: `${DURACION}ms`, animationPlayState: detenido ? "paused" : "running" }} onAnimationEnd={sig} />
                )}
              </span>
              <small><b />{av.tipo}</small>
              <span className="ac-tab__t">{av.titulo}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
