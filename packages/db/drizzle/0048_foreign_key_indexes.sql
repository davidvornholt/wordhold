CREATE INDEX "device_code_userId_idx" ON "device_code" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "pages_course_id" ON "pages" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "units_course_id" ON "units" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "entries_course_id" ON "entries" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "entries_book_id" ON "entries" USING btree ("book_id","unit_id");--> statement-breakpoint
CREATE INDEX "entries_page_id" ON "entries" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "study_selections_course_id" ON "study_selections" USING btree ("course_id");