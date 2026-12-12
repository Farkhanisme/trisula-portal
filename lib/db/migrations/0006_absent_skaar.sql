CREATE TABLE `submission_athlete_consents` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`athlete_profile_id` text NOT NULL,
	`file_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`athlete_profile_id`) REFERENCES `athlete_profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `submission_athlete_consents_unique` ON `submission_athlete_consents` (`submission_id`,`athlete_profile_id`);--> statement-breakpoint
CREATE INDEX `submission_athlete_consents_submission_idx` ON `submission_athlete_consents` (`submission_id`);--> statement-breakpoint
CREATE INDEX `submission_athlete_consents_athlete_idx` ON `submission_athlete_consents` (`athlete_profile_id`);--> statement-breakpoint
ALTER TABLE `athlete_profiles` ADD `tanggal_lahir` text;--> statement-breakpoint
ALTER TABLE `athlete_profiles` ADD `no_kk` text;--> statement-breakpoint
ALTER TABLE `athlete_profiles` ADD `alamat` text;--> statement-breakpoint
ALTER TABLE `registrations` ADD `snapshot_tanggal_lahir` text;--> statement-breakpoint
ALTER TABLE `registrations` ADD `snapshot_no_kk` text;--> statement-breakpoint
ALTER TABLE `registrations` ADD `snapshot_alamat` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `registrant_name` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `registrant_username` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `registrant_phone` text;--> statement-breakpoint
UPDATE `submissions` SET `registrant_name` = (SELECT `display_name` FROM `users` WHERE `users`.`id` = `submissions`.`user_id`) WHERE `registrant_name` IS NULL;--> statement-breakpoint
UPDATE `submissions` SET `registrant_username` = (SELECT `username` FROM `users` WHERE `users`.`id` = `submissions`.`user_id`) WHERE `registrant_username` IS NULL;--> statement-breakpoint
UPDATE `submissions` SET `registrant_phone` = (SELECT `contact_phone` FROM `users` WHERE `users`.`id` = `submissions`.`user_id`) WHERE `registrant_phone` IS NULL;
