-- Handwritten; must match test/fixtures/notes-module/schema.ts.
-- Applied after migrations/ (households must exist for the FK).
CREATE TABLE `test_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `test_notes_household_id_idx` ON `test_notes` (`household_id`);
