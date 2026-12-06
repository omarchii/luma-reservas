ALTER TABLE "booking" ADD COLUMN "attendance" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "attendance_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "attendance_by" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "staff_note" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "staff_note_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "staff_note_by" text;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "moved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "class_session" ADD COLUMN "moved_from" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_attendance_by_user_id_fk" FOREIGN KEY ("attendance_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_staff_note_by_user_id_fk" FOREIGN KEY ("staff_note_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_attendance_check" CHECK ("booking"."attendance" in ('llego', 'falta'));--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_staff_note_check" CHECK ("class_session"."staff_note" is null or char_length("class_session"."staff_note") between 1 and 140);