-- Pago a coaches · arriba (escrito a mano, como en la 0034). Si alguien tiene ocupada class_session, booking o team_member
-- más de 15 s, la migración falla y se deshace entera y el despliegue se relanza a mano.
-- OJO: esta migración se regenera al unir, porque otra rama usa el mismo número. Lo escrito a mano (esto y el bloque de
-- abajo) no lo escribe drizzle-kit: va otra vez aquí. Las pruebas la buscan por su nombre, «nomina».
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
CREATE TABLE "nomina_bono" (
	"id" uuid PRIMARY KEY NOT NULL,
	"coach_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"cents" integer NOT NULL,
	"motivo" text NOT NULL,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_bono_check" CHECK ("nomina_bono"."cents" between 1 and 9999900 and char_length("nomina_bono"."motivo") between 1 and 140)
);
--> statement-breakpoint
CREATE TABLE "nomina_cierre" (
	"id" uuid PRIMARY KEY NOT NULL,
	"desde" date NOT NULL,
	"hasta" date NOT NULL,
	"cada" text NOT NULL,
	"corto" boolean NOT NULL,
	"total_cents" integer NOT NULL,
	"contar_faltas" boolean NOT NULL,
	"pagar_vacias" boolean NOT NULL,
	"reglas" jsonb NOT NULL,
	"junto_con" uuid,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_cierre_periodo_key" UNIQUE("desde","hasta","cada"),
	CONSTRAINT "nomina_cierre_check" CHECK ("nomina_cierre"."cada" in ('semana', 'quincena') and "nomina_cierre"."hasta" >= "nomina_cierre"."desde" and "nomina_cierre"."total_cents" >= 0 and ("nomina_cierre"."junto_con" is null or "nomina_cierre"."total_cents" = 0))
);
--> statement-breakpoint
CREATE TABLE "nomina_cierre_coach" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cierre_id" uuid NOT NULL,
	"coach_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"sueldo_cents" integer NOT NULL,
	"clases_cents" integer NOT NULL,
	"reglas_cents" integer NOT NULL,
	"bonos_cents" integer NOT NULL,
	"ajustes_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"clases" integer NOT NULL,
	"suplencias" integer NOT NULL,
	CONSTRAINT "nomina_cierre_coach_key" UNIQUE("cierre_id","coach_id"),
	CONSTRAINT "nomina_cierre_coach_total_key" UNIQUE("id","total_cents"),
	CONSTRAINT "nomina_cierre_coach_total_check" CHECK ("nomina_cierre_coach"."total_cents" >= 0 and "nomina_cierre_coach"."total_cents" = "nomina_cierre_coach"."sueldo_cents" + "nomina_cierre_coach"."clases_cents" + "nomina_cierre_coach"."reglas_cents" + "nomina_cierre_coach"."bonos_cents" + "nomina_cierre_coach"."ajustes_cents")
);
--> statement-breakpoint
CREATE TABLE "nomina_cierre_renglon" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cierre_coach_id" uuid NOT NULL,
	"lugar" integer NOT NULL,
	"clave" text NOT NULL,
	"clase_id" uuid,
	"cents" integer NOT NULL,
	"datos" jsonb NOT NULL,
	CONSTRAINT "nomina_cierre_renglon_clave_key" UNIQUE("cierre_coach_id","clave"),
	CONSTRAINT "nomina_cierre_renglon_datos_check" CHECK ((("nomina_cierre_renglon"."datos" ->> 'cents')::integer = "nomina_cierre_renglon"."cents" and "nomina_cierre_renglon"."datos" ->> 'clave' = "nomina_cierre_renglon"."clave") is true)
);
--> statement-breakpoint
CREATE TABLE "nomina_clase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clase_id" uuid NOT NULL,
	"coach_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"estado" text,
	"pagar" boolean,
	"motivo" text,
	"anulada_at" timestamp with time zone,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_clase_check" CHECK ((case "nomina_clase"."tipo"
    when 'pago' then "nomina_clase"."estado" in ('vacia', 'cancelada') and "nomina_clase"."pagar" is not null and char_length("nomina_clase"."motivo") between 1 and 140
    when 'suplencia' then "nomina_clase"."estado" is null and "nomina_clase"."pagar" is null and "nomina_clase"."motivo" is null
    else false end) is true)
);
--> statement-breakpoint
CREATE TABLE "nomina_correccion" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cierre_id" uuid NOT NULL,
	"coach_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"cents" integer NOT NULL,
	"motivo" text NOT NULL,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_correccion_check" CHECK ("nomina_correccion"."cents" <> 0 and abs("nomina_correccion"."cents") <= 9999900 and char_length("nomina_correccion"."motivo") between 1 and 140)
);
--> statement-breakpoint
CREATE TABLE "nomina_diferencia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lote" uuid NOT NULL,
	"cierre_id" uuid NOT NULL,
	"coach_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"que" text NOT NULL,
	"cents" integer NOT NULL,
	"dia" date,
	"sin_tarifa" boolean DEFAULT false NOT NULL,
	"detalle" jsonb NOT NULL,
	"decision_id" uuid,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_diferencia_lote_key" UNIQUE("lote","clave"),
	CONSTRAINT "nomina_diferencia_check" CHECK ((case "nomina_diferencia"."que"
    when 'paso' then "nomina_diferencia"."cents" <> 0 and "nomina_diferencia"."dia" is not null and not "nomina_diferencia"."sin_tarifa" and "nomina_diferencia"."decision_id" is null
    when 'asi' then "nomina_diferencia"."dia" is null and ("nomina_diferencia"."cents" <> 0 or "nomina_diferencia"."sin_tarifa") and "nomina_diferencia"."decision_id" is null
    when 'no_pagada' then "nomina_diferencia"."cents" = 0 and "nomina_diferencia"."dia" is not null and "nomina_diferencia"."decision_id" is not null
    else false end) is true)
);
--> statement-breakpoint
CREATE TABLE "nomina_frecuencia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orden" bigint GENERATED ALWAYS AS IDENTITY (sequence name "nomina_frecuencia_orden_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"coach_id" uuid,
	"cada" text NOT NULL,
	"desde" date,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_frecuencia_desde_key" UNIQUE NULLS NOT DISTINCT("coach_id","desde"),
	CONSTRAINT "nomina_frecuencia_cada_check" CHECK ("nomina_frecuencia"."cada" in ('semana', 'quincena', 'la_de_todas') and ("nomina_frecuencia"."cada" <> 'la_de_todas' or ("nomina_frecuencia"."coach_id" is not null and "nomina_frecuencia"."desde" is not null)))
);
--> statement-breakpoint
CREATE TABLE "nomina_pago" (
	"cierre_coach_id" uuid PRIMARY KEY NOT NULL,
	"total_cents" integer NOT NULL,
	"fecha" date NOT NULL,
	"transferencia_cents" integer,
	"efectivo_cents" integer,
	"otro_cents" integer,
	"nota" text,
	"envio" uuid NOT NULL,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"corregida_por" text,
	"corregida_por_id" text,
	"corregida_at" timestamp with time zone,
	CONSTRAINT "nomina_pago_total_check" CHECK ("nomina_pago"."total_cents" > 0),
	CONSTRAINT "nomina_pago_formas_check" CHECK (("nomina_pago"."transferencia_cents" is null or "nomina_pago"."transferencia_cents" > 0) and ("nomina_pago"."efectivo_cents" is null or "nomina_pago"."efectivo_cents" > 0) and ("nomina_pago"."otro_cents" is null or "nomina_pago"."otro_cents" > 0) and num_nonnulls("nomina_pago"."transferencia_cents", "nomina_pago"."efectivo_cents", "nomina_pago"."otro_cents") <= 2),
	CONSTRAINT "nomina_pago_suma_check" CHECK (num_nonnulls("nomina_pago"."transferencia_cents", "nomina_pago"."efectivo_cents", "nomina_pago"."otro_cents") = 0 or coalesce("nomina_pago"."transferencia_cents", 0) + coalesce("nomina_pago"."efectivo_cents", 0) + coalesce("nomina_pago"."otro_cents", 0) = "nomina_pago"."total_cents"),
	CONSTRAINT "nomina_pago_nota_check" CHECK ("nomina_pago"."nota" is null or char_length("nomina_pago"."nota") between 1 and 140)
);
--> statement-breakpoint
CREATE TABLE "nomina_regla" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orden" bigint GENERATED ALWAYS AS IDENTITY (sequence name "nomina_regla_orden_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"condicion" text NOT NULL,
	"n" integer,
	"por_periodo" text,
	"dias" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"horas" text[] DEFAULT '{}'::text[] NOT NULL,
	"cents" integer NOT NULL,
	"coach_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"desde" date,
	"hasta" date,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_regla_datos_check" CHECK ((case "nomina_regla"."condicion"
    when 'vinieron' then "nomina_regla"."n" >= 1 and "nomina_regla"."por_periodo" is null and cardinality("nomina_regla"."dias") = 0 and cardinality("nomina_regla"."horas") = 0
    when 'por_alumna' then "nomina_regla"."n" >= 1 and "nomina_regla"."por_periodo" is null and cardinality("nomina_regla"."dias") = 0 and cardinality("nomina_regla"."horas") = 0
    when 'se_lleno' then "nomina_regla"."n" is null and "nomina_regla"."por_periodo" is null and cardinality("nomina_regla"."dias") = 0 and cardinality("nomina_regla"."horas") = 0
    when 'cubrio' then "nomina_regla"."n" is null and "nomina_regla"."por_periodo" is null and cardinality("nomina_regla"."dias") = 0 and cardinality("nomina_regla"."horas") = 0
    when 'dia_hora' then "nomina_regla"."n" is null and "nomina_regla"."por_periodo" is null and cardinality("nomina_regla"."dias") + cardinality("nomina_regla"."horas") > 0
    when 'n_clases' then "nomina_regla"."n" >= 1 and "nomina_regla"."por_periodo" in ('semana', 'quincena') and cardinality("nomina_regla"."dias") = 0 and cardinality("nomina_regla"."horas") = 0
    else false end) is true),
	CONSTRAINT "nomina_regla_dias_check" CHECK ("nomina_regla"."dias" <@ array[0, 1, 2, 3, 4, 5, 6]),
	CONSTRAINT "nomina_regla_horas_check" CHECK (cardinality("nomina_regla"."horas") = 0 or (array_to_string("nomina_regla"."horas", ',', '?') ~ '^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9])*$' and char_length(array_to_string("nomina_regla"."horas", ',', '?')) = cardinality("nomina_regla"."horas") * 6 - 1)),
	CONSTRAINT "nomina_regla_coach_ids_check" CHECK (array_position("nomina_regla"."coach_ids", null) is null),
	CONSTRAINT "nomina_regla_cents_check" CHECK ("nomina_regla"."cents" between 1 and 9999900),
	CONSTRAINT "nomina_regla_hasta_check" CHECK (("nomina_regla"."desde" is not null or "nomina_regla"."condicion" = 'n_clases') and ("nomina_regla"."hasta" is null or "nomina_regla"."desde" is null or "nomina_regla"."hasta" >= "nomina_regla"."desde"))
);
--> statement-breakpoint
CREATE TABLE "nomina_salida" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coach_id" uuid NOT NULL,
	"salio_at" timestamp with time zone NOT NULL,
	"volvio_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "nomina_sueldo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orden" bigint GENERATED ALWAYS AS IDENTITY (sequence name "nomina_sueldo_orden_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"coach_id" uuid NOT NULL,
	"cada" text,
	"cents" integer,
	"desde" date,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_sueldo_cada_check" CHECK (("nomina_sueldo"."cada" is null) = ("nomina_sueldo"."cents" is null) and ("nomina_sueldo"."cada" is null or "nomina_sueldo"."cada" in ('semana', 'quincena'))),
	CONSTRAINT "nomina_sueldo_cents_check" CHECK ("nomina_sueldo"."cents" between 1 and 9999900)
);
--> statement-breakpoint
CREATE TABLE "nomina_sueldo_periodo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coach_id" uuid NOT NULL,
	"desde" date NOT NULL,
	"hasta" date NOT NULL,
	"cada" text NOT NULL,
	"cents" integer NOT NULL,
	"motivo" text,
	"de_cents" integer NOT NULL,
	"fuera" text NOT NULL,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_sueldo_periodo_key" UNIQUE("coach_id","desde","hasta","cada"),
	CONSTRAINT "nomina_sueldo_periodo_check" CHECK ("nomina_sueldo_periodo"."cada" in ('semana', 'quincena') and "nomina_sueldo_periodo"."hasta" >= "nomina_sueldo_periodo"."desde" and "nomina_sueldo_periodo"."cents" between 0 and 9999900 and ("nomina_sueldo_periodo"."motivo" is null or char_length("nomina_sueldo_periodo"."motivo") between 1 and 140)),
	CONSTRAINT "nomina_sueldo_periodo_base_check" CHECK ("nomina_sueldo_periodo"."de_cents" between 1 and 9999900 and "nomina_sueldo_periodo"."fuera" ~ '^(([0-9]{4}-[0-9]{2}-[0-9]{2}[.]{2}[0-9]{4}-[0-9]{2}-[0-9]{2})(,[0-9]{4}-[0-9]{2}-[0-9]{2}[.]{2}[0-9]{4}-[0-9]{2}-[0-9]{2})*)?$')
);
--> statement-breakpoint
CREATE TABLE "nomina_tarifa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orden" bigint GENERATED ALWAYS AS IDENTITY (sequence name "nomina_tarifa_orden_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"coach_id" uuid NOT NULL,
	"cents" integer,
	"desde" date NOT NULL,
	"hasta" date,
	"por" text NOT NULL,
	"por_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nomina_tarifa_cents_check" CHECK ("nomina_tarifa"."cents" between 0 and 9999900),
	CONSTRAINT "nomina_tarifa_hasta_check" CHECK ("nomina_tarifa"."hasta" is null or ("nomina_tarifa"."hasta" >= "nomina_tarifa"."desde" and "nomina_tarifa"."cents" is not null))
);
--> statement-breakpoint
ALTER TABLE "nomina_bono" ADD CONSTRAINT "nomina_bono_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_cierre" ADD CONSTRAINT "nomina_cierre_junto_con_nomina_cierre_id_fk" FOREIGN KEY ("junto_con") REFERENCES "public"."nomina_cierre"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_cierre_coach" ADD CONSTRAINT "nomina_cierre_coach_cierre_id_nomina_cierre_id_fk" FOREIGN KEY ("cierre_id") REFERENCES "public"."nomina_cierre"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_cierre_coach" ADD CONSTRAINT "nomina_cierre_coach_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_cierre_renglon" ADD CONSTRAINT "nomina_cierre_renglon_cierre_coach_id_nomina_cierre_coach_id_fk" FOREIGN KEY ("cierre_coach_id") REFERENCES "public"."nomina_cierre_coach"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_cierre_renglon" ADD CONSTRAINT "nomina_cierre_renglon_clase_id_class_session_id_fk" FOREIGN KEY ("clase_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_clase" ADD CONSTRAINT "nomina_clase_clase_id_class_session_id_fk" FOREIGN KEY ("clase_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_clase" ADD CONSTRAINT "nomina_clase_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_correccion" ADD CONSTRAINT "nomina_correccion_cierre_id_nomina_cierre_id_fk" FOREIGN KEY ("cierre_id") REFERENCES "public"."nomina_cierre"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_correccion" ADD CONSTRAINT "nomina_correccion_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_diferencia" ADD CONSTRAINT "nomina_diferencia_cierre_id_nomina_cierre_id_fk" FOREIGN KEY ("cierre_id") REFERENCES "public"."nomina_cierre"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_diferencia" ADD CONSTRAINT "nomina_diferencia_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_diferencia" ADD CONSTRAINT "nomina_diferencia_decision_id_nomina_clase_id_fk" FOREIGN KEY ("decision_id") REFERENCES "public"."nomina_clase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_frecuencia" ADD CONSTRAINT "nomina_frecuencia_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_pago" ADD CONSTRAINT "nomina_pago_total_fk" FOREIGN KEY ("cierre_coach_id","total_cents") REFERENCES "public"."nomina_cierre_coach"("id","total_cents") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_salida" ADD CONSTRAINT "nomina_salida_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_sueldo" ADD CONSTRAINT "nomina_sueldo_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_sueldo_periodo" ADD CONSTRAINT "nomina_sueldo_periodo_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nomina_tarifa" ADD CONSTRAINT "nomina_tarifa_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nomina_bono_dia_idx" ON "nomina_bono" USING btree ("dia");--> statement-breakpoint
CREATE INDEX "nomina_cierre_coach_coach_idx" ON "nomina_cierre_coach" USING btree ("coach_id");--> statement-breakpoint
CREATE INDEX "nomina_cierre_renglon_clase_idx" ON "nomina_cierre_renglon" USING btree ("clase_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nomina_clase_viva_idx" ON "nomina_clase" USING btree ("clase_id","tipo") WHERE "nomina_clase"."anulada_at" is null;--> statement-breakpoint
CREATE INDEX "nomina_diferencia_cierre_idx" ON "nomina_diferencia" USING btree ("cierre_id","coach_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nomina_salida_abierta_idx" ON "nomina_salida" USING btree ("coach_id") WHERE "nomina_salida"."volvio_at" is null;--> statement-breakpoint
CREATE INDEX "nomina_sueldo_coach_idx" ON "nomina_sueldo" USING btree ("coach_id");--> statement-breakpoint
CREATE INDEX "nomina_tarifa_coach_idx" ON "nomina_tarifa" USING btree ("coach_id","desde");--> statement-breakpoint
-- Pago a coaches · abajo (escrito a mano; si se regenera la migración, va otra vez aquí).
-- La foto de un periodo cerrado no se edita, no se borra y no se vacía.
CREATE FUNCTION nomina_foto_fija() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Un periodo cerrado no cambia (%).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_cierre_fijo BEFORE UPDATE OR DELETE ON "nomina_cierre" FOR EACH ROW EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_coach_fijo BEFORE UPDATE OR DELETE ON "nomina_cierre_coach" FOR EACH ROW EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_renglon_fijo BEFORE UPDATE OR DELETE ON "nomina_cierre_renglon" FOR EACH ROW EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_no_vaciar BEFORE TRUNCATE ON "nomina_cierre" FOR EACH STATEMENT EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_coach_no_vaciar BEFORE TRUNCATE ON "nomina_cierre_coach" FOR EACH STATEMENT EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_renglon_no_vaciar BEFORE TRUNCATE ON "nomina_cierre_renglon" FOR EACH STATEMENT EXECUTE FUNCTION nomina_foto_fija();--> statement-breakpoint
-- La foto nace completa: después de su transacción no se le agrega nada, ni en $0. Cerrar no usa puntos de guardado (otro `xmin`).
CREATE FUNCTION nomina_foto_completa() RETURNS trigger AS $$
DECLARE
  v_nacio xid;
BEGIN
  IF TG_TABLE_NAME = 'nomina_cierre_coach' THEN SELECT xmin INTO v_nacio FROM nomina_cierre WHERE id = NEW.cierre_id;
  ELSE SELECT xmin INTO v_nacio FROM nomina_cierre_coach WHERE id = NEW.cierre_coach_id;
  END IF;
  IF v_nacio IS NOT NULL AND v_nacio <> pg_current_xact_id()::xid THEN
    RAISE EXCEPTION 'A un periodo cerrado no se le agrega nada (%).', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_cierre_coach_completa BEFORE INSERT ON "nomina_cierre_coach" FOR EACH ROW EXECUTE FUNCTION nomina_foto_completa();--> statement-breakpoint
CREATE TRIGGER nomina_cierre_renglon_completa BEFORE INSERT ON "nomina_cierre_renglon" FOR EACH ROW EXECUTE FUNCTION nomina_foto_completa();--> statement-breakpoint
-- Una coach no tiene dos cierres del mismo día. Sin carrera: quien cierra ya tiene el candado de `nomina_cierre`.
CREATE FUNCTION nomina_un_cierre_por_dia() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM nomina_cierre_coach cc JOIN nomina_cierre c ON c.id = cc.cierre_id JOIN nomina_cierre n ON n.id = NEW.cierre_id
             WHERE cc.coach_id = NEW.coach_id AND c.id <> n.id AND c.desde <= n.hasta AND c.hasta >= n.desde) THEN
    RAISE EXCEPTION 'Esa coach ya tiene cerrado alguno de esos días.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_un_cierre_por_dia BEFORE INSERT ON "nomina_cierre_coach" FOR EACH ROW EXECUTE FUNCTION nomina_un_cierre_por_dia();--> statement-breakpoint
-- Al terminar la transacción: los renglones suman el total de la coach, y las coaches, el del periodo.
CREATE FUNCTION nomina_cuadra() RETURNS trigger AS $$
DECLARE
  v_cierre uuid;
BEGIN
  IF TG_TABLE_NAME = 'nomina_cierre' THEN v_cierre := NEW.id;
  ELSIF TG_TABLE_NAME = 'nomina_cierre_coach' THEN v_cierre := NEW.cierre_id;
  ELSE SELECT cierre_id INTO v_cierre FROM nomina_cierre_coach WHERE id = NEW.cierre_coach_id;
  END IF;
  IF EXISTS (SELECT 1 FROM nomina_cierre_coach cc WHERE cc.cierre_id = v_cierre
             AND cc.total_cents <> (SELECT coalesce(sum(r.cents), 0) FROM nomina_cierre_renglon r WHERE r.cierre_coach_id = cc.id))
     OR (SELECT c.total_cents FROM nomina_cierre c WHERE c.id = v_cierre) <> (SELECT coalesce(sum(cc.total_cents), 0) FROM nomina_cierre_coach cc WHERE cc.cierre_id = v_cierre) THEN
    RAISE EXCEPTION 'El periodo cerrado no cuadra con sus renglones.';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER nomina_cierre_cuadra AFTER INSERT ON "nomina_cierre" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nomina_cuadra();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER nomina_cierre_coach_cuadra AFTER INSERT ON "nomina_cierre_coach" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nomina_cuadra();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER nomina_cierre_renglon_cuadra AFTER INSERT ON "nomina_cierre_renglon" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nomina_cuadra();--> statement-breakpoint
-- Una decisión vale para la clase como estaba (spec §4.4). No toma el candado del pago: pasar lista no espera.
CREATE FUNCTION nomina_anular_por_clase() RETURNS trigger AS $$
BEGIN
  UPDATE nomina_clase SET anulada_at = now()
   WHERE clase_id = NEW.id AND anulada_at IS NULL AND (tipo = 'pago' OR NEW.coach_id IS DISTINCT FROM OLD.coach_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_anular_por_clase AFTER UPDATE OF coach_id, status ON "class_session" FOR EACH ROW
  WHEN (NEW.coach_id IS DISTINCT FROM OLD.coach_id OR NEW.status IS DISTINCT FROM OLD.status) EXECUTE FUNCTION nomina_anular_por_clase();--> statement-breakpoint
CREATE FUNCTION nomina_anular_por_lista() RETURNS trigger AS $$
BEGIN
  UPDATE nomina_clase SET anulada_at = now() WHERE clase_id = NEW.class_id AND anulada_at IS NULL AND tipo = 'pago' AND estado = 'vacia';
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_anular_por_lista AFTER INSERT OR UPDATE OF status ON "booking" FOR EACH ROW WHEN (NEW.status = 'tomada') EXECUTE FUNCTION nomina_anular_por_lista();--> statement-breakpoint
-- La salida y el regreso. La hora del regreso es la que escribe quien la devuelve (`updated_at`).
CREATE FUNCTION nomina_anotar_salida() RETURNS trigger AS $$
BEGIN
  IF NEW.removed_at IS NOT NULL THEN
    INSERT INTO nomina_salida (coach_id, salio_at) VALUES (NEW.id, NEW.removed_at);
  ELSE
    UPDATE nomina_salida SET volvio_at = greatest(salio_at, CASE WHEN NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN NEW.updated_at ELSE now() END)
     WHERE coach_id = NEW.id AND volvio_at IS NULL;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER nomina_anotar_salida AFTER UPDATE OF removed_at ON "team_member" FOR EACH ROW
  WHEN ((OLD.removed_at IS NULL) <> (NEW.removed_at IS NULL)) EXECUTE FUNCTION nomina_anotar_salida();--> statement-breakpoint
INSERT INTO "nomina_salida" ("coach_id", "salio_at") SELECT "id", "removed_at" FROM "team_member" WHERE "removed_at" IS NOT NULL;
