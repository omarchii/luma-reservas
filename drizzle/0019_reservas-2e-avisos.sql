CREATE TABLE "push_subscription" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" text NOT NULL,
	"session_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone,
	CONSTRAINT "push_subscription_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "student_notification_pref" (
	"student_id" text PRIMARY KEY NOT NULL,
	"email" boolean DEFAULT true NOT NULL,
	"app" boolean DEFAULT true NOT NULL,
	"recordatorio" boolean DEFAULT true NOT NULL,
	"lugar" boolean DEFAULT true NOT NULL,
	"paquete" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "email_result" text;--> statement-breakpoint
ALTER TABLE "student_notification" ADD COLUMN "push_result" text;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_session_id_student_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."student_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_notification_pref" ADD CONSTRAINT "student_notification_pref_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_subscription_student_idx" ON "push_subscription" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_notification_pending_idx" ON "student_notification" USING btree ("created_at") WHERE "student_notification"."delivered_at" is null;--> statement-breakpoint
ALTER TABLE "student_notification" ADD CONSTRAINT "student_notification_email_result_check" CHECK ("student_notification"."email_result" in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'no_hizo_falta'));--> statement-breakpoint
ALTER TABLE "student_notification" ADD CONSTRAINT "student_notification_push_result_check" CHECK ("student_notification"."push_result" in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'sin_aparato'));
--> statement-breakpoint
UPDATE "student_notification" SET "delivered_at" = "created_at" WHERE "delivered_at" IS NULL;
