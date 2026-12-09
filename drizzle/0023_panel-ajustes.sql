CREATE TABLE "dia_abierto" (
	"local_date" date PRIMARY KEY NOT NULL,
	"lote" uuid,
	"por" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"weekday" integer NOT NULL,
	"turno" text NOT NULL,
	"desde" date NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_version_weekday_check" CHECK ("schedule_version"."weekday" between 0 and 6),
	CONSTRAINT "schedule_version_turno_check" CHECK ("schedule_version"."turno" in ('manana', 'tarde'))
);
--> statement-breakpoint
DROP INDEX "schedule_slot_day_time_idx";--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "extra" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "ajustada_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "cancel_origen" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "aviso_coach_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schedule_slot" ADD COLUMN "version_id" uuid;--> statement-breakpoint
ALTER TABLE "dia_abierto" ADD CONSTRAINT "dia_abierto_por_user_id_fk" FOREIGN KEY ("por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_version" ADD CONSTRAINT "schedule_version_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_version_turno_desde_idx" ON "schedule_version" USING btree ("weekday","turno","desde");--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_cancelled_by_user_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_slot" ADD CONSTRAINT "schedule_slot_version_id_schedule_version_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."schedule_version"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_slot_version_time_idx" ON "schedule_slot" USING btree ("version_id","start_time");--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_cancel_origen_check" CHECK ("class_session"."cancel_origen" is null or "class_session"."cancel_origen" in ('clase', 'dia', 'manana', 'tarde', 'horario'));--> statement-breakpoint
-- Paso de datos escrito a mano (plan de la 2b, tarea 2; la quinta, caso 2 de Fable de la 2b). Si se vuelve a generar esta migración: quitar otra vez el NOT NULL del ADD COLUMN "version_id" y pegar de nuevo estas cinco sentencias al final.
INSERT INTO "schedule_version" ("weekday", "turno", "desde") SELECT DISTINCT "schedule_slot"."weekday", CASE WHEN "schedule_slot"."start_time" < '14:00' THEN 'manana' ELSE 'tarde' END, DATE '2000-01-01' FROM "schedule_slot";--> statement-breakpoint
UPDATE "schedule_slot" SET "version_id" = "schedule_version"."id" FROM "schedule_version" WHERE "schedule_version"."weekday" = "schedule_slot"."weekday" AND "schedule_version"."desde" = DATE '2000-01-01' AND "schedule_version"."turno" = CASE WHEN "schedule_slot"."start_time" < '14:00' THEN 'manana' ELSE 'tarde' END;--> statement-breakpoint
ALTER TABLE "schedule_slot" ALTER COLUMN "version_id" SET NOT NULL;--> statement-breakpoint
UPDATE "class_session" SET "ajustada_at" = "moved_at" WHERE "moved_at" IS NOT NULL;--> statement-breakpoint
-- Hasta dónde ya están armadas las clases (la última fecha de Cancún con clases, desde hoy), para que el primer paso del reloj no vuelva a armar desde hoy: una clase futura sin renglón del horario (cancelada o movida) revivía o tenía gemela. No pisa una clave que ya exista; sin clases futuras no se escribe.
INSERT INTO "system_state" ("key", "value") SELECT 'reservas.clases_hasta', to_jsonb(to_char(max("class_session"."local_date"), 'YYYY-MM-DD')) FROM "class_session" WHERE "class_session"."local_date" >= (now() AT TIME ZONE 'America/Cancun')::date HAVING max("class_session"."local_date") IS NOT NULL ON CONFLICT ("key") DO NOTHING;
