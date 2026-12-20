-- A4 · Antes de todo: si alguien tiene ocupada una tabla más de 15 s, la migración falla y se deshace entera (nada queda
-- a medias) y el despliegue se relanza a mano: Railway no lo repite. Así el servidor viejo nunca se queda congelado
-- esperando detrás de un ALTER.
SET LOCAL lock_timeout = '15s';--> statement-breakpoint
-- A4 · Primero las tablas a las que apuntan las llaves nuevas (sale a student, sale_line a package_type), en el grado
-- que piden esos ALTER de abajo, y student antes que nada: una venta a alumna nueva del servidor viejo primero da de alta
-- a la alumna y después lee student_package. Si ya dio de alta a la alumna, la migración la espera aquí sin tener aún
-- las tablas del 2, y la venta termina; si llega después, espera desde su alta. Sin este candado, la migración tomaba
-- student_package y luego, en el ALTER de sale, esperaba a student detrás de esa venta: abrazo mortal (40P01; B6).
-- Si se regenera la migración, va otra vez arriba, antes del candado de las tablas del 2.
LOCK TABLE "student", "package_type" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
-- A4 · Candado de las tablas del 2, en el orden en que las toma una venta del 2 (paquete, movimiento de clases, venta,
-- pago) y de una vez en el grado que piden los ALTER de abajo, para que no haya subida de grado a media migración: una
-- venta del servidor viejo que ya empezó termina antes; una que llega después espera aquí desde su primera lectura, y al
-- soltarse la rechaza el congelado (spec §16, paso 3; B6). Si se regenera la migración, va otra vez arriba.
LOCK TABLE "student_package", "credit_movement", "package_sale", "package_sale_payment" IN ACCESS EXCLUSIVE MODE;--> statement-breakpoint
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
ALTER TABLE "cortesia_vista" DROP CONSTRAINT "cortesia_vista_sale_id_package_sale_id_fk";
--> statement-breakpoint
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
ALTER TABLE "student_package" ADD CONSTRAINT "student_package_origin_check" CHECK ("student_package"."origin" in ('script', 'recepcion', 'venta', 'regalo'));--> statement-breakpoint
-- A1 · cortesia_vista, en transición (0028). Su llave a package_sale se quitó arriba; la llave a sale la pone A4 al final
-- del archivo, ya con las ventas del 2 copiadas (A3) y la venta del 2 escribiendo en las tablas nuevas (D4). Mientras
-- tanto, la cortesía vista puede estar en sale o todavía en package_sale, siempre con su misma alumna.
CREATE OR REPLACE FUNCTION cortesia_vista_de_su_venta() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "sale" s WHERE s."id" = NEW.sale_id AND s."student_id" = NEW.student_id AND s."cortesia")
     AND NOT EXISTS (SELECT 1 FROM "package_sale" s WHERE s."id" = NEW.sale_id AND s."student_id" = NEW.student_id AND s."cortesia") THEN
    RAISE EXCEPTION 'Solo se marca vista una cortesía, con su misma alumna';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
-- A2 · Lo que cuida la base (spec del dinero §4 y §5). Escrito a mano: si se vuelve a generar la migración, se pega de
-- nuevo en el mismo lugar. Cada función de inmutables lleva en `libres` la lista de columnas que sí cambian. El 3b-1 copia
-- la función entera con CREATE OR REPLACE FUNCTION (spec 3b §13) y le suma, además de `libres`, un IF por cada regla con
-- condición, como el de failure_code. Una columna que no esté en `libres` queda fija sola.
CREATE FUNCTION dinero_no_borrar() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'El dinero no se borra (%).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER sale_no_borrar BEFORE DELETE ON "sale" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER sale_line_no_borrar BEFORE DELETE ON "sale_line" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER payment_no_borrar BEFORE DELETE ON "payment" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER refund_no_borrar BEFORE DELETE ON "refund" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_movement_no_borrar BEFORE DELETE ON "cash_movement" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_cut_no_borrar BEFORE DELETE ON "cash_cut" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_cut_line_no_borrar BEFORE DELETE ON "cash_cut_line" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER receipt_no_borrar BEFORE DELETE ON "receipt" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER folio_counter_no_borrar BEFORE DELETE ON "folio_counter" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER gateway_event_no_borrar BEFORE DELETE ON "gateway_event" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER money_review_no_borrar BEFORE DELETE ON "money_review" FOR EACH ROW EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
-- TRUNCATE no pasa por los disparadores de cada fila: cada tabla lleva también el suyo, por sentencia.
CREATE TRIGGER sale_no_vaciar BEFORE TRUNCATE ON "sale" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER sale_line_no_vaciar BEFORE TRUNCATE ON "sale_line" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER payment_no_vaciar BEFORE TRUNCATE ON "payment" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER refund_no_vaciar BEFORE TRUNCATE ON "refund" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_movement_no_vaciar BEFORE TRUNCATE ON "cash_movement" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_cut_no_vaciar BEFORE TRUNCATE ON "cash_cut" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER cash_cut_line_no_vaciar BEFORE TRUNCATE ON "cash_cut_line" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER receipt_no_vaciar BEFORE TRUNCATE ON "receipt" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER folio_counter_no_vaciar BEFORE TRUNCATE ON "folio_counter" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER gateway_event_no_vaciar BEFORE TRUNCATE ON "gateway_event" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
CREATE TRIGGER money_review_no_vaciar BEFORE TRUNCATE ON "money_review" FOR EACH STATEMENT EXECUTE FUNCTION dinero_no_borrar();--> statement-breakpoint
-- La venta: su estado por FLECHAS_VENTA (src/lib/dinero/estados.ts) y sus columnas de cierre, una vez y en su momento.
CREATE FUNCTION sale_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de una venta.
  libres CONSTANT text[] := ARRAY['status', 'paid_at', 'closed_at', 'voided_at', 'voided_by', 'void_kind', 'void_note', 'replaced_by'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'abierta' AND NEW.status IN ('pagada', 'vencida', 'cancelada'))
    OR (OLD.status IN ('vencida', 'cancelada') AND NEW.status = 'pagada')
    OR (OLD.status = 'pagada' AND NEW.status = 'anulada')) THEN
    RAISE EXCEPTION 'La venta no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'La venta no se edita: solo cambian su estado y sus columnas de cierre.';
  END IF;
  IF NEW.paid_at IS DISTINCT FROM OLD.paid_at AND NOT (OLD.paid_at IS NULL AND OLD.status <> 'pagada' AND NEW.status = 'pagada') THEN
    RAISE EXCEPTION 'La hora del pago de la venta se anota una vez, al pagarse.';
  END IF;
  IF NEW.closed_at IS DISTINCT FROM OLD.closed_at AND NOT (OLD.closed_at IS NULL AND OLD.status = 'abierta' AND NEW.status IN ('vencida', 'cancelada')) THEN
    RAISE EXCEPTION 'La hora del cierre de la venta se anota una vez, al vencer o cancelarse.';
  END IF;
  IF (NEW.voided_at, NEW.voided_by, NEW.void_kind, NEW.void_note, NEW.replaced_by) IS DISTINCT FROM (OLD.voided_at, OLD.voided_by, OLD.void_kind, OLD.void_note, OLD.replaced_by)
     AND NOT (OLD.status = 'pagada' AND NEW.status = 'anulada') THEN
    RAISE EXCEPTION 'La anulación de la venta se anota una vez, al anularla.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER sale_inmutable BEFORE UPDATE ON "sale" FOR EACH ROW EXECUTE FUNCTION sale_inmutable();--> statement-breakpoint
-- El renglón: su paquete y su motivo de no entrega, de vacío a lleno, una vez.
CREATE FUNCTION sale_line_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un renglón.
  libres CONSTANT text[] := ARRAY['package_id', 'delivery_issue'];
BEGIN
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El renglón de una venta no se edita.';
  END IF;
  IF (OLD.package_id IS NOT NULL AND NEW.package_id IS DISTINCT FROM OLD.package_id)
     OR (OLD.delivery_issue IS NOT NULL AND NEW.delivery_issue IS DISTINCT FROM OLD.delivery_issue) THEN
    RAISE EXCEPTION 'El paquete y el motivo de no entrega de un renglón se anotan una vez.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER sale_line_inmutable BEFORE UPDATE ON "sale_line" FOR EACH ROW EXECUTE FUNCTION sale_line_inmutable();--> statement-breakpoint
-- El pago: su estado por FLECHAS_PAGO. La referencia, de vacío a lleno una vez y en cualquier estado; el motivo del rechazo
-- cambia mientras no está pagado (spec 3b §13); el exceso solo en el UPDATE que lo pasa a pagado.
CREATE FUNCTION payment_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un pago. El 3b-1 suma aquí `gateway_state` y `checked_at`, y además un IF como el de
  -- failure_code: solo cambian si OLD.status <> 'pagado' (spec 3b §13). Solo en `libres` cambiarían siempre.
  libres CONSTANT text[] := ARRAY['status', 'provider_ref', 'detail', 'failure_code', 'excess', 'correction_id', 'paid_at', 'closed_at'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pendiente' AND NEW.status IN ('pagado', 'fallido', 'vencido'))
    OR (OLD.status IN ('fallido', 'vencido') AND NEW.status = 'pagado')
    OR (OLD.status = 'pagado' AND NEW.status = 'anulado')) THEN
    RAISE EXCEPTION 'El pago no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El pago no se edita: solo cambian su estado y sus columnas de cierre.';
  END IF;
  IF (OLD.provider_ref IS NOT NULL AND NEW.provider_ref IS DISTINCT FROM OLD.provider_ref)
     OR (OLD.detail IS NOT NULL AND NEW.detail IS DISTINCT FROM OLD.detail)
     OR (OLD.correction_id IS NOT NULL AND NEW.correction_id IS DISTINCT FROM OLD.correction_id) THEN
    RAISE EXCEPTION 'La referencia, el detalle y la corrección de un pago se anotan una vez.';
  END IF;
  IF NEW.failure_code IS DISTINCT FROM OLD.failure_code AND OLD.status IN ('pagado', 'anulado') THEN
    RAISE EXCEPTION 'El motivo del rechazo solo cambia mientras el pago no está pagado.';
  END IF;
  IF NEW.excess IS DISTINCT FROM OLD.excess AND NOT (OLD.status <> 'pagado' AND NEW.status = 'pagado') THEN
    RAISE EXCEPTION 'El pago de más se anota al pasar el pago a pagado, no después.';
  END IF;
  IF NEW.paid_at IS DISTINCT FROM OLD.paid_at AND NOT (OLD.paid_at IS NULL AND OLD.status <> 'pagado' AND NEW.status = 'pagado') THEN
    RAISE EXCEPTION 'La hora del pago se anota una vez, al pagarse.';
  END IF;
  IF NEW.closed_at IS DISTINCT FROM OLD.closed_at
     AND NOT (OLD.closed_at IS NULL AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('fallido', 'vencido', 'anulado')) THEN
    RAISE EXCEPTION 'La hora del cierre de un pago se anota una vez, al fallar, vencer o anularse.';
  END IF;
  IF NEW.correction_id IS DISTINCT FROM OLD.correction_id AND NOT (OLD.status = 'pagado' AND NEW.status = 'anulado') THEN
    RAISE EXCEPTION 'La corrección se anota al anular el pago.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER payment_inmutable BEFORE UPDATE ON "payment" FOR EACH ROW EXECUTE FUNCTION payment_inmutable();--> statement-breakpoint
-- El reembolso: su estado por FLECHAS_REEMBOLSO (de hecho a fallido solo con reembolso.revertido; uno de caja ya nace hecho y
-- su CHECK no lo deja salir de ahí); referencia, motivo y hora, una vez.
CREATE FUNCTION refund_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un reembolso.
  libres CONSTANT text[] := ARRAY['status', 'provider_ref', 'failure_code', 'done_at'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pendiente' AND NEW.status IN ('hecho', 'fallido'))
    OR (OLD.status = 'hecho' AND NEW.status = 'fallido')) THEN
    RAISE EXCEPTION 'El reembolso no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El reembolso no se edita: solo cambian su estado y sus columnas de cierre.';
  END IF;
  IF (OLD.provider_ref IS NOT NULL AND NEW.provider_ref IS DISTINCT FROM OLD.provider_ref)
     OR (OLD.failure_code IS NOT NULL AND NEW.failure_code IS DISTINCT FROM OLD.failure_code) THEN
    RAISE EXCEPTION 'La referencia y el motivo del rechazo de un reembolso se anotan una vez.';
  END IF;
  IF NEW.done_at IS DISTINCT FROM OLD.done_at AND NOT (OLD.done_at IS NULL AND OLD.status = 'pendiente' AND NEW.status = 'hecho') THEN
    RAISE EXCEPTION 'La hora del reembolso se anota una vez, al hacerse.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER refund_inmutable BEFORE UPDATE ON "refund" FOR EACH ROW EXECUTE FUNCTION refund_inmutable();--> statement-breakpoint
-- El movimiento de caja: solo toma su corte, una vez.
CREATE FUNCTION cash_movement_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un movimiento.
  libres CONSTANT text[] := ARRAY['cut_id'];
BEGIN
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'Los movimientos de caja no se editan.';
  END IF;
  IF OLD.cut_id IS NOT NULL AND NEW.cut_id IS DISTINCT FROM OLD.cut_id THEN
    RAISE EXCEPTION 'Un movimiento que ya tomó un corte no cambia de corte.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER cash_movement_inmutable BEFORE UPDATE ON "cash_movement" FOR EACH ROW EXECUTE FUNCTION cash_movement_inmutable();--> statement-breakpoint
-- Los cortes: solo de agregar.
CREATE FUNCTION dinero_solo_agregar() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Los cortes de caja no se editan (%).', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER cash_cut_no_editar BEFORE UPDATE ON "cash_cut" FOR EACH ROW EXECUTE FUNCTION dinero_solo_agregar();--> statement-breakpoint
CREATE TRIGGER cash_cut_line_no_editar BEFORE UPDATE ON "cash_cut_line" FOR EACH ROW EXECUTE FUNCTION dinero_solo_agregar();--> statement-breakpoint
-- El recibo: su estado por FLECHAS_RECIBO; el que lo sustituye, una vez, al sustituirlo. Lo que dijo no cambia.
CREATE FUNCTION receipt_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un recibo. El 3b-1 suma aquí `emailed_at`, `email_attempts` y `email_next_try_at`, y además
  -- un IF para `emailed_at`: solo de vacío a lleno (spec 3b §13).
  libres CONSTANT text[] := ARRAY['status', 'replaced_by'];
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'vigente' AND NEW.status IN ('sustituido', 'cancelado')) THEN
    RAISE EXCEPTION 'El recibo no puede pasar de «%» a «%».', OLD.status, NEW.status;
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El recibo no se edita: lo que dijo se queda.';
  END IF;
  IF NEW.replaced_by IS DISTINCT FROM OLD.replaced_by AND NOT (OLD.replaced_by IS NULL AND OLD.status = 'vigente' AND NEW.status = 'sustituido') THEN
    RAISE EXCEPTION 'El recibo que lo sustituye se anota una vez, al sustituirlo.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER receipt_inmutable BEFORE UPDATE ON "receipt" FOR EACH ROW EXECUTE FUNCTION receipt_inmutable();--> statement-breakpoint
-- El contador de folios: solo +1, sin huecos.
CREATE FUNCTION folio_counter_avanza() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un contador.
  libres CONSTANT text[] := ARRAY['next_number'];
BEGIN
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) OR NEW.next_number IS DISTINCT FROM OLD.next_number + 1 THEN
    RAISE EXCEPTION 'El contador de folios solo avanza de uno en uno.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER folio_counter_avanza BEFORE UPDATE ON "folio_counter" FOR EACH ROW EXECUTE FUNCTION folio_counter_avanza();--> statement-breakpoint
-- El aviso: lo que llegó no cambia. Su resultado se anota una vez desde vacío, y solo un error pasa luego a aplicado o
-- no_cuadra (FLECHAS_AVISO). Ya con processed_at, nada cambia. Los intentos no bajan.
CREATE FUNCTION gateway_event_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de un aviso mientras no se aplica.
  libres CONSTANT text[] := ARRAY['processed_at', 'result', 'payment_id', 'refund_id', 'note', 'attempts', 'next_try_at'];
BEGIN
  IF OLD.processed_at IS NOT NULL THEN
    RAISE EXCEPTION 'El aviso ya se aplicó: no cambia.';
  END IF;
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'El aviso no se edita: lo que llegó se queda como llegó.';
  END IF;
  IF NEW.result IS DISTINCT FROM OLD.result AND NOT (OLD.result IS NULL OR (OLD.result = 'error' AND NEW.result IN ('aplicado', 'no_cuadra'))) THEN
    RAISE EXCEPTION 'El resultado del aviso no puede pasar de «%» a «%».', OLD.result, NEW.result;
  END IF;
  IF (OLD.payment_id IS NOT NULL AND NEW.payment_id IS DISTINCT FROM OLD.payment_id)
     OR (OLD.refund_id IS NOT NULL AND NEW.refund_id IS DISTINCT FROM OLD.refund_id) THEN
    RAISE EXCEPTION 'El pago y el reembolso de un aviso se anotan una vez.';
  END IF;
  IF NEW.attempts < OLD.attempts THEN
    RAISE EXCEPTION 'Los intentos de un aviso no bajan.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER gateway_event_inmutable BEFORE UPDATE ON "gateway_event" FOR EACH ROW EXECUTE FUNCTION gateway_event_inmutable();--> statement-breakpoint
-- «Por revisar»: lo que lo causó no cambia; el «Ya lo revisé» se anota una vez.
CREATE FUNCTION money_review_inmutable() RETURNS trigger AS $$
DECLARE
  -- Lo único que cambia de lo que cayó en «Por revisar».
  libres CONSTANT text[] := ARRAY['reviewed_by', 'reviewed_at', 'review_note'];
BEGIN
  IF (to_jsonb(NEW) - libres) IS DISTINCT FROM (to_jsonb(OLD) - libres) THEN
    RAISE EXCEPTION 'Lo que cayó en «Por revisar» no se edita.';
  END IF;
  IF OLD.reviewed_at IS NOT NULL
     AND (NEW.reviewed_by, NEW.reviewed_at, NEW.review_note) IS DISTINCT FROM (OLD.reviewed_by, OLD.reviewed_at, OLD.review_note) THEN
    RAISE EXCEPTION 'El «Ya lo revisé» se anota una vez.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER money_review_inmutable BEFORE UPDATE ON "money_review" FOR EACH ROW EXECUTE FUNCTION money_review_inmutable();--> statement-breakpoint
-- Un paquete anulado sigue anulado (spec §3.9). Lo demás del paquete (fechas, fila) sigue como en el 2.
CREATE FUNCTION student_package_anulado_una_vez() RETURNS trigger AS $$
BEGIN
  IF OLD.voided_at IS NOT NULL
     AND (NEW.voided_at, NEW.voided_by, NEW.void_reason) IS DISTINCT FROM (OLD.voided_at, OLD.voided_by, OLD.void_reason) THEN
    RAISE EXCEPTION 'Un paquete anulado sigue anulado: su anulación no cambia.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER student_package_anulado_una_vez BEFORE UPDATE ON "student_package" FOR EACH ROW EXECUTE FUNCTION student_package_anulado_una_vez();--> statement-breakpoint
-- Revisiones diferidas (spec §5.2): solo leen, sin candados. La cuenta del disponible es la de dineroDeVenta (D1).
CREATE FUNCTION dinero_revisar_venta(p_sale uuid) RETURNS void AS $$
DECLARE
  v record;
  l record;
  pagado bigint;
  pagado_sin_exceso bigint;
  traspasado bigint;
  reembolsado bigint;
BEGIN
  SELECT * INTO v FROM sale WHERE id = p_sale;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT count(*) AS n,
         coalesce(sum(list_price_cents), 0)::bigint AS lista,
         coalesce(sum(discount_cents), 0)::bigint AS descuento,
         coalesce(sum(total_cents), 0)::bigint AS total,
         coalesce(bool_and(cortesia), false) AS cortesia
    INTO l FROM sale_line WHERE sale_id = p_sale;
  IF l.n = 0 THEN
    RAISE EXCEPTION 'La venta % no tiene renglones.', p_sale;
  END IF;
  IF (l.lista, l.descuento, l.total) IS DISTINCT FROM (v.list_total_cents::bigint, v.discount_cents::bigint, v.total_cents::bigint) THEN
    RAISE EXCEPTION 'La venta % no suma sus renglones (lista %, descuento %, total %; sus renglones: %, %, %).',
      p_sale, v.list_total_cents, v.discount_cents, v.total_cents, l.lista, l.descuento, l.total;
  END IF;
  IF v.cortesia IS DISTINCT FROM l.cortesia THEN
    RAISE EXCEPTION 'La venta % es cortesía solo si todos sus renglones lo son.', p_sale;
  END IF;
  SELECT coalesce(sum(amount_cents), 0), coalesce(sum(amount_cents) FILTER (WHERE NOT excess), 0)
    INTO pagado, pagado_sin_exceso FROM payment WHERE sale_id = p_sale AND status = 'pagado';
  IF v.status = 'pagada' AND pagado_sin_exceso <> v.total_cents THEN
    RAISE EXCEPTION 'La venta % está pagada con % y su total es %.', p_sale, pagado_sin_exceso, v.total_cents;
  END IF;
  SELECT coalesce(sum(t.amount_cents), 0) INTO traspasado
    FROM payment t JOIN payment f ON f.id = t.from_payment_id
   WHERE t.method = 'traspaso' AND t.status = 'pagado' AND f.sale_id = p_sale;
  SELECT coalesce(sum(amount_cents), 0) INTO reembolsado FROM refund WHERE sale_id = p_sale AND status <> 'fallido';
  IF pagado - traspasado - reembolsado < 0 THEN
    RAISE EXCEPTION 'La venta % devolvería o pasaría más de lo que tiene: pagado %, traspasado %, reembolsado %.', p_sale, pagado, traspasado, reembolsado;
  END IF;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_revisar_traspaso(p_payment uuid) RETURNS void AS $$
DECLARE
  t record;
  f record;
  vieja record;
  salido bigint;
BEGIN
  SELECT * INTO t FROM payment WHERE id = p_payment;
  IF NOT FOUND OR t.method <> 'traspaso' THEN
    RETURN;
  END IF;
  SELECT * INTO f FROM payment WHERE id = t.from_payment_id;
  SELECT * INTO vieja FROM sale WHERE id = f.sale_id;
  IF vieja.replaced_by IS DISTINCT FROM t.sale_id THEN
    RAISE EXCEPTION 'El traspaso % sale de la venta %, que no es la que reemplaza la venta %.', p_payment, f.sale_id, t.sale_id;
  END IF;
  IF t.status = 'pagado' AND f.status <> 'pagado' THEN
    RAISE EXCEPTION 'El traspaso % sale del pago %, que no está pagado.', p_payment, f.id;
  END IF;
  IF t.origin_payment_id IS DISTINCT FROM (CASE WHEN f.method = 'traspaso' THEN f.origin_payment_id ELSE f.id END) THEN
    RAISE EXCEPTION 'El traspaso % no lleva el pago de origen de su dinero.', p_payment;
  END IF;
  SELECT coalesce(sum(amount_cents), 0) INTO salido FROM payment WHERE method = 'traspaso' AND status = 'pagado' AND from_payment_id = f.id;
  IF salido > f.amount_cents THEN
    RAISE EXCEPTION 'Del pago % se pasaría % y solo tiene %.', f.id, salido, f.amount_cents;
  END IF;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_revisar_reembolso(p_refund uuid) RETURNS void AS $$
DECLARE
  r record;
  p record;
  devuelto bigint;
BEGIN
  SELECT * INTO r FROM refund WHERE id = p_refund;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF r.sale_line_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sale_line WHERE id = r.sale_line_id AND sale_id = r.sale_id) THEN
    RAISE EXCEPTION 'El reembolso % es de un renglón de otra venta.', p_refund;
  END IF;
  IF r.retry_of IS NOT NULL AND NOT EXISTS (SELECT 1 FROM refund WHERE id = r.retry_of AND sale_id = r.sale_id AND status = 'fallido') THEN
    RAISE EXCEPTION 'El reembolso % vuelve a pedir uno que no falló o que es de otra venta.', p_refund;
  END IF;
  IF r.method = 'pasarela' THEN
    SELECT * INTO p FROM payment WHERE id = r.payment_id;
    IF p.method NOT IN ('en_linea', 'spei') OR p.status <> 'pagado' OR p.provider IS DISTINCT FROM r.provider THEN
      RAISE EXCEPTION 'El reembolso % va contra el pago %, que no es un pago en línea pagado de esa pasarela.', p_refund, p.id;
    END IF;
    IF p.sale_id <> r.sale_id AND NOT EXISTS (
         SELECT 1 FROM payment t
          WHERE t.sale_id = r.sale_id AND t.method = 'traspaso' AND t.status = 'pagado' AND t.origin_payment_id = p.id) THEN
      RAISE EXCEPTION 'El reembolso % va a la tarjeta de otra venta (pago %).', p_refund, p.id;
    END IF;
    SELECT coalesce(sum(amount_cents), 0) INTO devuelto FROM refund WHERE method = 'pasarela' AND payment_id = p.id AND status <> 'fallido';
    IF devuelto > p.amount_cents THEN
      RAISE EXCEPTION 'Al pago % se le devolvería % y solo se pagó %.', p.id, devuelto, p.amount_cents;
    END IF;
  END IF;
  PERFORM dinero_revisar_venta(r.sale_id);
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_tras_venta() RETURNS trigger AS $$
BEGIN
  PERFORM dinero_revisar_venta(NEW.id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_tras_renglon() RETURNS trigger AS $$
BEGIN
  PERFORM dinero_revisar_venta(NEW.sale_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_tras_pago() RETURNS trigger AS $$
DECLARE
  t record;
BEGIN
  -- Si el pago cambia de estado, se vuelven a revisar los traspasos que salieron de él (no salen de uno que no está pagado).
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      FOR t IN SELECT id FROM payment WHERE method = 'traspaso' AND from_payment_id = NEW.id LOOP
        PERFORM dinero_revisar_traspaso(t.id);
      END LOOP;
    END IF;
  END IF;
  PERFORM dinero_revisar_venta(NEW.sale_id);
  IF NEW.method = 'traspaso' THEN
    PERFORM dinero_revisar_traspaso(NEW.id);
    PERFORM dinero_revisar_venta((SELECT sale_id FROM payment WHERE id = NEW.from_payment_id));
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE FUNCTION dinero_tras_reembolso() RETURNS trigger AS $$
BEGIN
  PERFORM dinero_revisar_reembolso(NEW.id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER sale_revisada AFTER INSERT OR UPDATE ON "sale" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dinero_tras_venta();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER sale_line_revisada AFTER INSERT OR UPDATE ON "sale_line" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dinero_tras_renglon();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER payment_revisado AFTER INSERT OR UPDATE ON "payment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dinero_tras_pago();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER refund_revisado AFTER INSERT OR UPDATE ON "refund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dinero_tras_reembolso();--> statement-breakpoint
-- A3 · Las ventas del 2 pasan a las tablas nuevas (spec del dinero §16, pasos 4 a 8; §10, «Migradas del 2»). Escrito a mano:
-- si se vuelve a generar la migración, se pega de nuevo después de A2. Va después de todo el DDL (I6).
-- A4 · aquí, antes de la copia, va el congelado de las tablas del 2 (B6). Lo pega la tarea A4 justo debajo de este renglón.
CREATE OR REPLACE FUNCTION package_sale_no_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'La caja cambió: vuelve a abrir «Vender paquete».';
  END IF;
  RAISE EXCEPTION 'Las ventas y sus pagos no se editan ni se borran';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER package_sale_no_insert BEFORE INSERT ON "package_sale" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();--> statement-breakpoint
CREATE TRIGGER package_sale_payment_no_insert BEFORE INSERT ON "package_sale_payment" FOR EACH ROW EXECUTE FUNCTION package_sale_no_change();--> statement-breakpoint
-- 1. Antes de copiar, las ventas del 2 que no cuadran frenan la migración, todas con su id (el 2 nunca lo revisó en la base).
DO $$
DECLARE
  malas text;
BEGIN
  SELECT string_agg(m.id::text || ' (' || m.motivo || ')', ', ' ORDER BY m.created_at, m.id) INTO malas
    FROM (
      SELECT ps.id, ps.created_at,
        CASE
          WHEN ps.cortesia AND EXISTS (SELECT 1 FROM package_sale_payment x WHERE x.sale_id = ps.id) THEN 'cortesía con pagos'
          WHEN coalesce((SELECT sum(x.amount_cents) FROM package_sale_payment x WHERE x.sale_id = ps.id), 0) <> ps.total_cents THEN 'sus pagos no suman su total'
          WHEN ps.total_cents > ps.list_price_cents THEN 'cobró más que su precio de lista'
          WHEN sp.student_id <> ps.student_id THEN 'su paquete es de otra alumna'
        END AS motivo
      FROM package_sale ps
      JOIN student_package sp ON sp.id = ps.package_id
    ) m
   WHERE m.motivo IS NOT NULL;
  IF malas IS NOT NULL THEN
    RAISE EXCEPTION 'Ventas del 2 que no cuadran (la migración no se aplica): %', malas;
  END IF;
END;
$$;--> statement-breakpoint
-- 2. Una venta por cada una del 2, con su mismo id: de caja, pagada, migrada; quién la registró es el sold_by tal cual.
INSERT INTO "sale" ("id", "student_id", "channel", "status", "list_total_cents", "discount_cents", "total_cents", "cortesia", "created_by", "created_at", "paid_at", "migrated")
SELECT ps.id, ps.student_id, 'caja', 'pagada', ps.list_price_cents, ps.list_price_cents - ps.total_cents, ps.total_cents, ps.cortesia, ps.sold_by, ps.created_at, ps.created_at, true
  FROM package_sale ps
 ORDER BY ps.created_at, ps.id;--> statement-breakpoint
-- 3. Su renglón: la copia del paquete que se dio; la cortesía, en $0 con su precio de lista de descuento (M1). is_trial es
-- el del tipo de hoy, a propósito: el paquete del 2 no lo guardó, y cuál tipo es la muestra no cambia (paquetes.ts).
INSERT INTO "sale_line" ("sale_id", "position", "kind", "package_type_id", "name", "classes", "validity_days", "is_trial", "list_price_cents", "discount_cents", "total_cents", "cortesia", "package_id")
SELECT ps.id, 1, 'paquete', sp.type_id, sp.name, sp.classes, sp.validity_days, pt.is_trial, ps.list_price_cents, ps.list_price_cents - ps.total_cents, ps.total_cents, ps.cortesia, ps.package_id
  FROM package_sale ps
  JOIN student_package sp ON sp.id = ps.package_id
  JOIN package_type pt ON pt.id = sp.type_id
 ORDER BY ps.created_at, ps.id;--> statement-breakpoint
-- 4. Un pago pagado por cada uno del 2, con su mismo id (M11); «tarjeta» pasa a «terminal».
INSERT INTO "payment" ("id", "sale_id", "method", "amount_cents", "status", "excess", "registered_by", "created_at", "paid_at")
SELECT x.id, x.sale_id, CASE x.method WHEN 'tarjeta' THEN 'terminal' ELSE x.method END, x.amount_cents, 'pagado', false, ps.sold_by, x.created_at, x.created_at
  FROM package_sale_payment x
  JOIN package_sale ps ON ps.id = x.sale_id
 ORDER BY ps.created_at, ps.id, x.created_at, x.id;--> statement-breakpoint
-- 5. El corte de arranque: ya cuadrado, con fondo 0, se lleva todos los cobros copiados (spec §16, paso 5).
INSERT INTO "cash_cut" ("number", "kind", "opening_float_cents", "float_left_cents", "note", "created_by", "created_at")
VALUES (1, 'arranque', 0, 0, NULL, NULL, now());--> statement-breakpoint
INSERT INTO "cash_movement" ("kind", "method", "amount_cents", "payment_id", "refund_id", "sale_id", "note", "cut_id", "created_by", "created_at")
SELECT 'cobro', p.method, p.amount_cents, p.id, NULL, p.sale_id, NULL, (SELECT c.id FROM cash_cut c WHERE c.number = 1), p.registered_by, p.created_at
  FROM payment p
  JOIN sale s ON s.id = p.sale_id
 WHERE s.migrated;--> statement-breakpoint
INSERT INTO "cash_cut_line" ("cut_id", "method", "expected_cents", "counted_cents", "difference_cents")
SELECT c.id, f.method, coalesce(sum(m.amount_cents), 0), coalesce(sum(m.amount_cents), 0), 0
  FROM cash_cut c
 CROSS JOIN (VALUES ('efectivo'), ('terminal'), ('transferencia')) AS f(method)
  LEFT JOIN cash_movement m ON m.cut_id = c.id AND m.method = f.method
 WHERE c.number = 1
 GROUP BY c.id, f.method;--> statement-breakpoint
-- 6. La dirección del estudio para los recibos, como la arma fullAddress (src/lib/settings/address.ts): la fila
-- «direccion» de Ajustes (la de antes, de un renglón, se separa como splitAddress) o, sin fila, la de SEED_SETTINGS.
-- Solo vive en esta migración: se borra al final.
CREATE FUNCTION dinero_direccion_de_estudio() RETURNS text AS $$
DECLARE
  v jsonb;
  partes text[];
  ultima text;
  cp text := '';
  ciudad text;
  estado text;
  -- Lo que quita trim() de JS en join/splitAddress (los comunes: espacio, tab, saltos, form feed, tab vertical, NBSP, BOM).
  blancos CONSTANT text := E' \t\n\r\f' || chr(11) || chr(160) || chr(65279);
BEGIN
  SELECT value INTO v FROM setting WHERE key = 'direccion';
  IF v IS NULL OR jsonb_typeof(v) <> 'object' OR jsonb_typeof(v -> 'direccion') IS DISTINCT FROM 'string' THEN
    RETURN 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535, Cancún, Quintana Roo';
  END IF;
  IF v ? 'cp' OR v ? 'ciudad' OR v ? 'estado' THEN
    partes := ARRAY[v ->> 'direccion'];
    cp := coalesce(v ->> 'cp', '');
    ciudad := v ->> 'ciudad';
    estado := v ->> 'estado';
  ELSE
    partes := ARRAY(SELECT btrim(u.x, blancos) FROM unnest(string_to_array(v ->> 'direccion', ',')) WITH ORDINALITY AS u(x, i) WHERE btrim(u.x, blancos) <> '' ORDER BY u.i);
    WHILE coalesce(array_length(partes, 1), 0) > 1 LOOP
      ultima := partes[array_length(partes, 1)];
      IF ultima ~* '^C\.?\s*P\.?\s*\d{5}$' THEN
        cp := substring(ultima FROM '(\d{5})');
      ELSIF ultima <> 'Cancún' AND ultima <> 'Quintana Roo' THEN
        EXIT;
      END IF;
      partes := partes[1:array_length(partes, 1) - 1];
    END LOOP;
    partes := ARRAY[array_to_string(partes, ', ')];
    ciudad := 'Cancún';
    estado := 'Quintana Roo';
  END IF;
  RETURN concat_ws(', ',
    nullif(btrim(partes[1], blancos), ''),
    CASE WHEN cp <> '' THEN nullif(btrim('CP ' || cp, blancos), '') END,
    nullif(btrim(ciudad, blancos), ''),
    nullif(btrim(estado, blancos), ''));
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
-- 7. Los folios: a las copiadas de más de $0, en el mismo orden, «L-» del 1 en adelante, con la fecha de la venta. El
-- snapshot v1 es el de reciboSnapshotSchema (B1): IVA incluido al 16 % como ivaDe, formas en el orden de FORMAS_RECIBO.
INSERT INTO "receipt" ("kind", "prefix", "number", "sale_id", "refund_id", "issued_at", "snapshot", "status")
SELECT 'pago', 'L-', n.numero, s.id, NULL, s.created_at,
  jsonb_build_object(
    'v', 1,
    'tipo', 'pago',
    'folio', 'L-' || CASE WHEN n.numero < 10000 THEN lpad(n.numero::text, 4, '0') ELSE n.numero::text END,
    'fecha', to_char(s.created_at AT TIME ZONE INTERVAL '-05:00', 'YYYY-MM-DD'),
    'estudio', jsonb_build_object('nombre', 'LÜMA Pilates', 'direccion', dinero_direccion_de_estudio(), 'razonSocial', NULL::text, 'rfc', NULL::text),
    'cliente', btrim(st.name || ' ' || st.last_name, E' \t\n\r\f' || chr(11) || chr(160) || chr(65279)),
    'renglones', (
      SELECT jsonb_agg(jsonb_build_object('nombre', l.name, 'listaCents', l.list_price_cents, 'descuentoCents', l.discount_cents, 'totalCents', l.total_cents, 'cortesia', l.cortesia) ORDER BY l.position)
        FROM sale_line l WHERE l.sale_id = s.id),
    'pagos', (
      SELECT jsonb_agg(jsonb_build_object('forma', p.method, 'montoCents', p.amount_cents, 'marca', NULL::text, 'ultimos4', NULL::text, 'cartera', NULL::text, 'meses', NULL::int)
               ORDER BY array_position(ARRAY['efectivo', 'terminal', 'transferencia', 'en_linea', 'spei', 'traspaso'], p.method), p.id)
        FROM payment p WHERE p.sale_id = s.id AND p.status = 'pagado'),
    'iva', jsonb_build_object('modo', 'incluido', 'tasa', 16, 'baseCents', (200::bigint * s.total_cents + 116) / 232, 'ivaCents', s.total_cents - (200::bigint * s.total_cents + 116) / 232),
    'totalCents', s.total_cents
  ),
  'vigente'
  FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) AS numero FROM sale WHERE migrated AND total_cents > 0) n
  JOIN sale s ON s.id = n.id
  JOIN student st ON st.id = s.student_id;--> statement-breakpoint
INSERT INTO "folio_counter" ("kind", "next_number")
VALUES ('pago', (SELECT count(*) + 1 FROM "receipt" WHERE "kind" = 'pago')), ('devolucion', 1);--> statement-breakpoint
-- 8. Lo copiado se revisa aquí (I6): no quedan eventos pendientes para lo que siga en el lote.
SET CONSTRAINTS "sale_revisada", "sale_line_revisada", "payment_revisado", "refund_revisado" IMMEDIATE;--> statement-breakpoint
-- 9. La comprobación (spec §16, paso 7): si algo no cuadra, RAISE con lo que falla y la migración entera se deshace.
DO $$
DECLARE
  fallas text[] := ARRAY[]::text[];
  malas text;
  arranque uuid;
BEGIN
  SELECT id INTO arranque FROM cash_cut WHERE number = 1 AND kind = 'arranque';
  -- a. Cada venta del 2, copiada tal cual, con un solo renglón: su paquete, su lista, su total y su cortesía.
  SELECT string_agg(ps.id::text, ', ' ORDER BY ps.created_at, ps.id) INTO malas
    FROM package_sale ps
    LEFT JOIN sale s ON s.id = ps.id
   WHERE s.id IS NULL
      OR (s.student_id, s.channel, s.status, s.migrated, s.list_total_cents, s.discount_cents, s.total_cents, s.cortesia, s.created_by, s.created_at, s.paid_at)
         IS DISTINCT FROM (ps.student_id, 'caja'::text, 'pagada'::text, true, ps.list_price_cents, ps.list_price_cents - ps.total_cents, ps.total_cents, ps.cortesia, ps.sold_by, ps.created_at, ps.created_at)
      OR (SELECT count(*) FROM sale_line l WHERE l.sale_id = ps.id) <> 1
      OR NOT EXISTS (
           SELECT 1 FROM sale_line l
            WHERE l.sale_id = ps.id AND l.package_id = ps.package_id AND l.list_price_cents = ps.list_price_cents
              AND l.total_cents = ps.total_cents AND l.cortesia = ps.cortesia);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('ventas mal copiadas: ' || malas);
  END IF;
  SELECT string_agg(s.id::text, ', ') INTO malas FROM sale s WHERE NOT EXISTS (SELECT 1 FROM package_sale ps WHERE ps.id = s.id);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('ventas que no vienen del 2: ' || malas);
  END IF;
  -- b. Cada pago del 2, con su mismo id, su forma, su monto y un solo cobro, en el arranque.
  SELECT string_agg(x.id::text, ', ' ORDER BY x.created_at, x.id) INTO malas
    FROM package_sale_payment x
    LEFT JOIN payment p ON p.id = x.id
   WHERE p.id IS NULL
      OR (p.sale_id, p.method, p.amount_cents, p.status, p.excess, p.created_at, p.paid_at)
         IS DISTINCT FROM (x.sale_id, CASE x.method WHEN 'tarjeta' THEN 'terminal' ELSE x.method END, x.amount_cents, 'pagado'::text, false, x.created_at, x.created_at)
      OR (SELECT count(*) FROM cash_movement m WHERE m.payment_id = x.id AND m.kind IN ('cobro', 'cobro_anulado')) <> 1
      OR NOT EXISTS (
           SELECT 1 FROM cash_movement m
            WHERE m.payment_id = x.id AND m.kind = 'cobro' AND m.method = p.method AND m.amount_cents = x.amount_cents AND m.cut_id = arranque);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('pagos mal copiados: ' || malas);
  END IF;
  SELECT string_agg(p.id::text, ', ') INTO malas FROM payment p WHERE NOT EXISTS (SELECT 1 FROM package_sale_payment x WHERE x.id = p.id);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('pagos que no vienen del 2: ' || malas);
  END IF;
  -- c. Las sumas por forma: el 2, los pagos, los cobros y lo esperado del arranque.
  SELECT string_agg(f.forma || ' (2: ' || f.del_2 || ', pagos: ' || f.pagos || ', cobros: ' || f.cobros || ', arranque: ' || f.esperado || ')', '; ') INTO malas
    FROM (
      SELECT x.forma,
        (SELECT coalesce(sum(y.amount_cents), 0) FROM package_sale_payment y WHERE CASE y.method WHEN 'tarjeta' THEN 'terminal' ELSE y.method END = x.forma) AS del_2,
        (SELECT coalesce(sum(p.amount_cents), 0) FROM payment p WHERE p.method = x.forma) AS pagos,
        (SELECT coalesce(sum(m.amount_cents), 0) FROM cash_movement m WHERE m.method = x.forma) AS cobros,
        (SELECT coalesce(sum(l.expected_cents), 0) FROM cash_cut_line l WHERE l.cut_id = arranque AND l.method = x.forma) AS esperado
      FROM (VALUES ('efectivo'), ('terminal'), ('transferencia')) AS x(forma)
    ) f
   WHERE NOT (f.del_2 = f.pagos AND f.pagos = f.cobros AND f.cobros = f.esperado);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('sumas por forma distintas: ' || malas);
  END IF;
  -- d. Venta por venta: sus pagos suman su total y una cortesía no tiene pagos.
  SELECT string_agg(s.id::text, ', ' ORDER BY s.created_at, s.id) INTO malas
    FROM sale s
   WHERE coalesce((SELECT sum(p.amount_cents) FROM payment p WHERE p.sale_id = s.id AND p.status = 'pagado'), 0) <> s.total_cents
      OR (s.cortesia AND EXISTS (SELECT 1 FROM payment p WHERE p.sale_id = s.id));
  IF malas IS NOT NULL THEN
    fallas := fallas || ('ventas cuyos pagos no suman su total: ' || malas);
  END IF;
  -- e. El arranque, cuadrado: uno solo, sus tres formas con lo contado igual a lo esperado, y ningún cobro fuera de él.
  IF arranque IS NULL
     OR (SELECT count(*) FROM cash_cut) <> 1
     OR (SELECT count(*) FROM cash_cut_line) <> 3
     OR (SELECT count(*) FROM cash_cut_line WHERE cut_id = arranque AND counted_cents = expected_cents AND difference_cents = 0) <> 3
     OR EXISTS (SELECT 1 FROM cash_movement WHERE cut_id IS DISTINCT FROM arranque) THEN
    fallas := fallas || 'el corte de arranque no cuadra'::text;
  END IF;
  -- f. Los folios: uno por venta de más de $0, del 1 en adelante sin huecos y en su orden; ninguno de más; el contador, en el siguiente.
  SELECT string_agg(n.id::text, ', ' ORDER BY n.numero) INTO malas
    FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) AS numero FROM sale WHERE total_cents > 0) n
   WHERE (SELECT count(*) FROM receipt r WHERE r.sale_id = n.id) <> 1
      OR NOT EXISTS (SELECT 1 FROM receipt r WHERE r.sale_id = n.id AND r.kind = 'pago' AND r.prefix = 'L-' AND r.number = n.numero AND r.status = 'vigente');
  IF malas IS NOT NULL THEN
    fallas := fallas || ('ventas sin su folio: ' || malas);
  END IF;
  IF (SELECT count(*) FROM receipt) <> (SELECT count(*) FROM sale WHERE total_cents > 0) THEN
    fallas := fallas || 'hay recibos de más'::text;
  END IF;
  IF (SELECT next_number FROM folio_counter WHERE kind = 'pago') IS DISTINCT FROM (SELECT count(*) + 1 FROM receipt WHERE kind = 'pago')::int
     OR (SELECT next_number FROM folio_counter WHERE kind = 'devolucion') IS DISTINCT FROM 1 THEN
    fallas := fallas || 'el contador de folios no quedó en el siguiente'::text;
  END IF;
  -- g. Cada recibo copiado se puede leer con reciboSnapshotSchema (B1): trae cliente y al menos un pago. Se nombra su venta.
  SELECT string_agg(r.sale_id::text, ', ' ORDER BY r.number) INTO malas
    FROM receipt r
   WHERE r.kind = 'pago'
     AND (coalesce(r.snapshot ->> 'cliente', '') = ''
          OR CASE WHEN jsonb_typeof(r.snapshot -> 'pagos') = 'array' THEN jsonb_array_length(r.snapshot -> 'pagos') ELSE 0 END = 0);
  IF malas IS NOT NULL THEN
    fallas := fallas || ('recibos sin cliente o sin pagos (sus ventas): ' || malas);
  END IF;
  IF cardinality(fallas) > 0 THEN
    RAISE EXCEPTION 'La copia de las ventas del 2 no cuadra (la migración no se aplica): %', array_to_string(fallas, ' · ');
  END IF;
END;
$$;--> statement-breakpoint
-- 10. Las revisiones vuelven a esperar al final de la transacción, para lo que siga en el mismo lote.
SET CONSTRAINTS "sale_revisada", "sale_line_revisada", "payment_revisado", "refund_revisado" DEFERRED;--> statement-breakpoint
DROP FUNCTION dinero_direccion_de_estudio();--> statement-breakpoint
-- A4 · cortesia_vista queda ligada a sale: las ventas del 2 ya se copiaron con su mismo id (A3) y las nuevas solo van a
-- sale (D4). Es el ADD CONSTRAINT que generó drizzle-kit y A1 apartó; la revisión vuelve a mirar solo sale.
ALTER TABLE "cortesia_vista" ADD CONSTRAINT "cortesia_vista_sale_id_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sale"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE OR REPLACE FUNCTION cortesia_vista_de_su_venta() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "sale" s WHERE s."id" = NEW.sale_id AND s."student_id" = NEW.student_id AND s."cortesia") THEN
    RAISE EXCEPTION 'Solo se marca vista una cortesía, con su misma alumna';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
