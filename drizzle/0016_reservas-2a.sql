CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" text NOT NULL,
	"class_id" uuid NOT NULL,
	"reformer_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"status" text DEFAULT 'reservada' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_status_check" CHECK ("booking"."status" in ('reservada', 'cancelada', 'cancelada_tarde', 'tomada', 'falta'))
);
--> statement-breakpoint
CREATE TABLE "class_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slot_id" uuid,
	"local_date" date NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"coach_id" uuid NOT NULL,
	"status" text DEFAULT 'programada' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_session_status_check" CHECK ("class_session"."status" in ('programada', 'cancelada'))
);
--> statement-breakpoint
CREATE TABLE "credit_movement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"delta" integer NOT NULL,
	"reason" text NOT NULL,
	"booking_id" uuid,
	"actor_kind" text NOT NULL,
	"actor_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_movement_reason_check" CHECK ("credit_movement"."reason" in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste')),
	CONSTRAINT "credit_movement_actor_check" CHECK ("credit_movement"."actor_kind" in ('alumna', 'equipo', 'sistema'))
);
--> statement-breakpoint
CREATE TABLE "freeze_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'en_revision' NOT NULL,
	"team_note" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "freeze_reason_check" CHECK ("freeze_request"."reason" in ('viaje', 'enfermedad', 'otro')),
	CONSTRAINT "freeze_status_check" CHECK ("freeze_request"."status" in ('en_revision', 'aceptada', 'no_aceptada', 'retirada')),
	CONSTRAINT "freeze_dates_check" CHECK ("freeze_request"."to_date" >= "freeze_request"."from_date")
);
--> statement-breakpoint
CREATE TABLE "package_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"subtitle" text DEFAULT '' NOT NULL,
	"price_cents" integer NOT NULL,
	"classes" integer,
	"validity_days" integer NOT NULL,
	"is_trial" boolean DEFAULT false NOT NULL,
	"recommended" boolean DEFAULT false NOT NULL,
	"sort_order" integer NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "package_type_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "reformer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"in_use" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reformer_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "schedule_slot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"coach_id" uuid NOT NULL,
	"duration_minutes" integer DEFAULT 50 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_slot_weekday_check" CHECK ("schedule_slot"."weekday" between 0 and 6),
	CONSTRAINT "schedule_slot_time_check" CHECK ("schedule_slot"."start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "student" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "student_notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"href" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_package" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" text NOT NULL,
	"type_id" uuid NOT NULL,
	"name" text NOT NULL,
	"classes" integer,
	"starts_on" date NOT NULL,
	"expires_on" date NOT NULL,
	"origin" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_package_origin_check" CHECK ("student_package"."origin" in ('script', 'recepcion')),
	CONSTRAINT "student_package_dates_check" CHECK ("student_package"."expires_on" >= "student_package"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "waitlist_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"position" integer GENERATED ALWAYS AS IDENTITY (sequence name "waitlist_entry_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"status" text DEFAULT 'esperando' NOT NULL,
	"reformer_id" uuid,
	"offered_at" timestamp with time zone,
	"offer_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_status_check" CHECK ("waitlist_entry"."status" in ('esperando', 'ofrecida', 'aceptada', 'vencida', 'retirada'))
);
--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_class_id_class_session_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_reformer_id_reformer_id_fk" FOREIGN KEY ("reformer_id") REFERENCES "public"."reformer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_slot_id_schedule_slot_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."schedule_slot"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_movement" ADD CONSTRAINT "credit_movement_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_movement" ADD CONSTRAINT "credit_movement_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_movement" ADD CONSTRAINT "credit_movement_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_request_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_request_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_request_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_slot" ADD CONSTRAINT "schedule_slot_coach_id_team_member_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."team_member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_notification" ADD CONSTRAINT "student_notification_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_type_id_package_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."package_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entry" ADD CONSTRAINT "waitlist_entry_class_id_class_session_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."class_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entry" ADD CONSTRAINT "waitlist_entry_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entry" ADD CONSTRAINT "waitlist_entry_reformer_id_reformer_id_fk" FOREIGN KEY ("reformer_id") REFERENCES "public"."reformer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "booking_class_reformer_idx" ON "booking" USING btree ("class_id","reformer_id") WHERE "booking"."status" in ('reservada', 'tomada', 'falta');--> statement-breakpoint
CREATE UNIQUE INDEX "booking_class_student_idx" ON "booking" USING btree ("class_id","student_id") WHERE "booking"."status" in ('reservada', 'tomada', 'falta');--> statement-breakpoint
CREATE INDEX "booking_student_idx" ON "booking" USING btree ("student_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "class_session_slot_date_idx" ON "class_session" USING btree ("slot_id","local_date");--> statement-breakpoint
CREATE UNIQUE INDEX "class_session_start_idx" ON "class_session" USING btree ("starts_at") WHERE "class_session"."status" = 'programada';--> statement-breakpoint
CREATE INDEX "class_session_date_idx" ON "class_session" USING btree ("local_date");--> statement-breakpoint
CREATE INDEX "credit_movement_package_idx" ON "credit_movement" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "credit_movement_student_idx" ON "credit_movement" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "freeze_one_open_idx" ON "freeze_request" USING btree ("package_id") WHERE "freeze_request"."status" = 'en_revision';--> statement-breakpoint
CREATE INDEX "freeze_student_idx" ON "freeze_request" USING btree ("student_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_slot_day_time_idx" ON "schedule_slot" USING btree ("weekday","start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "student_notification_dedupe_idx" ON "student_notification" USING btree ("student_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "student_notification_inbox_idx" ON "student_notification" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "student_package_student_idx" ON "student_package" USING btree ("student_id","expires_on");--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_class_student_idx" ON "waitlist_entry" USING btree ("class_id","student_id") WHERE "waitlist_entry"."status" in ('esperando', 'ofrecida');--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_class_reformer_idx" ON "waitlist_entry" USING btree ("class_id","reformer_id") WHERE "waitlist_entry"."status" = 'ofrecida';--> statement-breakpoint
CREATE INDEX "waitlist_class_idx" ON "waitlist_entry" USING btree ("class_id","status","position");--> statement-breakpoint
CREATE INDEX "waitlist_offer_idx" ON "waitlist_entry" USING btree ("status","offer_expires_at");
--> statement-breakpoint
CREATE FUNCTION credit_movement_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Los movimientos de clases no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER credit_movement_no_change BEFORE UPDATE OR DELETE ON "credit_movement" FOR EACH ROW EXECUTE FUNCTION credit_movement_no_change();
