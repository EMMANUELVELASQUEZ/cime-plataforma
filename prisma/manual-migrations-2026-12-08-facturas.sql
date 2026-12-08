-- CreateTable
CREATE TABLE "Factura" (
    "id" TEXT NOT NULL,
    "serie" TEXT NOT NULL DEFAULT '',
    "folio" TEXT NOT NULL,
    "uuid" TEXT,
    "fechaEmision" TIMESTAMP(3) NOT NULL,
    "usuarioId" TEXT,
    "rfc" TEXT NOT NULL,
    "razonSocial" TEXT NOT NULL,
    "regimen" TEXT,
    "codigoPostal" TEXT,
    "usoCfdi" TEXT NOT NULL DEFAULT 'G03',
    "metodoPago" TEXT NOT NULL DEFAULT 'PUE',
    "formaPago" TEXT NOT NULL DEFAULT '03',
    "concepto" TEXT NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "iva" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "pagoId" TEXT,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Factura_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchivoFactura" (
    "id" TEXT NOT NULL,
    "facturaId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "datos" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivoFactura_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Factura_uuid_key" ON "Factura"("uuid");

-- CreateIndex
CREATE INDEX "Factura_fechaEmision_idx" ON "Factura"("fechaEmision");

-- CreateIndex
CREATE INDEX "Factura_usuarioId_idx" ON "Factura"("usuarioId");

-- CreateIndex
CREATE INDEX "Factura_pagoId_idx" ON "Factura"("pagoId");

-- CreateIndex
CREATE UNIQUE INDEX "Factura_serie_folio_key" ON "Factura"("serie", "folio");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivoFactura_facturaId_tipo_key" ON "ArchivoFactura"("facturaId", "tipo");

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Factura" ADD CONSTRAINT "Factura_pagoId_fkey" FOREIGN KEY ("pagoId") REFERENCES "Pago"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivoFactura" ADD CONSTRAINT "ArchivoFactura_facturaId_fkey" FOREIGN KEY ("facturaId") REFERENCES "Factura"("id") ON DELETE CASCADE ON UPDATE CASCADE;

