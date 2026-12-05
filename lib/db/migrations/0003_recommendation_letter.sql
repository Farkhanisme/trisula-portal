ALTER TABLE `events` ADD `recommendation_letter_required` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `team_name` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `recommendation_file_id` text REFERENCES files(id);