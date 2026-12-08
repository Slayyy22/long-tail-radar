-- Run once on an existing database (new databases get these from schema.sql):
--   npx wrangler d1 execute long-tail-radar --remote --file sql/migrate-001-depth.sql
ALTER TABLE watches ADD COLUMN baseline_depth REAL;
ALTER TABLE watches ADD COLUMN start_reserve REAL;
UPDATE watches SET start_reserve = baseline_reserve WHERE start_reserve IS NULL;
