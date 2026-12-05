ALTER TABLE "reports" ADD COLUMN "share_password_hash" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "share_allow_pdf" boolean DEFAULT true NOT NULL;