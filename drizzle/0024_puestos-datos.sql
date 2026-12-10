CREATE TABLE "puesto" (
	"clave" text PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"nombre_comparar" text NOT NULL,
	"de_siempre" boolean DEFAULT false NOT NULL,
	"orden" integer DEFAULT 1000 NOT NULL,
	"creado_por" text,
	"creado_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Paso de datos escrito a mano (plan de Ajustes, A2), entre el CREATE TABLE y el índice y las llaves, que revisan las filas que ya existen. Crea los tres puestos, pone duena a Soporte, anota quiénes quedan sin puesto con su puesto de antes (lo escribe el despliegue), deja sin puesto a las cuentas con otro y borra las plantillas de puestos que no existen. Si se vuelve a generar esta migración, pegar de nuevo estas cinco sentencias en el mismo lugar.
INSERT INTO "puesto" ("clave", "nombre", "nombre_comparar", "de_siempre", "orden") VALUES ('coach', 'Coach', 'coach', true, 1), ('recepcion', 'Recepción', 'recepcion', true, 2), ('duena', 'Gerencia', 'gerencia', true, 3);--> statement-breakpoint
UPDATE "user" SET "role" = 'duena' WHERE "support" = true AND "role" IS DISTINCT FROM 'duena';--> statement-breakpoint
INSERT INTO "system_state" ("key", "value") SELECT 'puestos.quedaron_sin_puesto', jsonb_build_object('cuentas', COALESCE(jsonb_agg(jsonb_build_object('id', "user"."id", 'nombre', "user"."name", 'puestoAntes', "user"."role", 'activa', "user"."active") ORDER BY "user"."active" DESC, "user"."name", "user"."id"), '[]'::jsonb), 'avisadoAt', 'null'::jsonb) FROM "user" WHERE "user"."support" = false AND ("user"."role" IS NULL OR "user"."role" NOT IN ('duena', 'recepcion', 'coach')) ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value", "updated_at" = now();--> statement-breakpoint
UPDATE "user" SET "role" = NULL WHERE "support" = false AND "role" IS NOT NULL AND "role" NOT IN ('duena', 'recepcion', 'coach');--> statement-breakpoint
DELETE FROM "role_template" WHERE "role" NOT IN (SELECT "clave" FROM "puesto");--> statement-breakpoint
CREATE UNIQUE INDEX "puesto_nombre_comparar_idx" ON "puesto" USING btree ("nombre_comparar");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_puesto_clave_fk" FOREIGN KEY ("role") REFERENCES "public"."puesto"("clave") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_template" ADD CONSTRAINT "role_template_role_puesto_clave_fk" FOREIGN KEY ("role") REFERENCES "public"."puesto"("clave") ON DELETE cascade ON UPDATE no action;