CREATE TABLE "acuity_import_booking" (
	"run_id" uuid NOT NULL,
	"acuity_id" text NOT NULL,
	"student_id" text,
	"package_id" uuid,
	"booking_id" uuid,
	"outcome" text NOT NULL,
	"reason" text,
	CONSTRAINT "acuity_import_booking_acuity_id_unique" UNIQUE("acuity_id"),
	CONSTRAINT "acuity_import_booking_outcome_check" CHECK (("acuity_import_booking"."outcome" = 'entro' and "acuity_import_booking"."booking_id" is not null and "acuity_import_booking"."reason" is null) or ("acuity_import_booking"."outcome" = 'no_entro' and "acuity_import_booking"."booking_id" is null and "acuity_import_booking"."reason" is not null and "acuity_import_booking"."reason" in ('sin_clase', 'llena', 'regla_del_paquete', 'ya_tiene_lugar', 'ya_paso', 'sin_pago', 'codigo_ajeno', 'codigo_no_traido', 'cuenta_no_traida'))),
	CONSTRAINT "acuity_import_booking_student_check" CHECK ("acuity_import_booking"."student_id" is not null or ("acuity_import_booking"."reason" is not null and "acuity_import_booking"."reason" in ('sin_pago', 'cuenta_no_traida')))
);
--> statement-breakpoint
CREATE TABLE "acuity_import_package" (
	"run_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"code" text NOT NULL,
	"product" text NOT NULL,
	"remaining" integer,
	"bookings_from_cut" integer NOT NULL,
	"expected_balance" integer NOT NULL,
	"acuity_expires_on" date,
	CONSTRAINT "acuity_import_package_package_id_unique" UNIQUE("package_id"),
	CONSTRAINT "acuity_import_package_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "acuity_import_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_hash" text NOT NULL,
	"corte" date NOT NULL,
	"export_at" timestamp with time zone,
	"applied_at" timestamp with time zone NOT NULL,
	"conteos" jsonb NOT NULL,
	CONSTRAINT "acuity_import_run_plan_hash_unique" UNIQUE("plan_hash")
);
--> statement-breakpoint
CREATE TABLE "acuity_import_student" (
	"run_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"email" text NOT NULL,
	"created" boolean NOT NULL,
	CONSTRAINT "acuity_import_student_run_student_unique" UNIQUE("run_id","student_id")
);
--> statement-breakpoint
ALTER TABLE "acuity_import_booking" ADD CONSTRAINT "acuity_import_booking_run_id_acuity_import_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."acuity_import_run"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_booking" ADD CONSTRAINT "acuity_import_booking_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_booking" ADD CONSTRAINT "acuity_import_booking_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_booking" ADD CONSTRAINT "acuity_import_booking_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_package" ADD CONSTRAINT "acuity_import_package_run_id_acuity_import_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."acuity_import_run"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_package" ADD CONSTRAINT "acuity_import_package_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_student" ADD CONSTRAINT "acuity_import_student_run_id_acuity_import_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."acuity_import_run"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuity_import_student" ADD CONSTRAINT "acuity_import_student_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "acuity_import_booking_run_idx" ON "acuity_import_booking" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "acuity_import_package_run_idx" ON "acuity_import_package" USING btree ("run_id");
--> statement-breakpoint
-- Escrito a mano (plan del 3g mínimo, T2): lo importado de Acuity es solo de agregar. Si se vuelve a generar esta
-- migración, se pega de nuevo este bloque al final. La función sirve igual por fila y por sentencia: solo lanza el error.
CREATE FUNCTION acuity_import_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Lo importado de Acuity no se edita ni se borra';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER acuity_import_run_no_change BEFORE UPDATE OR DELETE ON "acuity_import_run" FOR EACH ROW EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_student_no_change BEFORE UPDATE OR DELETE ON "acuity_import_student" FOR EACH ROW EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_package_no_change BEFORE UPDATE OR DELETE ON "acuity_import_package" FOR EACH ROW EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_booking_no_change BEFORE UPDATE OR DELETE ON "acuity_import_booking" FOR EACH ROW EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
-- TRUNCATE no pasa por los disparadores de cada fila: cada tabla lleva también el suyo, por sentencia (como la 0027).
CREATE TRIGGER acuity_import_run_no_vaciar BEFORE TRUNCATE ON "acuity_import_run" FOR EACH STATEMENT EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_student_no_vaciar BEFORE TRUNCATE ON "acuity_import_student" FOR EACH STATEMENT EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_package_no_vaciar BEFORE TRUNCATE ON "acuity_import_package" FOR EACH STATEMENT EXECUTE FUNCTION acuity_import_no_change();--> statement-breakpoint
CREATE TRIGGER acuity_import_booking_no_vaciar BEFORE TRUNCATE ON "acuity_import_booking" FOR EACH STATEMENT EXECUTE FUNCTION acuity_import_no_change();
