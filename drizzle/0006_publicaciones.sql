CREATE TABLE "publication" (
	"numero" serial PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"requested_by" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"run_id" text,
	"error_detail" text,
	CONSTRAINT "publication_status_check" CHECK ("publication"."status" in ('publicando', 'lista', 'fallo'))
);
--> statement-breakpoint
ALTER TABLE "publication" ADD CONSTRAINT "publication_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "publication_one_running" ON "publication" USING btree ("status") WHERE "publication"."status" = 'publicando';--> statement-breakpoint
CREATE INDEX "publication_status_numero_idx" ON "publication" USING btree ("status","numero");