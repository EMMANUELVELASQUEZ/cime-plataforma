/**
 * Lector mínimo de CFDI 3.3 / 4.0 (XML timbrado del SAT) para llenar el libro de facturas.
 * No valida sellos: solo extrae los datos que se capturan en la hoja.
 */
export interface DatosCfdi {
  serie: string; folio: string; fechaEmision: string; subtotal: number; iva: number; total: number
  rfc: string; razonSocial: string; regimen: string | null; codigoPostal: string | null; usoCfdi: string
  metodoPago: string; formaPago: string; uuid: string | null; concepto: string; emisorRfc: string | null
  emisorNombre: string; emisorRegimen: string | null
  tipoComprobante: string
}

const ENT: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" }
const des = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, m => ENT[m]).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))

function etiqueta(xml: string, nombre: string): string | null {
  const m = xml.match(new RegExp(`<(?:[A-Za-z0-9]+:)?${nombre}\\b([^>]*)>`))
  return m ? m[1] : null
}
function attr(tag: string | null, nombre: string): string | null {
  if (!tag) return null
  const m = tag.match(new RegExp(`(?:^|\\s)${nombre}\\s*=\\s*"([^"]*)"`)) ?? tag.match(new RegExp(`(?:^|\\s)${nombre}\\s*=\\s*'([^']*)'`))
  return m ? des(m[1]).trim() : null
}
const num = (v: string | null) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0 }

export function leerCfdi(xml: string): DatosCfdi | { error: string } {
  const comp = etiqueta(xml, "Comprobante")
  if (!comp || !/sat\.gob\.mx\/cfd/i.test(xml)) return { error: "El archivo no es un CFDI del SAT (no tiene el nodo Comprobante)." }
  const receptor = etiqueta(xml, "Receptor"), emisor = etiqueta(xml, "Emisor")
  const timbre = etiqueta(xml, "TimbreFiscalDigital")
  const impuestos = xml.match(/<(?:[A-Za-z0-9]+:)?Impuestos\b([^>]*TotalImpuestosTrasladados[^>]*)>/)
  const conceptos = Array.from(xml.matchAll(/<(?:[A-Za-z0-9]+:)?Concepto\b([^>]*)>/g)).map(m => attr(m[1], "Descripcion")).filter(Boolean) as string[]
  const rfc = (attr(receptor, "Rfc") ?? "").toUpperCase()
  if (!rfc) return { error: "El CFDI no trae el RFC del receptor." }
  const subtotal = num(attr(comp, "SubTotal")), total = num(attr(comp, "Total"))
  const descuento = num(attr(comp, "Descuento"))
  const iva = impuestos ? num(attr(impuestos[1], "TotalImpuestosTrasladados")) : Math.max(0, Math.round((total - subtotal + descuento) * 100) / 100)
  const concepto = conceptos.length ? (conceptos.length > 1 ? `${conceptos[0]} (+${conceptos.length - 1} conceptos)` : conceptos[0]) : "Factura"
  return {
    serie: (attr(comp, "Serie") ?? "").toUpperCase(),
    folio: attr(comp, "Folio") ?? (attr(timbre, "UUID") ?? "").slice(0, 8).toUpperCase(),
    fechaEmision: (attr(comp, "Fecha") ?? "").slice(0, 10),
    subtotal: Math.round((subtotal - descuento) * 100) / 100, iva, total,
    rfc, razonSocial: (attr(receptor, "Nombre") ?? "").toUpperCase(),
    regimen: attr(receptor, "RegimenFiscalReceptor"), codigoPostal: attr(receptor, "DomicilioFiscalReceptor"),
    usoCfdi: attr(receptor, "UsoCFDI") ?? "G03", metodoPago: attr(comp, "MetodoPago") ?? "PUE", formaPago: attr(comp, "FormaPago") ?? "99",
    uuid: (attr(timbre, "UUID") ?? "").toUpperCase() || null, concepto: concepto.slice(0, 600),
    emisorRfc: (attr(emisor, "Rfc") ?? "").toUpperCase() || null, emisorNombre: (attr(emisor, "Nombre") ?? "").toUpperCase(), emisorRegimen: attr(emisor, "RegimenFiscal"),
    tipoComprobante: attr(comp, "TipoDeComprobante") ?? "I",
  }
}
