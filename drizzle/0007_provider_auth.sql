ALTER TABLE "providers" ADD COLUMN "auth_mode" text DEFAULT 'key' NOT NULL;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "verify_tls" boolean DEFAULT true NOT NULL;