-- Las fotos que ya existan en una base local se clasifican por dónde se usan: la del espacio 1 de la
-- galería es vertical, la de los espacios 2 y 3 cuadrada, y las demás (equipo o sin usar) quedan como
-- de equipo. Luego la columna pasa a ser obligatoria, sin valor por omisión.
ALTER TABLE "photo" ADD COLUMN "purpose" text;--> statement-breakpoint
UPDATE "photo" SET "purpose" = CASE
  WHEN EXISTS (SELECT 1 FROM "gallery_slot" g WHERE g."photo_id" = "photo"."id" AND g."slot" = 1) THEN 'galeria_vertical'
  WHEN EXISTS (SELECT 1 FROM "gallery_slot" g WHERE g."photo_id" = "photo"."id" AND g."slot" IN (2, 3)) THEN 'galeria_cuadrada'
  ELSE 'equipo'
END;--> statement-breakpoint
ALTER TABLE "photo" ALTER COLUMN "purpose" SET NOT NULL;
