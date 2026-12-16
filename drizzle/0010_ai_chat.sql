CREATE TABLE "ai_conversations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"title" varchar(120),
	"model" varchar(32) DEFAULT 'auto' NOT NULL,
	"message_count" bigint DEFAULT 0 NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ai_credit_periods" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"plan" varchar(16) NOT NULL,
	"source" varchar(16) NOT NULL,
	"source_ref" varchar(128),
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"granted_micros" bigint NOT NULL,
	"used_micros" bigint DEFAULT 0 NOT NULL,
	"held_micros" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_messages" (
	"conversation_id" uuid NOT NULL,
	"id" varchar(64) NOT NULL,
	"user_id" bigint NOT NULL,
	"seq" bigint NOT NULL,
	"role" varchar(16) NOT NULL,
	"parts" jsonb NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_messages_conversation_id_id_pk" PRIMARY KEY("conversation_id","id")
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"period_id" bigint NOT NULL,
	"feature" varchar(32) NOT NULL,
	"conversation_id" uuid,
	"message_id" varchar(64),
	"title" varchar(200),
	"status" varchar(16) DEFAULT 'reserved' NOT NULL,
	"model" varchar(64) NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_read_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_write_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"steps" bigint DEFAULT 0 NOT NULL,
	"reserved_micros" bigint NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_ai_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_conversations_user_id_last_message_at_idx" ON "ai_conversations" USING btree ("user_id","last_message_at") WHERE "ai_conversations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "ai_credit_periods_user_id_period_start_idx" ON "ai_credit_periods" USING btree ("user_id","period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_credit_periods_source_ref_key" ON "ai_credit_periods" USING btree ("source","source_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_messages_conversation_id_seq_key" ON "ai_messages" USING btree ("conversation_id","seq");--> statement-breakpoint
CREATE INDEX "ai_messages_user_id_idx" ON "ai_messages" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ai_usage_user_id_created_at_idx" ON "ai_usage" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_reserved_idx" ON "ai_usage" USING btree ("user_id","created_at") WHERE "ai_usage"."status" = 'reserved';