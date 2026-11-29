CREATE TYPE "public"."fit_feel" AS ENUM('usko', 'taman', 'siroko');--> statement-breakpoint
CREATE TABLE "fit_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_line_id" uuid NOT NULL,
	"feel" "fit_feel" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fit_reports_order_line_id_unique" UNIQUE("order_line_id")
);
--> statement-breakpoint
ALTER TABLE "fit_reports" ADD CONSTRAINT "fit_reports_order_line_id_order_lines_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "public"."order_lines"("id") ON DELETE cascade ON UPDATE no action;