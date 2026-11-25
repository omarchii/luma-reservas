ALTER TABLE "photo" ADD COLUMN "focus" jsonb;--> statement-breakpoint
-- La dirección publicada venía en un solo renglón: se separa igual que splitAddress, para que no salga como cambio por publicar.
UPDATE "publication" SET "snapshot" = jsonb_set(
  "snapshot",
  '{estudio,direccion}',
  ("snapshot"->'estudio'->'direccion') || jsonb_build_object(
    'direccion', regexp_replace("snapshot"->'estudio'->'direccion'->>'direccion', ',?\s*C\.?\s*P\.?\s*\d{5}\s*$', '', 'i'),
    'cp', coalesce(substring("snapshot"->'estudio'->'direccion'->>'direccion' from '(?i)C\.?\s*P\.?\s*(\d{5})\s*$'), ''),
    'ciudad', 'Cancún',
    'estado', 'Quintana Roo'
  )
)
WHERE jsonb_typeof("snapshot"->'estudio'->'direccion'->'direccion') = 'string' AND "snapshot"->'estudio'->'direccion'->'cp' IS NULL;
