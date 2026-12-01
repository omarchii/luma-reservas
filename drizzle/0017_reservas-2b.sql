CREATE TABLE "student_account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"student_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_health" (
	"student_id" text PRIMARY KEY NOT NULL,
	"has_injury" boolean,
	"injury" text DEFAULT '' NOT NULL,
	"pregnant" boolean,
	"emergency_name" text DEFAULT '' NOT NULL,
	"emergency_phone" text DEFAULT '' NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_version" text,
	"consent_withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_health_injury_check" CHECK ("student_health"."has_injury" is true or "student_health"."injury" = ''),
	CONSTRAINT "student_health_consent_check" CHECK ("student_health"."consent_withdrawn_at" is null or "student_health"."consent_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "student_rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "student_rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "student_session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"student_id" text NOT NULL,
	CONSTRAINT "student_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "student_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "last_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "birth_date" date;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "terms_version" text;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "health_asked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "member_since" date;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "no_classes_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "schedule_view" text;--> statement-breakpoint
ALTER TABLE "student_account" ADD CONSTRAINT "student_account_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_health" ADD CONSTRAINT "student_health_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_session" ADD CONSTRAINT "student_session_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_account_student_idx" ON "student_account" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_session_student_idx" ON "student_session" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_verification_identifier_idx" ON "student_verification" USING btree ("identifier");--> statement-breakpoint
ALTER TABLE "student" ADD CONSTRAINT "student_schedule_view_check" CHECK ("student"."schedule_view" in ('dia', 'semana'));