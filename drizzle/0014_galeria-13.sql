ALTER TABLE "gallery_slot" DROP CONSTRAINT "gallery_slot_check";--> statement-breakpoint
ALTER TABLE "photo" DROP CONSTRAINT "photo_purpose_check";--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "mobile" jsonb;--> statement-breakpoint
ALTER TABLE "gallery_slot" ADD CONSTRAINT "gallery_slot_check" CHECK ("gallery_slot"."slot" between 1 and 13);--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_purpose_check" CHECK ("photo"."purpose" in ('equipo', 'galeria_vertical', 'galeria_cuadrada', 'cuenta') or "photo"."purpose" ~ '^lugar_([1-9]|1[0-3])$');