-- Reportes y pago a coaches · arriba (escrito a mano, como en la 0031 y la 0033). Si alguien tiene ocupada class_session o
-- team_member más de 15 s, la migración falla y se deshace entera y el despliegue se relanza a mano.
-- OJO: esta migración se regenera al unir, porque otra rama usa el mismo número. Lo escrito a mano (esto y el bloque de
-- abajo) no lo escribe drizzle-kit: va otra vez aquí. Las pruebas la buscan por su nombre, «cupo-y-titular».
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "cupo" integer;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "cupo_aproximado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "coach_titular_id" uuid;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_coach_titular_id_team_member_id_fk" FOREIGN KEY ("coach_titular_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_cupo_check" CHECK ("class_session"."cupo" >= 0);--> statement-breakpoint
-- Reportes y pago a coaches · abajo (escrito a mano; si se regenera la migración, va otra vez aquí).
-- El cupo de las clases ya cerradas, con la cuenta de `cupoSql` (src/lib/booking/cupo.ts), como aproximado: los reformers en
-- uso de hoy, más los fuera de uso que alguien tuvo en esa clase.
UPDATE "class_session" c SET
  "cupo" = (select count(*) from "reformer" r where r."in_use")
    + (select count(distinct b."reformer_id") from "booking" b join "reformer" r on r."id" = b."reformer_id"
       where b."class_id" = c."id" and not r."in_use" and b."status" in ('tomada', 'falta')),
  "cupo_aproximado" = true
WHERE c."closed_at" is not null;--> statement-breakpoint
-- La titular de las que ya existen es quien las da, menos en las ajustadas a mano: de esas no se sabe y quedan vacías.
UPDATE "class_session" SET "coach_titular_id" = "coach_id" WHERE "ajustada_at" is null;--> statement-breakpoint
-- Toda clase nace con su titular, la cree quien la cree (el reloj, una clase extra, un horario nuevo).
CREATE FUNCTION class_session_titular() RETURNS trigger AS $$
BEGIN
  IF NEW.coach_titular_id IS NULL THEN NEW.coach_titular_id := NEW.coach_id; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER class_session_titular BEFORE INSERT ON "class_session" FOR EACH ROW EXECUTE FUNCTION class_session_titular();
