"use client"
import { useEffect, useRef, useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import CimeLogo3D from "@/components/CimeLogo3D"

// Mapa 3D de Veracruz renderizado en Blender en dos capas: fondo fijo (veracruz-3d-fondo.webp) y estado con transparencia (veracruz-3d-mapa.webp), 4:3.
// Coordenadas en % del render, proyectadas desde la cámara de la escena.
type Lado = "der" | "izq"
const CIUDADES: [string, number, number, Lado][] = [
  ["Tuxpan",               38.40, 32.82, "der"],
  ["Poza Rica",            37.20, 37.70, "izq"],
  ["Papantla",             38.86, 39.36, "der"],
  ["Martínez de la Torre", 41.91, 44.73, "der"],
  ["Xalapa",               43.84, 50.07, "der"],
  ["Córdoba",              41.24, 60.69, "der"],
  ["Orizaba",              38.95, 62.28, "izq"],
  ["Boca del Río",         53.22, 58.49, "der"],
  ["Alvarado",             57.52, 64.48, "der"],
  ["San Andrés Tuxtla",    66.70, 71.49, "izq"],
  ["Coatzacoalcos",        79.32, 75.63, "izq"],
  ["Minatitlán",           77.56, 81.96, "izq"],
]
// Caminos (Ruta_1…4) y contorno superior del estado, proyectados desde Blender (px del render 1920×1440)
const RUTAS: [string, number][] = [
  ["M738 476 L715 546 L746 570 L805 647 L842 724", 295],
  ["M842 724 L1002 825 L1022 845 L1104 931 L1280 1032 L1522 1092 L1488 1183", 886],
  ["M1002 825 L792 877 L748 900", 266],
  ["M842 724 L792 877", 161],
]
const CONTORNO = "M498 244 L507 244 L531 243 L562 256 L564 264 L544 279 L527 292 L519 301 L505 306 L508 319 L519 335 L482 346 L478 354 L483 370 L487 378 L495 392 L495 406 L502 427 L517 434 L540 436 L554 440 L561 452 L544 465 L536 476 L515 486 L493 485 L481 498 L459 511 L466 520 L457 532 L437 547 L439 572 L457 578 L468 574 L498 563 L518 547 L541 540 L558 530 L573 539 L580 547 L595 538 L603 524 L604 512 L626 492 L648 501 L653 532 L656 540 L672 549 L664 560 L642 559 L637 581 L629 592 L630 610 L667 631 L686 622 L695 613 L720 611 L742 615 L763 628 L755 642 L738 657 L728 673 L720 687 L697 728 L700 757 L701 774 L726 779 L745 794 L765 798 L790 806 L775 823 L738 826 L721 839 L709 862 L714 874 L695 893 L683 933 L704 944 L729 950 L733 965 L758 984 L792 968 L814 985 L831 989 L861 1018 L865 1003 L860 977 L869 961 L905 966 L927 972 L941 995 L954 1008 L970 1033 L976 1048 L983 1064 L1011 1086 L1043 1093 L1095 1093 L1104 1116 L1117 1144 L1108 1160 L1100 1175 L1095 1210 L1130 1228 L1173 1240 L1190 1242 L1213 1242 L1221 1239 L1264 1219 L1287 1252 L1323 1299 L1398 1336 L1407 1359 L1738 1371 L1776 1344 L1796 1325 L1784 1297 L1787 1260 L1738 1224 L1682 1200 L1668 1183 L1655 1184 L1629 1167 L1635 1146 L1630 1138 L1616 1108 L1528 1106 L1502 1091 L1459 1081 L1443 1053 L1429 1040 L1397 1014 L1382 994 L1340 984 L1327 981 L1301 961 L1257 944 L1235 945 L1183 942 L1142 937 L1099 919 L1071 902 L1059 865 L1044 864 L1026 852 L1021 830 L1018 826 L983 806 L971 787 L974 772 L958 740 L952 723 L949 709 L940 688 L909 652 L815 561 L772 523 L756 481 L736 407 L762 372 L734 346 L698 310 L679 271 L666 263 L648 250 L642 245 L632 244 L619 236 L606 227 L588 229 L581 230 L560 235 L550 234 L525 239 L509 238 L498 244 Z"
const CONTORNO_LEN = 5005

/** Duración del recorrido de una chispa según la longitud del camino (≈250 px/s). */
const dur = (len: number) => Math.max(1.4, len / 250)

const SEDE = { x: 52.17, y: 56.92 }
const MEDALLON = { x: 68.14, y: 40.28, d: 10.26 }
const GOLFO = { x: 76.97, y: 30.87 }

export default function LoginClient() {
  const router    = useRouter()
  const artRef    = useRef<HTMLDivElement>(null)

  // Inclinación 3D de la forma del estado siguiendo el cursor (el fondo queda fijo) (suavizada; sin efecto en táctil ni con reduced-motion)
  useEffect(() => {
    const el = artRef.current
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover) and (pointer: fine)").matches) return
    const tgt = { x: 0, y: 0, l: 0 }, cur = { x: 0, y: 0, l: 0 }
    let raf = 0
    const tick = () => {
      cur.x += (tgt.x - cur.x) * 0.07
      cur.y += (tgt.y - cur.y) * 0.07
      cur.l += (tgt.l - cur.l) * 0.06
      el.style.setProperty("--lift", cur.l.toFixed(4))
      el.style.setProperty("--px", cur.x.toFixed(4))
      el.style.setProperty("--py", cur.y.toFixed(4))
      raf = Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) + Math.abs(tgt.l - cur.l) > 0.0005 ? requestAnimationFrame(tick) : 0
    }
    const go = () => { if (!raf) raf = requestAnimationFrame(tick) }
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      tgt.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1))
      tgt.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1))
      tgt.l = 1; go()
    }
    const leave = () => { tgt.x = 0; tgt.y = 0; tgt.l = 0; go() }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerleave", leave)
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf) }
  }, [])

  const [identifier, setIdentifier] = useState("")
  const [password,   setPassword]   = useState("")
  const [showPass,   setShowPass]   = useState(false)
  const [error,      setError]      = useState("")
  const [loading,    setLoading]    = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!identifier || !password) { setError("Escribe tu número de colegiado y tu contraseña."); return }
    setLoading(true); setError("")
    const res = await signIn("credentials", { identifier: identifier.toLowerCase(), password, redirect: false })
    setLoading(false)
    if (res?.error) { setError("Número de colegiado o contraseña incorrectos."); return }
    router.refresh()
    router.push("/")
  }

  return (
    <div className="login">
      {/* Panel izquierdo — mapa 3D de Veracruz */}
      <div className="login-art" ref={artRef}>
        <div className="lm" aria-hidden="true">
          <div className="lm-stage">
            {/* Fondo fijo (piso y ambientación) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="lm-bg" src="/brand/veracruz-3d-fondo.webp" alt="" width={1920} height={1440} fetchPriority="high" decoding="async" />
            <span className="lm-golfo" style={{ left: `${GOLFO.x}%`, top: `${GOLFO.y}%` }}>Golfo de México</span>

            {/* Solo la forma del estado se mueve con el cursor */}
            <div className="lm-geo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="lm-map" src="/brand/veracruz-3d-mapa.webp" alt="" width={1920} height={1440} fetchPriority="high" decoding="async" />
              {/* Electricidad recorriendo los caminos (ida en cian, regreso en dorado) y el contorno */}
              <svg className="lm-flow" viewBox="0 0 1920 1440" preserveAspectRatio="none">
                <path className="lm-edge" d={CONTORNO} pathLength={100} style={{ "--t": `${CONTORNO_LEN / 260}s` } as React.CSSProperties} />
                <path className="lm-edge" d={CONTORNO} pathLength={100} style={{ "--t": `${CONTORNO_LEN / 260}s`, "--dl": `${-CONTORNO_LEN / 520}s` } as React.CSSProperties} />
                {RUTAS.map(([d, len], i) => {
                  const t = dur(len)
                  const v = (dl: number) => ({ "--t": `${t}s`, "--dl": `${dl}s` }) as React.CSSProperties
                  return (
                    <g key={i}>
                      <path className="lm-wire" d={d} style={{ animationDelay: `${-i * 0.8}s` }} />
                      <path className="lm-spark ida cola"   d={d} pathLength={100} style={v(-i * 0.37)} />
                      <path className="lm-spark ida punta"  d={d} pathLength={100} style={v(-i * 0.37)} />
                      <path className="lm-spark vuelta cola"  d={d} pathLength={100} style={v(-t / 2 - i * 0.21)} />
                      <path className="lm-spark vuelta punta" d={d} pathLength={100} style={v(-t / 2 - i * 0.21)} />
                    </g>
                  )
                })}
              </svg>
              {CIUDADES.map(([nombre, x, y, lado], i) => (
                <span key={nombre} className={`lm-pin ${lado}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i * 0.37) % 2.4}s` }}>
                  <i /><b>{nombre}</b>
                </span>
              ))}
              <span className="lm-sede" style={{ left: `${SEDE.x}%`, top: `${SEDE.y}%` }}><i /><i /></span>
              <span className="lm-medallon" style={{ left: `${MEDALLON.x}%`, top: `${MEDALLON.y}%`, width: `${MEDALLON.d}%` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/cime-3d-emblem.webp" alt="" />
                <span className="lm-medallon-tag"><b>Veracruz · CIME</b><small>Sede del Colegio</small></span>
              </span>
            </div>
          </div>
        </div>

        {/* Marca — emblema 3D con fondo transparente */}
        <div className="brand">
          <CimeLogo3D variant="emblem" size={68} float priority alt="CIME" className="brand-emblem" />
          <div>
            <div className="brand-name">CIME VERACRUZ</div>
            <div className="brand-sub">Colegio de Ingenieros Mecánicos y Electricistas</div>
          </div>
        </div>

        <div className="login-hero">
          <h1>Tu ejercicio profesional, <em>conectado.</em></h1>
        </div>
      </div>

      {/* Panel derecho — formulario */}
      <div className="login-panel">
        <div className="login-card">
          {/* Logo CIME centrado — como EMINUS */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div className="login-logo-stage">
              <CimeLogo3D size={164} spin float shadow priority alt="CIME Veracruz" />
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontWeight: 800, fontSize: "1.05rem", letterSpacing: ".04em", color: "var(--fg)" }}>
 CIME VERACRUZ
              </div>
              <div style={{ fontSize: ".8rem", color: "var(--muted)", marginTop: 2 }}>
 Colegio de Ingenieros Mecánicos y Electricistas
              </div>
            </div>
          </div>

          <header style={{ textAlign: "center" }}>
            <span className="eyebrow">Acceso seguro</span>
            <h2>Inicio de <b>sesión</b></h2>
            <p className="muted" style={{ fontSize: ".9rem" }}>
 Entra con tu número de colegiado o correo registrado.
            </p>
          </header>

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 20 }} noValidate>
            {error && (
              <div className="form-err" role="alert">
                <svg className="ico sm" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 9v4" /><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z" /><path d="M12 16h.01" /></svg>
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: "grid", gap: 16 }}>
              <div className="field">
                <label htmlFor="identifier">Número de colegiado o correo</label>
                <div className="input-wrap">
                  <svg className="ico sm" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M3 4m0 3a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v10a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3z" /><path d="M9 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M15 8l2 0" /><path d="M15 12l2 0" /><path d="M7 16l10 0" /></svg>
                  <input
                    className="input" id="identifier" type="text"
                    autoComplete="username" placeholder="Ej. 0427 o nombre@correo.mx"
                    value={identifier} onChange={e => setIdentifier(e.target.value)} required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="password">Contraseña</label>
                <div className="input-wrap">
                  <svg className="ico sm" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z" /><path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0" /><path d="M8 11v-4a4 4 0 1 1 8 0v4" /></svg>
                  <input
                    className="input" id="password"
                    type={showPass ? "text" : "password"}
                    autoComplete="current-password" placeholder="Tu contraseña"
                    style={{ paddingRight: 48 }}
                    value={password} onChange={e => setPassword(e.target.value)} required
                  />
                  <button type="button" className="icon-btn reveal" onClick={() => setShowPass(v => !v)} aria-label={showPass ? "Ocultar" : "Mostrar"}>
                    {showPass
                      ? <svg className="ico sm" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M10.585 10.587a2 2 0 0 0 2.829 2.828" /><path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87" /><path d="M3 3l18 18" /></svg>
                      : <svg className="ico sm" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0" /><path d="M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6" /></svg>
                    }
                  </button>
                </div>
              </div>

              <button
                className="btn primary block" type="submit"
                style={{ height: 46 }} disabled={loading}
              >
                {loading ? "Verificando…" : "Entrar al portal →"}
              </button>
            </div>
          </form>

          <p className="login-foot">
 Conexión cifrada · Sesión protegida<br />
            © 2026 CIME Veracruz
          </p>
        </div>
      </div>
    </div>
  )
}
