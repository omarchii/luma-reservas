ALTER TABLE "user" ADD COLUMN "last_sign_in_at" timestamp with time zone;--> statement-breakpoint
-- Las cuentas que ya entraron antes de esta columna toman su sesión más nueva (si todavía queda alguna).
UPDATE "user" SET "last_sign_in_at" = s."last" FROM (SELECT "user_id", max("created_at") AS "last" FROM "session" GROUP BY "user_id") AS s WHERE s."user_id" = "user"."id";
