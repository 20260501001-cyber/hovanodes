CREATE TABLE "server_software" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "product_category" DEFAULT 'minecraft' NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"family" text DEFAULT 'java' NOT NULL,
	"description" text,
	"nest_id" integer NOT NULL,
	"egg_id" integer NOT NULL,
	"docker_image" text,
	"startup" text,
	"environment" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "server_software_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "software_id" uuid;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_software_id_server_software_id_fk" FOREIGN KEY ("software_id") REFERENCES "public"."server_software"("id") ON DELETE set null ON UPDATE no action;