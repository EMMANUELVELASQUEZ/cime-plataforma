import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { leerLibro, emparejar, type PeritoX } from "@/lib/peritosExcel"
import { actorActual, registrarCambios } from "@/lib/bitacora"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const SECCIONES = ["movimientos", "analisis", "cursos", "padron", "evaluaciones", "coordinadores"] as const
type Seccion = typeof SECCIONES[number]

/**
 * Importa el libro de expedientes de peritos.
 * multipart/form-data: archivo, accion = "previsualizar" | "importar", secciones = "movimientos,analisis,…"
 * Por cada perito encontrado se REEMPLAZAN las secciones elegidas (no se duplican datos al reimportar).
 */
export async function POST(req: Request) {
  const session = await auth()
  const role = (session?.user as any)?.role
  if (role !== "ADMIN" && role !== "CONTADOR_TESORERO") return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const fd = await req.formData().catch(() => null)
  const file = fd?.get("archivo")
  if (!fd || !(file instanceof File)) return NextResponse.json({ error: "Adjunte el archivo de Excel." }, { status: 400 })
  if (!/\.xlsx?$/i.test(file.name)) return NextResponse.json({ error: "El archivo debe ser de Excel (.xlsx)." }, { status: 400 })
  if (file.size > 8 * 1024 * 1024) return NextResponse.json({ error: "El archivo supera 8 MB." }, { status: 400 })

  const accion = String(fd.get("accion") ?? "previsualizar")
  const pedidas = String(fd.get("secciones") ?? SECCIONES.join(",")).split(",").filter((s): s is Seccion => (SECCIONES as readonly string[]).includes(s))
  const sec = new Set<Seccion>(pedidas)

  let libro
  try { libro = leerLibro(await file.arrayBuffer()) }
  catch { return NextResponse.json({ error: "No se pudo leer el archivo. Verifique que sea el libro de expedientes de peritos." }, { status: 422 }) }

  const usuarios = await prisma.usuario.findMany({
    where: { rol: "PERITO" },
    select: {
      id: true, nombre: true,
      _count: { select: { pagosCurso: true, movimientosPerito: true, formacionPerito: true, evaluacionesPerito: true } },
    },
  })

  // Agrupa por perito de la plataforma (un mismo perito puede venir escrito de varias formas).
  const grupos = new Map<string, { usuario: typeof usuarios[number]; nombresExcel: string[]; datos: PeritoX }>()
  const noEncontrados: { nombre: string; movimientos: number; analisis: number; cursos: number; evaluaciones: number }[] = []
  for (const p of Array.from(libro.peritos.values())) {
    const u = emparejar(p.nombre, usuarios)
    if (!u) {
      if (p.movimientos.length || p.analisis.length || p.cursos.length || p.evaluaciones.length)
        noEncontrados.push({ nombre: p.nombre, movimientos: p.movimientos.length, analisis: p.analisis.length, cursos: p.cursos.length, evaluaciones: p.evaluaciones.length })
      continue
    }
    const g = grupos.get(u.id)
    if (!g) { grupos.set(u.id, { usuario: u, nombresExcel: [p.nombre], datos: { ...p, movimientos: [...p.movimientos], analisis: [...p.analisis], cursos: [...p.cursos], evaluaciones: [...p.evaluaciones] } }); continue }
    g.nombresExcel.push(p.nombre)
    g.datos.movimientos.push(...p.movimientos); g.datos.cursos.push(...p.cursos); g.datos.evaluaciones.push(...p.evaluaciones)
    if (!g.datos.analisis.length) g.datos.analisis = p.analisis
    g.datos.padron ??= p.padron
  }

  const lista = Array.from(grupos.values()).sort((a, b) => a.usuario.nombre.localeCompare(b.usuario.nombre, "es"))
  const resumen = {
    hojas: libro.hojas.length,
    advertencias: libro.advertencias,
    peritos: lista.map(g => ({
      id: g.usuario.id, nombre: g.usuario.nombre,
      nombresExcel: g.nombresExcel.filter(n => n !== g.usuario.nombre),
      movimientos: g.datos.movimientos.length, analisis: g.datos.analisis.length, cursos: g.datos.cursos.length,
      evaluaciones: g.datos.evaluaciones.length, padron: !!g.datos.padron,
      actuales: { movimientos: g.usuario._count.movimientosPerito, analisis: g.usuario._count.pagosCurso, cursos: g.usuario._count.formacionPerito, evaluaciones: g.usuario._count.evaluacionesPerito },
    })),
    noEncontrados: noEncontrados.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    coordinadores: libro.coordinadores.length,
    totales: {
      movimientos: lista.reduce((s, g) => s + g.datos.movimientos.length, 0),
      analisis: lista.reduce((s, g) => s + g.datos.analisis.length, 0),
      cursos: lista.reduce((s, g) => s + g.datos.cursos.length, 0),
      evaluaciones: lista.reduce((s, g) => s + g.datos.evaluaciones.length, 0),
      padron: lista.filter(g => g.datos.padron).length,
    },
  }

  if (accion !== "importar") return NextResponse.json({ ok: true, ...resumen })
  if (!lista.length) return NextResponse.json({ error: "Ningún perito del archivo coincide con la plataforma." }, { status: 422 })

  await prisma.$transaction(async tx => {
    for (const { usuario, datos } of lista) {
      const usuarioId = usuario.id
      if (sec.has("movimientos") && datos.movimientos.length) {
        await tx.movimientoPerito.deleteMany({ where: { usuarioId } })
        await tx.movimientoPerito.createMany({ data: datos.movimientos.map((m, i) => ({ ...m, orden: i, usuarioId })) })
      }
      if (sec.has("analisis") && datos.analisis.length) {
        await tx.pagoCursoPerito.deleteMany({ where: { usuarioId } })
        await tx.pagoCursoPerito.createMany({ data: datos.analisis.map((a, i) => ({ ...a, mes: null, orden: i, usuarioId })) })
      }
      if (sec.has("cursos") && datos.cursos.length) {
        await tx.formacionPerito.deleteMany({ where: { usuarioId } })
        await tx.formacionPerito.createMany({ data: datos.cursos.map((c, i) => ({ ...c, orden: i, estado: "ACREDITADO", usuarioId })) })
      }
      if (sec.has("evaluaciones") && datos.evaluaciones.length) {
        await tx.evaluacionPerito.deleteMany({ where: { usuarioId, ciclo: libro.ciclo } })
        await tx.evaluacionPerito.createMany({ data: datos.evaluaciones.map(e => ({ ...e, ciclo: libro.ciclo, usuarioId })) })
      }
      if (sec.has("padron") && datos.padron) {
        await tx.validacionPerito.upsert({
          where: { usuarioId_ciclo: { usuarioId, ciclo: libro.ciclo } },
          create: { usuarioId, ciclo: libro.ciclo, ...datos.padron },
          update: datos.padron,
        })
      }
    }
    if (sec.has("coordinadores")) for (const c of libro.coordinadores)
      await tx.coordinadorPericia.upsert({ where: { numero: c.numero }, create: c, update: c })
  }, { timeout: 120_000, maxWait: 10_000 })

  const secciones = Array.from(sec).join(", ")
  await registrarCambios(await actorActual(), lista.map(({ usuario, datos }) => ({
    peritoId: usuario.id, entidad: "importacion", accion: "EDITAR" as const,
    resumen: `Importó desde Excel (${secciones}; ciclo ${libro.ciclo}): ${datos.movimientos.length} movimientos, ${datos.analisis.length} conceptos, ${datos.cursos.length} cursos, ${datos.evaluaciones.length} pericias · ${usuario.nombre}`,
  })))

  return NextResponse.json({ ok: true, importado: true, secciones: Array.from(sec), ...resumen })
}
