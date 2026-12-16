CREATE TABLE "cortesia_vista" (
	"sale_id" uuid PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "emergency_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "emergency_phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "cortesia_vista" ADD CONSTRAINT "cortesia_vista_sale_id_package_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."package_sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cortesia_vista" ADD CONSTRAINT "cortesia_vista_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- Paso de datos escrito a mano (primera crítica de la alumna, T11; Decidido 1, 2 y 4; «Preguntas», 1: tabla aparte). Si se vuelve a generar esta migración, pegar de nuevo las sentencias de aquí hasta el DELETE en el mismo lugar, después de los ADD CONSTRAINT, y quitar los DROP COLUMN de student_health que saldrán: esas columnas se borran a mano en una migración posterior.
-- 1. El contacto de emergencia pasa a student, y la copia vieja de student_health se vacía. Sus columnas se quedan en la base, vacías y sin nombrarse en la app, hasta un DROP posterior escrito a mano.
UPDATE "student" SET "emergency_name" = h."emergency_name", "emergency_phone" = h."emergency_phone" FROM "student_health" h WHERE h."student_id" = "student"."id" AND (h."emergency_name" <> '' OR h."emergency_phone" <> '');--> statement-breakpoint
UPDATE "student_health" SET "emergency_name" = '', "emergency_phone" = '' WHERE "emergency_name" <> '' OR "emergency_phone" <> '';--> statement-breakpoint
-- 2. cortesia_vista es solo de agregar, como las ventas: no se edita ni se borra. El disparador de package_sale (0022) no se toca.
CREATE FUNCTION cortesia_vista_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Las cortesías vistas no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER cortesia_vista_no_change BEFORE UPDATE OR DELETE ON "cortesia_vista" FOR EACH ROW EXECUTE FUNCTION cortesia_vista_no_change();--> statement-breakpoint
-- 3. Y solo entra una venta de cortesía con su misma alumna (student_id repite el de la venta: que no se aparten).
CREATE FUNCTION cortesia_vista_de_su_venta() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "package_sale" s WHERE s."id" = NEW.sale_id AND s."student_id" = NEW.student_id AND s."cortesia") THEN
    RAISE EXCEPTION 'Solo se marca vista una cortesía, con su misma alumna';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER cortesia_vista_de_su_venta BEFORE INSERT ON "cortesia_vista" FOR EACH ROW EXECUTE FUNCTION cortesia_vista_de_su_venta();--> statement-breakpoint
-- 4. Las cortesías que ya existen cuentan como vistas: la hoja sale solo con las que se den después (Decidido 2).
INSERT INTO "cortesia_vista" ("sale_id", "student_id", "seen_at") SELECT "id", "student_id", now() FROM "package_sale" WHERE "cortesia";--> statement-breakpoint
-- 5. Fuera los avisos «Reserva confirmada» (todos: los que dejó el estudio no se distinguen) y «Cambiaste tu reserva» (G4). «El estudio cambió tu reserva» es del mismo tipo y se queda (Decidido 4).
DELETE FROM "student_notification" WHERE "kind" = 'reserva_hecha' OR ("kind" = 'reserva_cambiada' AND "title" = 'Cambiaste tu reserva');
