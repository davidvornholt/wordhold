CREATE TABLE "study_selections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"entry_ids" uuid[] NOT NULL,
	"directions" "answer_direction"[],
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_selections_entry_ids_non_empty" CHECK (cardinality("study_selections"."entry_ids") > 0),
	CONSTRAINT "study_selections_directions_non_empty" CHECK ("study_selections"."directions" is null or cardinality("study_selections"."directions") > 0)
);
--> statement-breakpoint
ALTER TABLE "study_selections" ADD CONSTRAINT "study_selections_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_selections_created_at" ON "study_selections" USING btree ("created_at");