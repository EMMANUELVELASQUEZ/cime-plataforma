-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "numeroHoja" INTEGER;

-- CreateTable
CREATE TABLE "BitacoraCambio" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorNombre" TEXT NOT NULL,
    "peritoId" TEXT,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "accion" TEXT NOT NULL,
    "campo" TEXT,
    "antes" TEXT,
    "despues" TEXT,
    "resumen" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BitacoraCambio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BitacoraCambio_peritoId_createdAt_idx" ON "BitacoraCambio"("peritoId", "createdAt");

-- CreateIndex
CREATE INDEX "BitacoraCambio_createdAt_idx" ON "BitacoraCambio"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_numeroHoja_key" ON "Usuario"("numeroHoja");


-- Llenado: cada perito conserva el número de hoja que hoy ve (orden alfabético por nombre)
UPDATE "Usuario" u SET "numeroHoja" = x.n
FROM (SELECT id, row_number() OVER (ORDER BY nombre, id) AS n FROM "Usuario" WHERE rol = 'PERITO') x
WHERE u.id = x.id AND u."numeroHoja" IS NULL;
