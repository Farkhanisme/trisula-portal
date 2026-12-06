CREATE TRIGGER IF NOT EXISTS `event_tanding_classes_quota_full`
BEFORE UPDATE OF `used_count` ON `event_tanding_classes`
FOR EACH ROW
WHEN NEW.`used_count` > OLD.`used_count`
  AND NEW.`quota` IS NOT NULL
  AND NEW.`used_count` > NEW.`quota`
BEGIN
  SELECT RAISE(ABORT, 'QUOTA_FULL');
END;

--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `event_seni_categories_quota_full`
BEFORE UPDATE OF `used_count` ON `event_seni_categories`
FOR EACH ROW
WHEN NEW.`used_count` > OLD.`used_count`
  AND NEW.`quota` IS NOT NULL
  AND NEW.`used_count` > NEW.`quota`
BEGIN
  SELECT RAISE(ABORT, 'QUOTA_FULL');
END;
