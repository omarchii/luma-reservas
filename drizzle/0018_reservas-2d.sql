ALTER TABLE "freeze_request" ADD COLUMN "reason_note" text;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD COLUMN "seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "celebrated_goal" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "freeze_request" ADD CONSTRAINT "freeze_reason_note_check" CHECK ("freeze_request"."reason_note" is null or ("freeze_request"."reason" = 'otro' and char_length("freeze_request"."reason_note") between 1 and 140));--> statement-breakpoint
ALTER TABLE "student" ADD CONSTRAINT "student_celebrated_goal_check" CHECK ("student"."celebrated_goal" >= 0);