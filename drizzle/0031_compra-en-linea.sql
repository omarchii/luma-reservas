-- G1 · arriba (3b-1). Si alguien tiene ocupada sale, payment o receipt más de 15 s, la migración falla y se deshace entera
-- y el despliegue se relanza a mano, como la del 3a: así el servidor viejo nunca se queda esperando detrás de un ALTER. Si
-- se regenera la migración, va otra vez aquí.
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
CREATE TABLE "payment_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"failure_code" text NOT NULL,
	"gateway_event_id" uuid,
	"attempt_ref" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "payment_attempt_failure_code_check" CHECK ("payment_attempt"."failure_code" in ('fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'))
);
--> statement-breakpoint
CREATE TABLE "payment_hold" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"reformer_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"sale_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"class_starts_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"close_reason" text,
	"booking_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "payment_hold_status_check" CHECK ("payment_hold"."status" in ('apartado', 'usado', 'vencido', 'soltado')),
	CONSTRAINT "payment_hold_close_reason_check" CHECK ("payment_hold"."close_reason" in ('tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera', 'reservo_aparte', 'otra_compra', 'venta_en_caja')),
	CONSTRAINT "payment_hold_estado_check" CHECK (case "payment_hold"."status" when 'apartado' then "payment_hold"."closed_at" is null and "payment_hold"."close_reason" is null and "payment_hold"."booking_id" is null when 'usado' then "payment_hold"."closed_at" is not null and "payment_hold"."booking_id" is not null and "payment_hold"."close_reason" is null when 'vencido' then "payment_hold"."closed_at" is not null and "payment_hold"."close_reason" = 'tiempo' and "payment_hold"."booking_id" is null else "payment_hold"."closed_at" is not null and "payment_hold"."close_reason" is not null and "payment_hold"."close_reason" <> 'tiempo' and "payment_hold"."booking_id" is null end)
);
--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "gateway_state" text;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "receipt" ADD COLUMN "emailed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "receipt" ADD COLUMN "email_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "receipt" ADD COLUMN "email_next_try_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "class_id" uuid;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "reformer_id" uuid;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_gateway_event_id_gateway_event_id_fk" FOREIGN KEY ("gateway_event_id") REFERENCES "public"."gateway_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_class_id_class_session_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_reformer_id_reformer_id_fk" FOREIGN KEY ("reformer_id") REFERENCES "public"."reformer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_gateway_event_idx" ON "payment_attempt" USING btree ("gateway_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_ref_idx" ON "payment_attempt" USING btree ("payment_id","attempt_ref");--> statement-breakpoint
CREATE INDEX "payment_attempt_student_created_idx" ON "payment_attempt" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_hold_lugar_idx" ON "payment_hold" USING btree ("class_id","reformer_id") WHERE "payment_hold"."status" = 'apartado';--> statement-breakpoint
CREATE UNIQUE INDEX "payment_hold_alumna_idx" ON "payment_hold" USING btree ("student_id") WHERE "payment_hold"."status" = 'apartado';--> statement-breakpoint
CREATE INDEX "payment_hold_sale_idx" ON "payment_hold" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "payment_hold_class_idx" ON "payment_hold" USING btree ("class_id","status");--> statement-breakpoint
CREATE INDEX "payment_hold_vence_idx" ON "payment_hold" USING btree ("expires_at") WHERE "payment_hold"."status" = 'apartado';--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_class_id_class_session_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_reformer_id_reformer_id_fk" FOREIGN KEY ("reformer_id") REFERENCES "public"."reformer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_gateway_state_check" CHECK ("payment"."gateway_state" in ('en_proceso', 'rechazado', 'no_pagado', 'sin_respuesta'));--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_email_attempts_check" CHECK ("receipt"."email_attempts" between 0 and 4);--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_pedido_check" CHECK ("sale"."reformer_id" is null or "sale"."class_id" is not null);--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_terms_check" CHECK ("sale"."channel" <> 'en_linea' or "sale"."terms_version" is not null);--> statement-breakpoint
-- G1 · a mano (spec 3b §13). Escrito a mano: si se vuelve a generar la migración, se pega de nuevo aquí, al final. Mismas
-- reglas que el 3a: un comando por trozo, cada uno termina en el separador salvo el último, y los comentarios pegados
-- encima de su sentencia. El pago: la función entera del 3a, con gateway_state y checked_at en `libres` y un IF propio.
CREATE OR REPLACE FUNCTION payment_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un pago. `gateway_state` y `checked_at` (3b-1) además llevan su IF: solo mientras no esté
  -- pagado (spec 3b §13); solo en `libres` cambiarían siempre.
  libres CONSTANT text[] := ARRAY['status', 'provider_ref', 'detail', 'failure_code', 'excess', 'correction_id', 'paid_at', 'closed_at', 'gateway_state', 'checked_at'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pendiente' AND NEW.status IN ('pagado', 'fallido', 'vencido'))
    OR (OLD.status IN ('fallido', 'vencido') AND NEW.status = 'pagado')
    OR (OLD.status = 'pagado' AND NEW.status = 'anulado')) THEN
    RAISE EXCEPTION 'El pago no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El pago no se edita: solo cambian su estado y sus columnas de cierre.';
  END IF;
  IF (OLD.provider_ref IS NOT NULL AND NEW.provider_ref IS DISTINCT FROM OLD.provider_ref)
     OR (OLD.detail IS NOT NULL AND NEW.detail IS DISTINCT FROM OLD.detail)
     OR (OLD.correction_id IS NOT NULL AND NEW.correction_id IS DISTINCT FROM OLD.correction_id) THEN
    RAISE EXCEPTION 'La referencia, el detalle y la corrección de un pago se anotan una vez.';
  END IF;
  IF NEW.failure_code IS DISTINCT FROM OLD.failure_code AND OLD.status IN ('pagado', 'anulado') THEN
    RAISE EXCEPTION 'El motivo del rechazo solo cambia mientras el pago no está pagado.';
  END IF;
  IF (NEW.gateway_state IS DISTINCT FROM OLD.gateway_state OR NEW.checked_at IS DISTINCT FROM OLD.checked_at) AND OLD.status IN ('pagado', 'anulado') THEN
    RAISE EXCEPTION 'El estado en la pasarela y la hora de la consulta solo cambian mientras el pago no está pagado.';
  END IF;
  IF NEW.excess IS DISTINCT FROM OLD.excess AND NOT (OLD.status <> 'pagado' AND NEW.status = 'pagado') THEN
    RAISE EXCEPTION 'El pago de más se anota al pasar el pago a pagado, no después.';
  END IF;
  IF NEW.paid_at IS DISTINCT FROM OLD.paid_at AND NOT (OLD.paid_at IS NULL AND OLD.status <> 'pagado' AND NEW.status = 'pagado') THEN
    RAISE EXCEPTION 'La hora del pago se anota una vez, al pagarse.';
  END IF;
  IF NEW.closed_at IS DISTINCT FROM OLD.closed_at
     AND NOT (OLD.closed_at IS NULL AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('fallido', 'vencido', 'anulado')) THEN
    RAISE EXCEPTION 'La hora del cierre de un pago se anota una vez, al fallar, vencer o anularse.';
  END IF;
  IF NEW.correction_id IS DISTINCT FROM OLD.correction_id AND NOT (OLD.status = 'pagado' AND NEW.status = 'anulado') THEN
    RAISE EXCEPTION 'La corrección se anota al anular el pago.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
-- El recibo: la función entera del 3a, con el correo (3b-1): intentos y siguiente hora en `libres`; la hora del correo,
-- además, solo de vacío a lleno.
CREATE OR REPLACE FUNCTION receipt_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un recibo.
  libres CONSTANT text[] := ARRAY['status', 'replaced_by', 'emailed_at', 'email_attempts', 'email_next_try_at'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'vigente' AND NEW.status IN ('sustituido', 'cancelado')) THEN
    RAISE EXCEPTION 'El recibo no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El recibo no se edita: lo que dijo se queda.';
  END IF;
  IF NEW.replaced_by IS DISTINCT FROM OLD.replaced_by AND NOT (OLD.replaced_by IS NULL AND OLD.status = 'vigente' AND NEW.status = 'sustituido') THEN
    RAISE EXCEPTION 'El recibo que lo sustituye se anota una vez, al sustituirlo.';
  END IF;
  IF NEW.emailed_at IS DISTINCT FROM OLD.emailed_at AND NOT (OLD.emailed_at IS NULL AND NEW.emailed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'El correo del recibo se anota una vez, al mandarse.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
-- El lugar apartado (spec 3b §5): su estado solo sale de apartado; su cierre (hora, razón y reserva) se anota una vez, en el
-- UPDATE que lo cierra; su reformer cambia solo mientras sigue apartado (un reformer que sale de uso, §5.7).
CREATE FUNCTION payment_hold_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un lugar apartado.
  libres CONSTANT text[] := ARRAY['status', 'close_reason', 'booking_id', 'closed_at', 'reformer_id'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'apartado' AND NEW.status IN ('usado', 'vencido', 'soltado')) THEN
    RAISE EXCEPTION 'El lugar apartado no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres)
     OR (NEW.reformer_id IS DISTINCT FROM OLD.reformer_id AND NOT (OLD.status = 'apartado' AND NEW.status = 'apartado')) THEN
    RAISE EXCEPTION 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.';
  END IF;
  IF (NEW.closed_at IS DISTINCT FROM OLD.closed_at OR NEW.close_reason IS DISTINCT FROM OLD.close_reason OR NEW.booking_id IS DISTINCT FROM OLD.booking_id)
     AND NOT (OLD.status = 'apartado' AND NEW.status <> 'apartado') THEN
    RAISE EXCEPTION 'El cierre del lugar apartado se anota una vez, al cerrarlo.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER payment_hold_inmutable BEFORE UPDATE ON "payment_hold" FOR EACH ROW EXECUTE FUNCTION payment_hold_inmutable();--> statement-breakpoint
CREATE TRIGGER payment_hold_no_borrar BEFORE DELETE ON "payment_hold" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
-- TRUNCATE no pasa por los disparadores de cada fila: cada tabla lleva también el suyo, por sentencia (como las del 3a).
CREATE TRIGGER payment_hold_no_vaciar BEFORE TRUNCATE ON "payment_hold" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
-- Los intentos: solo de agregar. Función propia: la de los cortes (dinero_solo_agregar) diría «Los cortes de caja...».
CREATE FUNCTION payment_attempt_no_editar() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Los intentos de pago no se editan.';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER payment_attempt_no_editar BEFORE UPDATE ON "payment_attempt" FOR EACH ROW EXECUTE FUNCTION payment_attempt_no_editar();--> statement-breakpoint
CREATE TRIGGER payment_attempt_no_borrar BEFORE DELETE ON "payment_attempt" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER payment_attempt_no_vaciar BEFORE TRUNCATE ON "payment_attempt" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();
