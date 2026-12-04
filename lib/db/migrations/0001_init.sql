CREATE TABLE `athlete_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`nik` text NOT NULL,
	`nama` text NOT NULL,
	`jenkel` text NOT NULL,
	`ttl` text NOT NULL,
	`sekolah` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `athlete_profiles_user_nik_unique` ON `athlete_profiles` (`user_id`,`nik`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_user_id` text,
	`actor_role` text,
	`organizer_id` text,
	`event_id` text,
	`action` text NOT NULL,
	`target_type` text,
	`target_id` text,
	`meta_json` text,
	`ip` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_logs_event_idx` ON `audit_logs` (`event_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_organizer_idx` ON `audit_logs` (`organizer_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_action_idx` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE INDEX `audit_logs_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `backup_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`telegram_chat_id` text,
	`telegram_message_id` text,
	`telegram_file_id` text,
	`file_name` text,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`sha256` text,
	`status` text NOT NULL,
	`error_message` text,
	`deleted_at` text
);
--> statement-breakpoint
CREATE INDEX `backup_runs_status_idx` ON `backup_runs` (`status`);--> statement-breakpoint
CREATE TABLE `event_age_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`name` text NOT NULL,
	`order_index` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `event_age_categories_event_idx` ON `event_age_categories` (`event_id`);--> statement-breakpoint
CREATE TABLE `event_athlete_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`nik` text NOT NULL,
	`scope_key` text NOT NULL,
	`registration_entry_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`registration_entry_id`) REFERENCES `registration_entries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_athlete_claims_unique` ON `event_athlete_claims` (`event_id`,`nik`,`scope_key`);--> statement-breakpoint
CREATE INDEX `event_athlete_claims_event_nik_idx` ON `event_athlete_claims` (`event_id`,`nik`);--> statement-breakpoint
CREATE TABLE `event_exports` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`version` integer NOT NULL,
	`file_name` text NOT NULL,
	`counts_json` text NOT NULL,
	`sha256` text NOT NULL,
	`generated_by` text NOT NULL,
	`generated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`generated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_exports_event_version_unique` ON `event_exports` (`event_id`,`version`);--> statement-breakpoint
CREATE TABLE `event_seni_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`age_category_id` text NOT NULL,
	`jenkel` text NOT NULL,
	`name` text NOT NULL,
	`kategori_seni` text NOT NULL,
	`team_size` integer DEFAULT 1 NOT NULL,
	`fee_override` integer,
	`quota` integer,
	`used_count` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`age_category_id`) REFERENCES `event_age_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_seni_categories_unique` ON `event_seni_categories` (`event_id`,`age_category_id`,`jenkel`,`kategori_seni`);--> statement-breakpoint
CREATE INDEX `event_seni_categories_event_idx` ON `event_seni_categories` (`event_id`);--> statement-breakpoint
CREATE TABLE `event_tanding_classes` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`age_category_id` text NOT NULL,
	`jenkel` text NOT NULL,
	`name` text NOT NULL,
	`weight_min` integer,
	`weight_max` integer,
	`fee_override` integer,
	`quota` integer,
	`used_count` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`age_category_id`) REFERENCES `event_age_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `event_tanding_classes_event_idx` ON `event_tanding_classes` (`event_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`organizer_id` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`venue` text,
	`city` text,
	`event_date` text,
	`event_end_date` text,
	`registration_open_at` text,
	`registration_close_at` text,
	`timezone` text DEFAULT 'Asia/Jakarta' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`logo_file_id` text,
	`contact_name` text,
	`contact_phone` text,
	`rules_text` text,
	`fee_per_entry` integer DEFAULT 0 NOT NULL,
	`invoice_seq` integer DEFAULT 0 NOT NULL,
	`seni_mode` text DEFAULT 'single' NOT NULL,
	`config_frozen_at` text,
	`last_export_version` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_slug_unique` ON `events` (`slug`);--> statement-breakpoint
CREATE INDEX `events_organizer_idx` ON `events` (`organizer_id`);--> statement-breakpoint
CREATE INDEX `events_status_idx` ON `events` (`status`);--> statement-breakpoint
CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`uploader_user_id` text,
	`organizer_id` text,
	`event_id` text,
	`kind` text NOT NULL,
	`telegram_chat_id` text NOT NULL,
	`telegram_message_id` text NOT NULL,
	`telegram_file_id` text NOT NULL,
	`telegram_file_unique_id` text,
	`mime` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`uploader_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `files_kind_idx` ON `files` (`kind`);--> statement-breakpoint
CREATE INDEX `files_organizer_idx` ON `files` (`organizer_id`);--> statement-breakpoint
CREATE INDEX `files_event_idx` ON `files` (`event_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`number` text NOT NULL,
	`amount` integer NOT NULL,
	`method` text,
	`status` text DEFAULT 'unpaid' NOT NULL,
	`proof_file_id` text,
	`rejection_reason` text,
	`paid_at` text,
	`verified_by` text,
	`verified_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_submission_id_unique` ON `invoices` (`submission_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_unique` ON `invoices` (`number`);--> statement-breakpoint
CREATE INDEX `invoices_status_idx` ON `invoices` (`status`);--> statement-breakpoint
CREATE TABLE `organizer_members` (
	`id` text PRIMARY KEY NOT NULL,
	`organizer_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organizer_members_organizer_user_unique` ON `organizer_members` (`organizer_id`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `organizer_members_user_unique` ON `organizer_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `organizers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text,
	`contact_name` text,
	`contact_phone` text,
	`contact_email` text,
	`logo_file_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`suspended_reason` text,
	`approved_by` text,
	`approved_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organizers_slug_unique` ON `organizers` (`slug`);--> statement-breakpoint
CREATE INDEX `organizers_status_idx` ON `organizers` (`status`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `registration_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`registration_id` text NOT NULL,
	`discipline` text NOT NULL,
	`tanding_class_id` text,
	`seni_category_id` text,
	`snapshot_category_name` text NOT NULL,
	`snapshot_age_category` text NOT NULL,
	`snapshot_jenkel` text NOT NULL,
	`fee_amount` integer NOT NULL,
	`team_name` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`registration_id`) REFERENCES `registrations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tanding_class_id`) REFERENCES `event_tanding_classes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`seni_category_id`) REFERENCES `event_seni_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `registration_entries_registration_idx` ON `registration_entries` (`registration_id`);--> statement-breakpoint
CREATE TABLE `registration_entry_members` (
	`id` text PRIMARY KEY NOT NULL,
	`entry_id` text NOT NULL,
	`athlete_profile_id` text NOT NULL,
	`position` integer NOT NULL,
	`snapshot_nama` text NOT NULL,
	`snapshot_nik` text NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `registration_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`athlete_profile_id`) REFERENCES `athlete_profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registration_entry_members_position_unique` ON `registration_entry_members` (`entry_id`,`position`);--> statement-breakpoint
CREATE INDEX `registration_entry_members_entry_idx` ON `registration_entry_members` (`entry_id`);--> statement-breakpoint
CREATE TABLE `registrations` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`event_id` text NOT NULL,
	`athlete_profile_id` text NOT NULL,
	`snapshot_nama` text NOT NULL,
	`snapshot_nik` text NOT NULL,
	`snapshot_jenkel` text NOT NULL,
	`snapshot_ttl` text,
	`snapshot_sekolah` text,
	`snapshot_kontingen` text,
	`snapshot_pelatih` text,
	`snapshot_no_pelatih` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`rejection_reason` text,
	`verified_by` text,
	`verified_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`athlete_profile_id`) REFERENCES `athlete_profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `registrations_submission_idx` ON `registrations` (`submission_id`);--> statement-breakpoint
CREATE INDEX `registrations_event_idx` ON `registrations` (`event_id`);--> statement-breakpoint
CREATE INDEX `registrations_status_idx` ON `registrations` (`status`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`ip` text,
	`user_agent` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`submitted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `submissions_event_idx` ON `submissions` (`event_id`);--> statement-breakpoint
CREATE INDEX `submissions_user_idx` ON `submissions` (`user_id`);--> statement-breakpoint
CREATE INDEX `submissions_status_idx` ON `submissions` (`status`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`contact_phone` text,
	`contact_email` text,
	`is_platform_admin` integer DEFAULT 0 NOT NULL,
	`must_change_password` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`last_login_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE INDEX `users_status_idx` ON `users` (`status`);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_age_categories_event_name_unique` ON `event_age_categories` (`event_id`, lower(`name`));--> statement-breakpoint
CREATE UNIQUE INDEX `event_tanding_classes_unique` ON `event_tanding_classes` (`event_id`, `age_category_id`, `jenkel`, lower(`name`));
