// Fields for the rooms, the alerts, the atmosphere and the telemetry.
export const migration003 = (): string => `
ALTER TABLE consensus_rooms ADD COLUMN provider_names text[] NOT NULL DEFAULT '{}';
ALTER TABLE drop_alerts ADD COLUMN provider_names text[] NOT NULL DEFAULT '{}';
ALTER TABLE drop_alerts ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- The books, albums and games of a movie: [{kind, name, reason}].
ALTER TABLE movies_enriched ADD COLUMN cross_media jsonb;
ALTER TABLE companion_chunks ADD COLUMN label text NOT NULL DEFAULT '';
CREATE INDEX companion_chunks_movie_idx ON companion_chunks (tmdb_id);

CREATE TABLE app_events (
  id            bigserial PRIMARY KEY,
  at            timestamptz NOT NULL,
  principal_id  text,
  name          text NOT NULL,
  properties    jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX app_events_name_idx ON app_events (name, at);
`;
