CREATE TABLE "package_adjustment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"orden" bigint GENERATED ALWAYS AS IDENTITY (sequence name "package_adjustment_orden_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"student_id" text NOT NULL,
	"package_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"booking_id" uuid,
	"reason" text NOT NULL,
	"classes_delta" integer DEFAULT 0 NOT NULL,
	"vencidas_quitadas" integer DEFAULT 0 NOT NULL,
	"expires_before" date NOT NULL,
	"expires_after" date NOT NULL,
	"movimientos_despues" integer NOT NULL,
	"fila_movida" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" text,
	CONSTRAINT "package_adjustment_kind_check" CHECK ("package_adjustment"."kind" in ('devolver', 'ajustar')),
	CONSTRAINT "package_adjustment_reason_check" CHECK ("package_adjustment"."reason" in ('se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion')),
	CONSTRAINT "package_adjustment_booking_check" CHECK (("package_adjustment"."kind" = 'devolver') = ("package_adjustment"."booking_id" is not null)),
	CONSTRAINT "package_adjustment_vencidas_check" CHECK ("package_adjustment"."vencidas_quitadas" >= 0 and ("package_adjustment"."kind" = 'devolver' or "package_adjustment"."vencidas_quitadas" = 0)),
	CONSTRAINT "package_adjustment_movimientos_check" CHECK ("package_adjustment"."movimientos_despues" >= 0)
);
--> statement-breakpoint
CREATE TABLE "package_sale" (
	"id" uuid PRIMARY KEY NOT NULL,
	"package_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"total_cents" integer NOT NULL,
	"list_price_cents" integer NOT NULL,
	"cortesia" boolean DEFAULT false NOT NULL,
	"sold_by" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "package_sale_package_id_unique" UNIQUE("package_id"),
	CONSTRAINT "package_sale_total_check" CHECK ("package_sale"."total_cents" >= 0),
	CONSTRAINT "package_sale_list_price_check" CHECK ("package_sale"."list_price_cents" >= 0),
	CONSTRAINT "package_sale_cortesia_check" CHECK ("package_sale"."cortesia" = ("package_sale"."total_cents" = 0))
);
--> statement-breakpoint
CREATE TABLE "package_sale_payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"method" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "package_sale_payment_method_check" CHECK ("package_sale_payment"."method" in ('efectivo', 'tarjeta', 'transferencia')),
	CONSTRAINT "package_sale_payment_amount_check" CHECK ("package_sale_payment"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "student_note" (
	"student_id" text PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "student_note_text_check" CHECK (char_length("student_note"."text") between 1 and 280)
);
--> statement-breakpoint
ALTER TABLE "package_adjustment" ADD CONSTRAINT "package_adjustment_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_adjustment" ADD CONSTRAINT "package_adjustment_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_adjustment" ADD CONSTRAINT "package_adjustment_booking_id_booking_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."booking"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_adjustment" ADD CONSTRAINT "package_adjustment_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_adjustment" ADD CONSTRAINT "package_adjustment_undone_by_user_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_sale" ADD CONSTRAINT "package_sale_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_sale" ADD CONSTRAINT "package_sale_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_sale_payment" ADD CONSTRAINT "package_sale_payment_sale_id_package_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."package_sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_note" ADD CONSTRAINT "student_note_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_note" ADD CONSTRAINT "student_note_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "package_adjustment_student_idx" ON "package_adjustment" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "package_adjustment_package_idx" ON "package_adjustment" USING btree ("package_id","created_at");--> statement-breakpoint
CREATE INDEX "package_adjustment_package_orden_idx" ON "package_adjustment" USING btree ("package_id","orden");--> statement-breakpoint
CREATE UNIQUE INDEX "package_adjustment_devolver_idx" ON "package_adjustment" USING btree ("booking_id") WHERE "package_adjustment"."kind" = 'devolver' and "package_adjustment"."undone_at" is null;--> statement-breakpoint
CREATE INDEX "package_sale_student_idx" ON "package_sale" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "package_sale_created_idx" ON "package_sale" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "package_sale_payment_sale_method_idx" ON "package_sale_payment" USING btree ("sale_id","method");
--> statement-breakpoint
CREATE FUNCTION package_sale_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Las ventas y sus pagos no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER package_sale_no_change BEFORE UPDATE OR DELETE ON "package_sale" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();--> statement-breakpoint
CREATE TRIGGER package_sale_payment_no_change BEFORE UPDATE OR DELETE ON "package_sale_payment" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();
