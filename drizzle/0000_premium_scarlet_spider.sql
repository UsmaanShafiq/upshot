CREATE TYPE "public"."direction" AS ENUM('up', 'down', 'none');--> statement-breakpoint
CREATE TYPE "public"."provider" AS ENUM('manual', 'google_ads', 'ga4', 'search_console', 'google_business', 'meta_ads');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('draft', 'approved');--> statement-breakpoint
CREATE TYPE "public"."unit" AS ENUM('count', 'money', 'ratio', 'percent');--> statement-breakpoint
CREATE TABLE "ad_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"external_id" text,
	"label" text NOT NULL,
	"currency_code" text,
	"last_synced_at" timestamp with time zone,
	"last_sync_error" text,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agency_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text DEFAULT 'RTC Reports' NOT NULL,
	"accent" text DEFAULT '#0E9CF5' NOT NULL,
	"footer_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"trade" text,
	"currency_code" text DEFAULT 'USD' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"account_id" uuid,
	"period" date NOT NULL,
	"channel" text,
	"metric_key" text NOT NULL,
	"value" numeric(18, 4) NOT NULL,
	"source" "provider" DEFAULT 'manual' NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "facts_unique" UNIQUE("client_id","period","account_id","metric_key")
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"metric_key" text NOT NULL,
	"period" date,
	"target" numeric(18, 4) NOT NULL,
	CONSTRAINT "goals_unique" UNIQUE("client_id","metric_key","period")
);
--> statement-breakpoint
CREATE TABLE "metric_defs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"hint" text NOT NULL,
	"direction" "direction" DEFAULT 'up' NOT NULL,
	"unit" "unit" DEFAULT 'count' NOT NULL,
	"formula" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	CONSTRAINT "metric_defs_client_key_uq" UNIQUE("client_id","key")
);
--> statement-breakpoint
CREATE TABLE "oauth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"encrypted_refresh_token" text NOT NULL,
	"scopes" text,
	"expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_tokens_account_uq" UNIQUE("account_id")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"period" date NOT NULL,
	"compared_to" date NOT NULL,
	"period_label" text NOT NULL,
	"compared_label" text NOT NULL,
	"summary" text,
	"observation" text,
	"action" text,
	"byline" text,
	"status" "report_status" DEFAULT 'draft' NOT NULL,
	"share_token" text,
	"share_enabled" boolean DEFAULT false NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_client_period_uq" UNIQUE("client_id","period"),
	CONSTRAINT "reports_share_token_uq" UNIQUE("share_token")
);
--> statement-breakpoint
ALTER TABLE "ad_accounts" ADD CONSTRAINT "ad_accounts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facts" ADD CONSTRAINT "facts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facts" ADD CONSTRAINT "facts_account_id_ad_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ad_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metric_defs" ADD CONSTRAINT "metric_defs_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD CONSTRAINT "oauth_tokens_account_id_ad_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ad_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ad_accounts_client_idx" ON "ad_accounts" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "facts_client_period_idx" ON "facts" USING btree ("client_id","period");