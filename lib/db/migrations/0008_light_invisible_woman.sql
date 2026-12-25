ALTER TABLE `athlete_profiles` ADD `kelas_sekolah` integer;--> statement-breakpoint
ALTER TABLE `event_age_categories` ADD `pool_enabled` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `registrations` ADD `snapshot_kelas_sekolah` integer;--> statement-breakpoint
DELETE FROM `event_athlete_claims`
WHERE `scope_key` LIKE 'tanding:%' AND `id` NOT IN (
  SELECT MIN(`id`) FROM `event_athlete_claims` WHERE `scope_key` LIKE 'tanding:%' GROUP BY `event_id`, `nik`
);--> statement-breakpoint
DELETE FROM `event_athlete_claims`
WHERE `scope_key` LIKE 'seni:%' AND `id` NOT IN (
  SELECT MIN(c.`id`) FROM `event_athlete_claims` c
  GROUP BY c.`event_id`, c.`nik`, COALESCE((
    SELECT CASE
      WHEN e.`seni_mode` = 'multiple' THEN 'seni:' || UPPER(COALESCE(sc.`kategori_seni`, ''))
      ELSE 'seni:single'
    END
    FROM `registration_entries` re
    JOIN `registrations` r ON r.`id` = re.`registration_id`
    JOIN `events` e ON e.`id` = r.`event_id`
    LEFT JOIN `event_seni_categories` sc ON sc.`id` = re.`seni_category_id`
    WHERE re.`id` = c.`registration_entry_id`
    LIMIT 1
  ), 'seni:single')
);--> statement-breakpoint
UPDATE `event_athlete_claims` SET `scope_key` = 'tanding' WHERE `scope_key` LIKE 'tanding:%';--> statement-breakpoint
UPDATE `event_athlete_claims`
SET `scope_key` = COALESCE((
  SELECT CASE
    WHEN e.`seni_mode` = 'multiple' THEN 'seni:' || UPPER(COALESCE(sc.`kategori_seni`, ''))
    ELSE 'seni:single'
  END
  FROM `registration_entries` re
  JOIN `registrations` r ON r.`id` = re.`registration_id`
  JOIN `events` e ON e.`id` = r.`event_id`
  LEFT JOIN `event_seni_categories` sc ON sc.`id` = re.`seni_category_id`
  WHERE re.`id` = `event_athlete_claims`.`registration_entry_id`
  LIMIT 1
), 'seni:single')
WHERE `scope_key` LIKE 'seni:%';--> statement-breakpoint
DELETE FROM `event_athlete_claims` WHERE `id` NOT IN (
  SELECT MIN(`id`) FROM `event_athlete_claims` GROUP BY `event_id`, `nik`, `scope_key`
);
