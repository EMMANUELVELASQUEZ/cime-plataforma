-- CreateTable
CREATE TABLE "Egreso" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "categoria" TEXT NOT NULL,
    "concepto" TEXT NOT NULL,
    "proveedor" TEXT NOT NULL,
    "rfc" TEXT,
    "formaPago" TEXT NOT NULL DEFAULT '03',
    "referencia" TEXT,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "iva" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'PAGADO',
    "uuid" TEXT,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Egreso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchivoEgreso" (
    "id" TEXT NOT NULL,
    "egresoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "datos" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivoEgreso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Egreso_uuid_key" ON "Egreso"("uuid");

-- CreateIndex
CREATE INDEX "Egreso_fecha_idx" ON "Egreso"("fecha");

-- CreateIndex
CREATE INDEX "Egreso_categoria_idx" ON "Egreso"("categoria");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivoEgreso_egresoId_tipo_key" ON "ArchivoEgreso"("egresoId", "tipo");

-- AddForeignKey
ALTER TABLE "ArchivoEgreso" ADD CONSTRAINT "ArchivoEgreso_egresoId_fkey" FOREIGN KEY ("egresoId") REFERENCES "Egreso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

