ALTER TABLE "photo" DROP CONSTRAINT "photo_purpose_check";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "photo_id" uuid;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_photo_id_photo_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_purpose_check" CHECK ("photo"."purpose" in ('equipo', 'galeria_vertical', 'galeria_cuadrada', 'cuenta'));