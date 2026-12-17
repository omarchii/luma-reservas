CREATE TABLE "cash_cut" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer NOT NULL,
	"kind" text NOT NULL,
	"opening_float_cents" integer NOT NULL,
	"float_left_cents" integer NOT NULL,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cash_cut_number_check" CHECK ("cash_cut"."number" >= 1),
	CONSTRAINT "cash_cut_kind_check" CHECK ("cash_cut"."kind" in ('arranque', 'corte')),
	CONSTRAINT "cash_cut_float_check" CHECK ("cash_cut"."opening_float_cents" >= 0 and "cash_cut"."float_left_cents" >= 0),
	CONSTRAINT "cash_cut_arranque_check" CHECK ("cash_cut"."kind" <> 'arranque' or "cash_cut"."float_left_cents" = 0),
	CONSTRAINT "cash_cut_note_check" CHECK (char_length("cash_cut"."note") between 1 and 280)
);
--> statement-breakpoint
CREATE TABLE "cash_cut_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cut_id" uuid NOT NULL,
	"method" text NOT NULL,
	"expected_cents" integer NOT NULL,
	"counted_cents" integer,
	"difference_cents" integer,
	CONSTRAINT "cash_cut_line_method_check" CHECK ("cash_cut_line"."method" in ('efectivo', 'terminal', 'transferencia')),
	CONSTRAINT "cash_cut_line_difference_check" CHECK (case when "cash_cut_line"."counted_cents" is null then "cash_cut_line"."difference_cents" is null else "cash_cut_line"."difference_cents" = "cash_cut_line"."counted_cents" - "cash_cut_line"."expected_cents" end)
);
--> statement-breakpoint
CREATE TABLE "cash_movement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"method" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"payment_id" uuid,
	"refund_id" uuid,
	"sale_id" uuid,
	"note" text,
	"cut_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cash_movement_kind_check" CHECK ("cash_movement"."kind" in ('cobro', 'cobro_anulado', 'devolucion', 'entrada', 'retiro')),
	CONSTRAINT "cash_movement_method_check" CHECK ("cash_movement"."method" in ('efectivo', 'terminal', 'transferencia')),
	CONSTRAINT "cash_movement_amount_check" CHECK (case when "cash_movement"."kind" in ('cobro', 'entrada') then "cash_movement"."amount_cents" > 0 else "cash_movement"."amount_cents" < 0 end),
	CONSTRAINT "cash_movement_links_check" CHECK (case when "cash_movement"."kind" in ('cobro', 'cobro_anulado') then "cash_movement"."payment_id" is not null and "cash_movement"."refund_id" is null and "cash_movement"."sale_id" is not null when "cash_movement"."kind" = 'devolucion' then "cash_movement"."refund_id" is not null and "cash_movement"."payment_id" is null and "cash_movement"."sale_id" is not null else "cash_movement"."payment_id" is null and "cash_movement"."refund_id" is null and "cash_movement"."sale_id" is null end),
	CONSTRAINT "cash_movement_entrada_check" CHECK ("cash_movement"."kind" not in ('entrada', 'retiro') or ("cash_movement"."method" = 'efectivo' and "cash_movement"."note" is not null)),
	CONSTRAINT "cash_movement_note_check" CHECK (char_length("cash_movement"."note") between 1 and 280)
);
--> statement-breakpoint
CREATE TABLE "folio_counter" (
	"kind" text PRIMARY KEY NOT NULL,
	"next_number" integer NOT NULL,
	CONSTRAINT "folio_counter_kind_check" CHECK ("folio_counter"."kind" in ('pago', 'devolucion')),
	CONSTRAINT "folio_counter_next_check" CHECK ("folio_counter"."next_number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "gateway_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"event_id" text NOT NULL,
	"type" text NOT NULL,
	"raw" jsonb NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"processed_at" timestamp with time zone,
	"result" text,
	"payment_id" uuid,
	"refund_id" uuid,
	"note" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_try_at" timestamp with time zone,
	CONSTRAINT "gateway_event_provider_check" CHECK ("gateway_event"."provider" in ('simulado', 'conekta', 'stripe')),
	CONSTRAINT "gateway_event_type_check" CHECK ("gateway_event"."type" in ('cobro.pagado', 'cobro.fallido', 'cobro.rechazado', 'cobro.en_proceso', 'cobro.vencido', 'reembolso.hecho', 'reembolso.fallido', 'reembolso.externo', 'contracargo', 'reembolso.revertido', 'spei.recibido', 'otro')),
	CONSTRAINT "gateway_event_result_check" CHECK ("gateway_event"."result" in ('aplicado', 'ignorado', 'no_cuadra', 'error')),
	CONSTRAINT "gateway_event_attempts_check" CHECK ("gateway_event"."attempts" >= 0),
	CONSTRAINT "gateway_event_processed_check" CHECK (("gateway_event"."processed_at" is null or "gateway_event"."result" is not null) and ("gateway_event"."result" is null or "gateway_event"."result" = 'error' or "gateway_event"."processed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "money_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"cause_id" uuid NOT NULL,
	"gateway_event_id" uuid,
	"sale_id" uuid,
	"sale_line_id" uuid,
	"payment_id" uuid,
	"refund_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	CONSTRAINT "money_review_kind_check" CHECK ("money_review"."kind" in ('aviso_no_cuadra', 'aviso_error', 'pago_de_mas', 'sin_entregar', 'reembolso_fallido', 'reembolso_sin_respuesta')),
	CONSTRAINT "money_review_cause_check" CHECK (coalesce(case when "money_review"."kind" in ('aviso_no_cuadra', 'aviso_error') then "money_review"."cause_id" = "money_review"."gateway_event_id" when "money_review"."kind" = 'pago_de_mas' then "money_review"."cause_id" = "money_review"."payment_id" and "money_review"."sale_id" is not null when "money_review"."kind" = 'sin_entregar' then "money_review"."cause_id" = "money_review"."sale_line_id" and "money_review"."sale_id" is not null else "money_review"."cause_id" = "money_review"."refund_id" and "money_review"."sale_id" is not null end, false)),
	CONSTRAINT "money_review_reviewed_check" CHECK (("money_review"."reviewed_at" is null) = ("money_review"."reviewed_by" is null) and ("money_review"."reviewed_at" is null) = ("money_review"."review_note" is null)),
	CONSTRAINT "money_review_note_check" CHECK (char_length("money_review"."review_note") between 1 and 280)
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"method" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text NOT NULL,
	"provider" text,
	"provider_ref" text,
	"detail" jsonb,
	"failure_code" text,
	"excess" boolean DEFAULT false NOT NULL,
	"from_payment_id" uuid,
	"origin_payment_id" uuid,
	"correction_id" uuid,
	"registered_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	CONSTRAINT "payment_method_check" CHECK ("payment"."method" in ('efectivo', 'terminal', 'transferencia', 'en_linea', 'spei', 'traspaso')),
	CONSTRAINT "payment_status_check" CHECK ("payment"."status" in ('pendiente', 'pagado', 'fallido', 'vencido', 'anulado')),
	CONSTRAINT "payment_provider_name_check" CHECK ("payment"."provider" in ('simulado', 'conekta', 'stripe')),
	CONSTRAINT "payment_failure_code_check" CHECK ("payment"."failure_code" in ('fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico')),
	CONSTRAINT "payment_amount_check" CHECK ("payment"."amount_cents" > 0),
	CONSTRAINT "payment_provider_check" CHECK (case when "payment"."method" in ('en_linea', 'spei') then "payment"."provider" is not null and ("payment"."status" <> 'pagado' or "payment"."provider_ref" is not null) else "payment"."provider" is null and "payment"."provider_ref" is null end),
	CONSTRAINT "payment_caja_check" CHECK ("payment"."method" in ('en_linea', 'spei') or "payment"."status" in ('pagado', 'anulado')),
	CONSTRAINT "payment_anulado_check" CHECK ("payment"."status" <> 'anulado' or "payment"."method" in ('efectivo', 'terminal', 'transferencia')),
	CONSTRAINT "payment_excess_check" CHECK (not "payment"."excess" or ("payment"."method" in ('en_linea', 'spei') and "payment"."status" = 'pagado')),
	CONSTRAINT "payment_paid_check" CHECK ("payment"."status" not in ('pagado', 'anulado') or "payment"."paid_at" is not null),
	CONSTRAINT "payment_traspaso_check" CHECK (("payment"."method" = 'traspaso') = ("payment"."from_payment_id" is not null) and ("payment"."method" = 'traspaso') = ("payment"."origin_payment_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "receipt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"prefix" text NOT NULL,
	"number" integer NOT NULL,
	"sale_id" uuid,
	"refund_id" uuid,
	"issued_at" timestamp with time zone NOT NULL,
	"snapshot" jsonb NOT NULL,
	"status" text DEFAULT 'vigente' NOT NULL,
	"replaced_by" uuid,
	CONSTRAINT "receipt_kind_check" CHECK ("receipt"."kind" in ('pago', 'devolucion')),
	CONSTRAINT "receipt_status_check" CHECK ("receipt"."status" in ('vigente', 'sustituido', 'cancelado')),
	CONSTRAINT "receipt_number_check" CHECK ("receipt"."number" >= 1),
	CONSTRAINT "receipt_owner_check" CHECK (("receipt"."kind" = 'pago' and "receipt"."sale_id" is not null and "receipt"."refund_id" is null) or ("receipt"."kind" = 'devolucion' and "receipt"."refund_id" is not null and "receipt"."sale_id" is not null)),
	CONSTRAINT "receipt_replaced_check" CHECK (("receipt"."status" = 'sustituido') = ("receipt"."replaced_by" is not null) and ("receipt"."replaced_by" is null or "receipt"."replaced_by" <> "receipt"."id"))
);
--> statement-breakpoint
CREATE TABLE "refund" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"sale_line_id" uuid,
	"payment_id" uuid,
	"method" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text NOT NULL,
	"provider" text,
	"provider_ref" text,
	"failure_code" text,
	"classes_effect" text NOT NULL,
	"classes_removed" integer DEFAULT 0 NOT NULL,
	"retry_of" uuid,
	"note" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"done_at" timestamp with time zone,
	CONSTRAINT "refund_method_check" CHECK ("refund"."method" in ('efectivo', 'terminal', 'transferencia', 'pasarela')),
	CONSTRAINT "refund_status_check" CHECK ("refund"."status" in ('pendiente', 'hecho', 'fallido')),
	CONSTRAINT "refund_provider_name_check" CHECK ("refund"."provider" in ('simulado', 'conekta', 'stripe')),
	CONSTRAINT "refund_classes_effect_check" CHECK ("refund"."classes_effect" in ('quitar_paquete', 'quitar_clases', 'dejar')),
	CONSTRAINT "refund_amount_check" CHECK ("refund"."amount_cents" > 0),
	CONSTRAINT "refund_pasarela_check" CHECK (case when "refund"."method" = 'pasarela' then "refund"."payment_id" is not null and "refund"."provider" is not null else "refund"."payment_id" is null and "refund"."provider" is null and "refund"."provider_ref" is null end),
	CONSTRAINT "refund_caja_check" CHECK ("refund"."method" = 'pasarela' or "refund"."status" = 'hecho'),
	CONSTRAINT "refund_done_check" CHECK ("refund"."status" <> 'hecho' or "refund"."done_at" is not null),
	CONSTRAINT "refund_classes_check" CHECK ("refund"."classes_removed" >= 0 and ("refund"."classes_removed" > 0) = ("refund"."classes_effect" = 'quitar_clases')),
	CONSTRAINT "refund_retry_check" CHECK ("refund"."retry_of" is null or ("refund"."classes_effect" = 'dejar' and "refund"."retry_of" <> "refund"."id")),
	CONSTRAINT "refund_note_check" CHECK (char_length("refund"."note") between 1 and 280)
);
--> statement-breakpoint
CREATE TABLE "sale" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" text,
	"buyer_name" text,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"list_total_cents" integer NOT NULL,
	"discount_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"cortesia" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"voided_at" timestamp with time zone,
	"voided_by" text,
	"void_kind" text,
	"void_note" text,
	"replaced_by" uuid,
	"migrated" boolean DEFAULT false NOT NULL,
	CONSTRAINT "sale_buyer_check" CHECK ("sale"."student_id" is not null or "sale"."buyer_name" is not null),
	CONSTRAINT "sale_buyer_name_check" CHECK (char_length("sale"."buyer_name") between 1 and 80),
	CONSTRAINT "sale_channel_check" CHECK ("sale"."channel" in ('caja', 'en_linea', 'link')),
	CONSTRAINT "sale_status_check" CHECK ("sale"."status" in ('abierta', 'pagada', 'vencida', 'cancelada', 'anulada')),
	CONSTRAINT "sale_amounts_check" CHECK ("sale"."list_total_cents" >= 0 and "sale"."discount_cents" >= 0 and "sale"."total_cents" >= 0 and "sale"."total_cents" = "sale"."list_total_cents" - "sale"."discount_cents"),
	CONSTRAINT "sale_cortesia_check" CHECK (not "sale"."cortesia" or "sale"."total_cents" = 0),
	CONSTRAINT "sale_expires_check" CHECK (("sale"."channel" = 'caja') = ("sale"."expires_at" is null)),
	CONSTRAINT "sale_paid_check" CHECK ("sale"."status" not in ('pagada', 'anulada') or "sale"."paid_at" is not null),
	CONSTRAINT "sale_closed_check" CHECK ("sale"."status" not in ('vencida', 'cancelada') or "sale"."closed_at" is not null),
	CONSTRAINT "sale_void_check" CHECK (("sale"."status" = 'anulada') = ("sale"."voided_at" is not null) and ("sale"."status" = 'anulada') = ("sale"."void_kind" is not null) and ("sale"."status" = 'anulada' or ("sale"."voided_by" is null and "sale"."void_note" is null))),
	CONSTRAINT "sale_void_kind_check" CHECK ("sale"."void_kind" in ('anulada', 'rehecha')),
	CONSTRAINT "sale_void_note_check" CHECK (char_length("sale"."void_note") between 1 and 280),
	CONSTRAINT "sale_replaced_check" CHECK ("sale"."replaced_by" is null or ("sale"."void_kind" = 'rehecha' and "sale"."replaced_by" <> "sale"."id"))
);
--> statement-breakpoint
CREATE TABLE "sale_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"package_type_id" uuid NOT NULL,
	"name" text NOT NULL,
	"classes" integer,
	"validity_days" integer NOT NULL,
	"is_trial" boolean NOT NULL,
	"list_price_cents" integer NOT NULL,
	"discount_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"cortesia" boolean DEFAULT false NOT NULL,
	"package_id" uuid,
	"delivery_issue" text,
	CONSTRAINT "sale_line_package_id_unique" UNIQUE("package_id"),
	CONSTRAINT "sale_line_position_check" CHECK ("sale_line"."position" >= 1),
	CONSTRAINT "sale_line_kind_check" CHECK ("sale_line"."kind" in ('paquete', 'regalo')),
	CONSTRAINT "sale_line_amounts_check" CHECK ("sale_line"."discount_cents" >= 0 and "sale_line"."discount_cents" <= "sale_line"."list_price_cents" and "sale_line"."total_cents" = "sale_line"."list_price_cents" - "sale_line"."discount_cents"),
	CONSTRAINT "sale_line_cortesia_check" CHECK (not "sale_line"."cortesia" or ("sale_line"."discount_cents" = "sale_line"."list_price_cents" and "sale_line"."total_cents" = 0)),
	CONSTRAINT "sale_line_regalo_check" CHECK ("sale_line"."kind" <> 'regalo' or "sale_line"."package_id" is null),
	CONSTRAINT "sale_line_delivery_check" CHECK ("sale_line"."delivery_issue" is null or (char_length("sale_line"."delivery_issue") between 1 and 140 and "sale_line"."package_id" is null))
);
--> statement-breakpoint
CREATE TABLE "simulated_charge" (
	"ref" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"payment_id" uuid NOT NULL,
	"refund_id" uuid,
	"amount_cents" integer NOT NULL,
	"status" text NOT NULL,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "simulated_charge_kind_check" CHECK ("simulated_charge"."kind" in ('cobro', 'reembolso')),
	CONSTRAINT "simulated_charge_status_check" CHECK (case when "simulated_charge"."kind" = 'cobro' then "simulated_charge"."status" in ('pendiente', 'en_proceso', 'pagado', 'fallido', 'vencido') else "simulated_charge"."status" in ('pendiente', 'hecho', 'fallido') end),
	CONSTRAINT "simulated_charge_amount_check" CHECK ("simulated_charge"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "credit_movement" DROP CONSTRAINT "credit_movement_reason_check";--> statement-breakpoint
ALTER TABLE "student_package" DROP CONSTRAINT "student_package_origin_check";--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "voided_by" text;--> statement-breakpoint
ALTER TABLE "student_package" ADD COLUMN "void_reason" text;--> statement-breakpoint
ALTER TABLE "cash_cut_line" ADD CONSTRAINT "cash_cut_line_cut_id_cash_cut_id_fk" FOREIGN KEY ("cut_id") REFERENCES "public"."cash_cut"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movement" ADD CONSTRAINT "cash_movement_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movement" ADD CONSTRAINT "cash_movement_refund_id_refund_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refund"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movement" ADD CONSTRAINT "cash_movement_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movement" ADD CONSTRAINT "cash_movement_cut_id_cash_cut_id_fk" FOREIGN KEY ("cut_id") REFERENCES "public"."cash_cut"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_event" ADD CONSTRAINT "gateway_event_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_event" ADD CONSTRAINT "gateway_event_refund_id_refund_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refund"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_review" ADD CONSTRAINT "money_review_gateway_event_id_gateway_event_id_fk" FOREIGN KEY ("gateway_event_id") REFERENCES "public"."gateway_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_review" ADD CONSTRAINT "money_review_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_review" ADD CONSTRAINT "money_review_sale_line_id_sale_line_id_fk" FOREIGN KEY ("sale_line_id") REFERENCES "public"."sale_line"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_review" ADD CONSTRAINT "money_review_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_review" ADD CONSTRAINT "money_review_refund_id_refund_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refund"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_from_payment_id_payment_id_fk" FOREIGN KEY ("from_payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_origin_payment_id_payment_id_fk" FOREIGN KEY ("origin_payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_refund_id_refund_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refund"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_replaced_by_receipt_id_fk" FOREIGN KEY ("replaced_by") REFERENCES "public"."receipt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_sale_line_id_sale_line_id_fk" FOREIGN KEY ("sale_line_id") REFERENCES "public"."sale_line"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_retry_of_refund_id_fk" FOREIGN KEY ("retry_of") REFERENCES "public"."refund"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale" ADD CONSTRAINT "sale_replaced_by_sale_id_fk" FOREIGN KEY ("replaced_by") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_line" ADD CONSTRAINT "sale_line_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_line" ADD CONSTRAINT "sale_line_package_type_id_package_type_id_fk" FOREIGN KEY ("package_type_id") REFERENCES "public"."package_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_line" ADD CONSTRAINT "sale_line_package_id_student_package_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."student_package"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_cut_number_idx" ON "cash_cut" USING btree ("number");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_cut_line_cut_method_idx" ON "cash_cut_line" USING btree ("cut_id","method");--> statement-breakpoint
CREATE INDEX "cash_movement_cut_idx" ON "cash_movement" USING btree ("cut_id");--> statement-breakpoint
CREATE INDEX "cash_movement_sin_corte_idx" ON "cash_movement" USING btree ("created_at") WHERE "cash_movement"."cut_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movement_pago_idx" ON "cash_movement" USING btree ("payment_id","kind") WHERE "cash_movement"."kind" in ('cobro', 'cobro_anulado');--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movement_reembolso_idx" ON "cash_movement" USING btree ("refund_id") WHERE "cash_movement"."kind" = 'devolucion';--> statement-breakpoint
CREATE UNIQUE INDEX "gateway_event_provider_event_idx" ON "gateway_event" USING btree ("provider","event_id");--> statement-breakpoint
CREATE INDEX "gateway_event_sin_aplicar_idx" ON "gateway_event" USING btree ("received_at") WHERE "gateway_event"."processed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "money_review_abierta_idx" ON "money_review" USING btree ("kind","cause_id") WHERE "money_review"."reviewed_at" is null;--> statement-breakpoint
CREATE INDEX "money_review_created_idx" ON "money_review" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "payment_sale_idx" ON "payment" USING btree ("sale_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_pendiente_idx" ON "payment" USING btree ("sale_id") WHERE "payment"."status" = 'pendiente';--> statement-breakpoint
CREATE UNIQUE INDEX "payment_provider_ref_idx" ON "payment" USING btree ("provider","provider_ref");--> statement-breakpoint
CREATE INDEX "payment_from_idx" ON "payment" USING btree ("from_payment_id");--> statement-breakpoint
CREATE INDEX "payment_origin_idx" ON "payment" USING btree ("origin_payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "receipt_kind_number_idx" ON "receipt" USING btree ("kind","number");--> statement-breakpoint
CREATE INDEX "receipt_sale_idx" ON "receipt" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "receipt_refund_idx" ON "receipt" USING btree ("refund_id");--> statement-breakpoint
CREATE INDEX "refund_sale_idx" ON "refund" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "refund_payment_idx" ON "refund" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "refund_status_idx" ON "refund" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "refund_provider_ref_idx" ON "refund" USING btree ("provider","provider_ref");--> statement-breakpoint
CREATE INDEX "sale_student_idx" ON "sale" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "sale_status_expires_idx" ON "sale" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "sale_created_idx" ON "sale" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sale_line_sale_position_idx" ON "sale_line" USING btree ("sale_id","position");--> statement-breakpoint
CREATE INDEX "simulated_charge_payment_idx" ON "simulated_charge" USING btree ("payment_id");--> statement-breakpoint
ALTER TABLE "credit_movement" ADD CONSTRAINT "credit_movement_reason_check" CHECK ("credit_movement"."reason" in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste', 'anulacion'));--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_void_check" CHECK (("student_package"."voided_at" is null) = ("student_package"."void_reason" is null) and ("student_package"."voided_at" is not null or "student_package"."voided_by" is null));--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_void_reason_check" CHECK (char_length("student_package"."void_reason") between 1 and 140);--> statement-breakpoint
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_origin_check" CHECK ("student_package"."origin" in ('script', 'recepcion', 'venta', 'regalo'));