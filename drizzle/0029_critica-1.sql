ALTER TABLE "class_session" ADD COLUMN "abierta_sola_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "abierta_sola_por" text;--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "datos" jsonb;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_abierta_sola_por_user_id_fk" FOREIGN KEY ("abierta_sola_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;