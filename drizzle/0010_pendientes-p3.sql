ALTER TABLE "user" ADD COLUMN "password_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "email_on_requests" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "original_key" text;--> statement-breakpoint
ALTER TABLE "profile_change_request" ADD COLUMN "before" jsonb;--> statement-breakpoint
ALTER TABLE "team_member" ADD COLUMN "removed_at" timestamp with time zone;