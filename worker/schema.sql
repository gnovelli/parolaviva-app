-- Contatori anonimi aggregati (equivalente della collection Mongo metrics_daily).
CREATE TABLE IF NOT EXISTS metrics_daily (
  day    TEXT    NOT NULL,           -- YYYY-MM-DD (UTC)
  type   TEXT    NOT NULL,
  target TEXT    NOT NULL,
  count  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (day, type, target)
);
CREATE INDEX IF NOT EXISTS idx_metrics_daily_day ON metrics_daily (day);
