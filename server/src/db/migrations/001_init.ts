// The schema of the Phase 1 design. The dimension of the embeddings comes
// from EMBEDDINGS_DIM, because the column of a vector has a fixed size.
export const migration001 = (embeddingDim: number): string => `
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE movies_enriched (
  tmdb_id            integer PRIMARY KEY,
  imdb_id            text,
  title              text NOT NULL,
  overview           text NOT NULL DEFAULT '',
  original_language  text,
  release_date       date,
  runtime_min        smallint,
  backdrop_path      text,
  genres             smallint[] NOT NULL DEFAULT '{}',
  keywords           text[] NOT NULL DEFAULT '{}',
  collection_id      integer,
  micro_tropes       text[] NOT NULL DEFAULT '{}',
  ratings            jsonb,
  divergence_score   real,
  post_credits       text NOT NULL DEFAULT 'unknown'
                     CHECK (post_credits IN ('none','mid','end','both','unknown')),
  pee_breaks         jsonb,
  search_tsv         tsvector,
  -- The names of the steps that failed at the last run.
  degraded           text[] NOT NULL DEFAULT '{}',
  enriched_at        timestamptz,
  pipeline_version   smallint NOT NULL DEFAULT 1
);
CREATE INDEX movies_enriched_tsv_idx ON movies_enriched USING gin (search_tsv);
CREATE INDEX movies_enriched_tropes_idx ON movies_enriched USING gin (micro_tropes);
CREATE INDEX movies_enriched_filter_idx ON movies_enriched (runtime_min, release_date);
CREATE INDEX movies_enriched_collection_idx ON movies_enriched (collection_id);

CREATE TABLE embeddings (
  tmdb_id     integer NOT NULL REFERENCES movies_enriched ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('plot','vibe','reviews')),
  model       text NOT NULL,
  embedding   vector(${embeddingDim}) NOT NULL,
  PRIMARY KEY (tmdb_id, kind, model)
);
CREATE INDEX embeddings_hnsw_idx ON embeddings USING hnsw (embedding vector_cosine_ops);

CREATE TABLE color_palettes (
  tmdb_id        integer PRIMARY KEY REFERENCES movies_enriched ON DELETE CASCADE,
  backdrop_path  text NOT NULL,
  swatches       jsonb NOT NULL,
  mood           text NOT NULL,
  mood_vector    vector(15) NOT NULL
);
CREATE INDEX color_palettes_mood_idx ON color_palettes (mood);

CREATE TABLE watch_availability (
  tmdb_id        integer NOT NULL REFERENCES movies_enriched ON DELETE CASCADE,
  region         char(2) NOT NULL,
  provider_id    integer NOT NULL,
  provider_name  text,
  offer          text NOT NULL CHECK (offer IN ('flatrate','rent','buy','free','ads')),
  -- A link of the provider to the title: for the web, and for each app.
  web_link       text,
  ios_link       text,
  android_link   text,
  source         text NOT NULL CHECK (source IN ('tmdb-justwatch','watchmode')),
  fetched_at     timestamptz NOT NULL,
  PRIMARY KEY (tmdb_id, region, provider_id, offer, source)
);

CREATE TABLE people (
  person_id     integer PRIMARY KEY,
  name          text NOT NULL,
  profile_path  text
);
CREATE TABLE companies (
  company_id  integer PRIMARY KEY,
  name        text NOT NULL
);
CREATE TABLE credits (
  tmdb_id    integer NOT NULL REFERENCES movies_enriched ON DELETE CASCADE,
  person_id  integer NOT NULL REFERENCES people,
  role       text NOT NULL CHECK (role IN ('director','dop','composer','editor','writer','cast')),
  billing    smallint,
  PRIMARY KEY (tmdb_id, person_id, role)
);
CREATE INDEX credits_person_idx ON credits (person_id);
CREATE TABLE movie_companies (
  tmdb_id     integer NOT NULL REFERENCES movies_enriched ON DELETE CASCADE,
  company_id  integer NOT NULL REFERENCES companies,
  PRIMARY KEY (tmdb_id, company_id)
);

CREATE TABLE recaps (
  collection_id   integer NOT NULL,
  before_tmdb_id  integer NOT NULL,
  locale          text NOT NULL,
  body            text NOT NULL,
  sources         jsonb NOT NULL,
  PRIMARY KEY (collection_id, before_tmdb_id, locale)
);
CREATE TABLE companion_chunks (
  id          bigserial PRIMARY KEY,
  tmdb_id     integer NOT NULL REFERENCES movies_enriched ON DELETE CASCADE,
  spoiler     boolean NOT NULL,
  source_url  text NOT NULL,
  body        text NOT NULL,
  embedding   vector(${embeddingDim}) NOT NULL
);
CREATE INDEX companion_chunks_hnsw_idx ON companion_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE consensus_rooms (
  room_id     text PRIMARY KEY,
  host_id     text NOT NULL,
  region      char(2) NOT NULL,
  city_id     text,
  providers   integer[] NOT NULL DEFAULT '{}',
  status      text NOT NULL CHECK (status IN ('lobby','voting','mediating','done','expired')),
  result      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE TABLE consensus_participants (
  room_id         text NOT NULL REFERENCES consensus_rooms ON DELETE CASCADE,
  participant_id  text NOT NULL,
  display_name    text NOT NULL,
  is_guest        boolean NOT NULL,
  chips           text[] NOT NULL DEFAULT '{}',
  ready           boolean NOT NULL DEFAULT false,
  PRIMARY KEY (room_id, participant_id)
);
CREATE TABLE consensus_votes (
  room_id         text NOT NULL REFERENCES consensus_rooms ON DELETE CASCADE,
  participant_id  text NOT NULL,
  tmdb_id         integer NOT NULL,
  verdict         smallint NOT NULL CHECK (verdict IN (-1, 1)),
  PRIMARY KEY (room_id, participant_id, tmdb_id)
);

CREATE TABLE principals (
  principal_id     text PRIMARY KEY,
  tmdb_account_id  text UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE push_tokens (
  principal_id  text NOT NULL REFERENCES principals ON DELETE CASCADE,
  platform      text NOT NULL,
  token         text NOT NULL,
  PRIMARY KEY (principal_id, token)
);
CREATE TABLE drop_alerts (
  principal_id  text NOT NULL REFERENCES principals ON DELETE CASCADE,
  tmdb_id       integer NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('theatre','ott')),
  region        char(2),
  city_id       text,
  providers     integer[],
  fired_at      timestamptz,
  PRIMARY KEY (principal_id, tmdb_id, kind)
);
CREATE TABLE llm_usage (
  id             bigserial PRIMARY KEY,
  at             timestamptz NOT NULL DEFAULT now(),
  feature        text NOT NULL,
  principal_id   text,
  model          text NOT NULL,
  input_tokens   integer NOT NULL,
  output_tokens  integer NOT NULL,
  cached_tokens  integer NOT NULL DEFAULT 0,
  latency_ms     integer NOT NULL,
  outcome        text NOT NULL
);
`;
