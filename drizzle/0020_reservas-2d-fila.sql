-- Relleno escrito a mano (plan del 2d, tarea 18): si se vuelve a generar esta migración, copiar otra vez estas tres sentencias.
ALTER TABLE "freeze_request" DROP CONSTRAINT "freeze_status_check";--> statement-breakpoint
ALTER TABLE "freeze_request" ADD COLUMN "lifted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "validity_days" integer;--> statement-breakpoint
UPDATE "student_package" SET "validity_days" = (("student_package"."expires_on" - "student_package"."starts_on") - coalesce((SELECT sum("freeze_request"."to_date" - "freeze_request"."from_date" + 1) FROM "freeze_request" WHERE "freeze_request"."package_id" = "student_package"."id" AND "freeze_request"."status" = 'aceptada'), 0))::int;--> statement-breakpoint
ALTER TABLE "student_package" ALTER COLUMN "validity_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "follows_id" uuid;--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_follows_id_student_package_id_fk" FOREIGN KEY ("follows_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_status_check" CHECK ("freeze_request"."status" in ('en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada'));