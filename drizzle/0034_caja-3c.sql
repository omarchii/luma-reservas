-- S0 · arriba (3c). Si alguien ocupa más de 15 s la caja o una de las tablas de abajo, la migración falla y se deshace entera,
-- como la del 3a y la del 3b-1. Si se regenera la migración, esto va otra vez aquí, y también lo del final.
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
-- S0 · Primero la caja, exclusiva (`candadoCaja`): espera a que terminen las ventas de caja a medio guardar, y las que llegan
-- después esperan aquí, sin tener nada. No basta con las tablas: «Llegó sin reserva» lee credit_movement antes de escribir sale,
-- y las demás ventas escriben sale antes que credit_movement. En cualquier orden, una de las dos daba abrazo mortal (40P01).
SELECT pg_advisory_xact_lock(hashtext('luma:caja'));--> statement-breakpoint
-- S0 · Luego las tablas que tocan los ALTER de abajo, en el orden en que las escribe una venta y ya en el grado que piden:
-- student, sale, cash_movement y receipt por las llaves nuevas; credit_movement por su razón nueva. Con ese grado ya alcanza para
-- los índices nuevos de sale y cash_movement: crearlos no pide nada más.
-- El cobro en línea no toma la caja, y no siempre se le espera: si ya escribió sale, sí, aquí, sin tener aún credit_movement ni
-- receipt; pero al empezar una compra se lee credit_movement antes de escribir sale (`crearTx`, compra/empezar.ts), y si la
-- migración entra en medio hay abrazo mortal (40P01): una de las dos cae y se deshace entera, sin daño. Por eso se despliega sin
-- ventas ni compras en línea en curso. Si cae la migración, se vuelve a correr.
LOCK TABLE "student", "sale", "cash_movement" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
LOCK TABLE "credit_movement" IN ACCESS EXCLUSIVE MODE;--> statement-breakpoint
LOCK TABLE "receipt" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
CREATE TABLE "cash_movement_check" (
	"movement_id" uuid PRIMARY KEY NOT NULL,
	"checked_by" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipt_email" (
	"id" uuid PRIMARY KEY NOT NULL,
	"receipt_id" uuid NOT NULL,
	"to_email" text NOT NULL,
	"sent_by" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"error" text,
	CONSTRAINT "receipt_email_to_check" CHECK (char_length("receipt_email"."to_email") between 3 and 254),
	CONSTRAINT "receipt_email_error_check" CHECK ("receipt_email"."error" is null or ("receipt_email"."sent_at" is null and char_length("receipt_email"."error") between 1 and 280))
);
--> statement-breakpoint
CREATE TABLE "venta_vista" (
	"sale_id" uuid PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credit_movement" DROP CONSTRAINT "credit_movement_reason_check";--> statement-breakpoint
ALTER TABLE "cash_movement_check" ADD CONSTRAINT "cash_movement_check_movement_id_cash_movement_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."cash_movement"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_email" ADD CONSTRAINT "receipt_email_receipt_id_receipt_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta_vista" ADD CONSTRAINT "venta_vista_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venta_vista" ADD CONSTRAINT "venta_vista_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "receipt_email_receipt_idx" ON "receipt_email" USING btree ("receipt_id","created_at");--> statement-breakpoint
CREATE INDEX "cash_movement_created_idx" ON "cash_movement" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "sale_replaced_idx" ON "sale" USING btree ("replaced_by");--> statement-breakpoint
ALTER TABLE "credit_movement" ADD CONSTRAINT "credit_movement_reason_check" CHECK ("credit_movement"."reason" in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste', 'anulacion', 'cambio_paquete'));--> statement-breakpoint
-- S0 · los correos de un recibo: lo que se mandó no cambia; solo se anota cómo salió, una vez.
CREATE FUNCTION receipt_email_inmutable() RETURNS trigger AS $$
DECLARE
  libres CONSTANT text[] := ARRAY['sent_at', 'error'];
BEGIN
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) OR OLD.sent_at IS NOT NULL THEN
    RAISE EXCEPTION 'El correo de un recibo no se edita: solo se anota cómo salió.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER receipt_email_inmutable BEFORE UPDATE ON "receipt_email" FOR EACH ROW EXECUTE FUNCTION receipt_email_inmutable();--> statement-breakpoint
CREATE TRIGGER receipt_email_no_borrar BEFORE DELETE ON "receipt_email" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER receipt_email_no_vaciar BEFORE TRUNCATE ON "receipt_email" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
-- S0 · venta_vista, como cortesia_vista (0028): solo de agregar, y solo una venta de caja con su misma alumna.
CREATE FUNCTION venta_vista_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Las ventas vistas no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER venta_vista_no_change BEFORE UPDATE OR DELETE ON "venta_vista" FOR EACH ROW EXECUTE FUNCTION venta_vista_no_change();--> statement-breakpoint
CREATE FUNCTION venta_vista_de_su_venta() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "sale" s WHERE s."id" = NEW.sale_id AND s."student_id" = NEW.student_id AND s."channel" = 'caja') THEN
    RAISE EXCEPTION 'Solo se marca vista una venta de caja, con su misma alumna';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER venta_vista_de_su_venta BEFORE INSERT ON "venta_vista" FOR EACH ROW EXECUTE FUNCTION venta_vista_de_su_venta();--> statement-breakpoint
-- S0 · las ventas de caja que ya existen cuentan como vistas (D17): a nadie le sale una hoja de una compra vieja. Va después de
-- todo el DDL (I6); solo lee sale, así que no deja revisiones pendientes en las tablas del dinero.
INSERT INTO "venta_vista" ("sale_id", "student_id", "seen_at") SELECT "id", "student_id", now() FROM "sale" WHERE "channel" = 'caja' AND "student_id" IS NOT NULL;--> statement-breakpoint
-- S0 · y las cortesías Ilimitadas de antes, en cortesia_vista (D17): hasta hoy su hoja no salía (cortesiasSinVer pedía clases)
-- y S8 la enciende. Las que ya tienen marca (0028) se quedan con la suya; las de clases sin ver le siguen saliendo.
INSERT INTO "cortesia_vista" ("sale_id", "student_id", "seen_at") SELECT s."id", s."student_id", now() FROM "sale" s JOIN "sale_line" l ON l."sale_id" = s."id" AND l."position" = 1 WHERE s."cortesia" AND l."classes" IS NULL AND s."student_id" IS NOT NULL ON CONFLICT ("sale_id") DO NOTHING;
