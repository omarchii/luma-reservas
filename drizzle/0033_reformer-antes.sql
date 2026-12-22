-- T13 · arriba (escrito a mano, como en la 0031). Si alguien tiene ocupada payment_hold o reformer más de 15 s, la
-- migración falla y se deshace entera y el despliegue se relanza a mano. Si se regenera la migración, va otra vez aquí.
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
ALTER TABLE "payment_hold" ADD COLUMN "reformer_antes_id" uuid;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD COLUMN "reformer_cambio" text;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_reformer_antes_id_reformer_id_fk" FOREIGN KEY ("reformer_antes_id") REFERENCES "public"."reformer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_reformer_cambio_check" CHECK ("payment_hold"."reformer_cambio" in ('fuera', 'cedido'));--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_reformer_antes_check" CHECK (("payment_hold"."reformer_antes_id" is null) = ("payment_hold"."reformer_cambio" is null));--> statement-breakpoint
ALTER TABLE "payment_hold" ADD CONSTRAINT "payment_hold_reformer_distinto_check" CHECK ("payment_hold"."reformer_antes_id" <> "payment_hold"."reformer_id");--> statement-breakpoint
-- T13 · abajo (escrito a mano; si se regenera la migración, va otra vez aquí). El lugar apartado: la función entera de la
-- 0031, con el reformer de antes y por qué cambió. Cambian solo mientras sigue apartado, como el reformer, y solo en el
-- UPDATE que le cambia el reformer; el de antes es el que tenía (`sacarReformerEnTx`). Al cerrarlo se quedan como estaban.
-- Y al revés: ningún UPDATE le cambia el reformer sin anotar el que tenía, para que un código que no lo sepa truene aquí en
-- vez de dejarla sin aviso o con uno viejo.
CREATE OR REPLACE FUNCTION payment_hold_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un lugar apartado.
  libres CONSTANT text[] := ARRAY['status', 'close_reason', 'booking_id', 'closed_at', 'reformer_id', 'reformer_antes_id', 'reformer_cambio'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'apartado' AND NEW.status IN ('usado', 'vencido', 'soltado')) THEN
    RAISE EXCEPTION 'El lugar apartado no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres)
     OR ((NEW.reformer_id IS DISTINCT FROM OLD.reformer_id
          OR NEW.reformer_antes_id IS DISTINCT FROM OLD.reformer_antes_id
          OR NEW.reformer_cambio IS DISTINCT FROM OLD.reformer_cambio)
         AND NOT (OLD.status = 'apartado' AND NEW.status = 'apartado')) THEN
    RAISE EXCEPTION 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.';
  END IF;
  IF (NEW.reformer_antes_id IS DISTINCT FROM OLD.reformer_antes_id OR NEW.reformer_cambio IS DISTINCT FROM OLD.reformer_cambio)
     AND NOT (NEW.reformer_id IS DISTINCT FROM OLD.reformer_id AND NEW.reformer_antes_id IS NOT DISTINCT FROM OLD.reformer_id) THEN
    RAISE EXCEPTION 'El reformer de antes es el que tenía el lugar, y se anota solo al cambiarle el reformer.';
  END IF;
  IF NEW.reformer_id IS DISTINCT FROM OLD.reformer_id AND NEW.reformer_antes_id IS DISTINCT FROM OLD.reformer_id THEN
    RAISE EXCEPTION 'Al cambiarle el reformer a un lugar apartado se anota el que tenía (reformer_antes_id) y por qué cambió.';
  END IF;
  IF (NEW.closed_at IS DISTINCT FROM OLD.closed_at OR NEW.close_reason IS DISTINCT FROM OLD.close_reason OR NEW.booking_id IS DISTINCT FROM OLD.booking_id)
     AND NOT (OLD.status = 'apartado' AND NEW.status <> 'apartado') THEN
    RAISE EXCEPTION 'El cierre del lugar apartado se anota una vez, al cerrarlo.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
