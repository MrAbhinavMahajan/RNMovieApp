import {z} from '@cinema/contracts';
import type {Ratings} from '@cinema/contracts';
import jpeg from 'jpeg-js';
import type {Adapters} from '../adapters/registry';
import {readJsonObject} from '../adapters/llm';
import type {TmdbDetails} from '../adapters/tmdb';
import type {Db} from '../db/db';
import * as repo from '../db/repo';
import {CreditRole, TOP_CAST, postCreditsOf, roleOfJob} from '../domain/credits';
import {classifyMood, extractSwatches, moodVector, samplePixels} from '../domain/palette';
import {divergenceScore} from '../domain/ratings';
import {TROPES_VERSION, TROPE_VOCABULARY, keepKnownTropes} from '../domain/tropes';
import type {Logger} from '../log';
import {runPatient} from '../resilience/patience';

// Raise this number when a step changes, so the pipeline runs again for the
// movies that an older version enriched.
// 2: the poster and the rating of TMDB, for the search results.
// 3: the texts of the companion, and the books, albums and games.
export const PIPELINE_VERSION = 3 + (TROPES_VERSION - 1);

export const RECAP_LOCALE = 'en';
const RECAP_MAX_WORDS = 120;

export interface PipelineDeps {
  db: Db;
  adapters: Adapters;
  regions: string[];
  log: Logger;
  now?: () => Date;
}

export interface EnrichResult {
  tmdbId: number;
  // 'skipped': this version of the pipeline has enriched the movie.
  outcome: 'enriched' | 'skipped';
  // The steps that failed. The movie page shows without their sections.
  degraded: string[];
}

const TROPES_SYSTEM =
  'You tag a movie with micro-tropes. Select 5 to 8 tags from `vocabulary` that fit the movie. ' +
  'Use tags of the vocabulary only. Answer with one JSON object and no other text: {"tropes": ["tag"]}.';

const RECAP_SYSTEM =
  'You write a recap of the earlier movies of a series, for a person who is about to watch the ' +
  `next one. Use only the facts in \`earlier\`. Write at most ${RECAP_MAX_WORDS} words in plain ` +
  'sentences. Say nothing about the movie in `next`. Answer with one JSON object and no other ' +
  'text: {"recap": "text"}.';

const OFFERS = ['flatrate', 'rent', 'buy', 'free', 'ads'] as const;

const year = (date: string | null): string => (date ? date.slice(0, 4) : '');

const peopleAndCredits = (details: TmdbDetails) => {
  const people = new Map<number, repo.PersonRow>();
  const credits = new Map<string, repo.CreditRow>();
  const add = (
    person: {id: number; name: string; profile_path: string | null},
    role: CreditRole,
    billing: number | null,
  ) => {
    people.set(person.id, {
      personId: person.id,
      name: person.name,
      profilePath: person.profile_path,
    });
    const key = `${person.id}/${role}`;
    if (!credits.has(key)) {
      credits.set(key, {personId: person.id, role, billing});
    }
  };
  details.credits.crew.forEach(member => {
    const role = roleOfJob(member.job);
    if (role) {
      add(member, role, null);
    }
  });
  [...details.credits.cast]
    .sort((a, b) => a.order - b.order)
    .slice(0, TOP_CAST)
    .forEach(member => add(member, 'cast', member.order));
  return {people: [...people.values()], credits: [...credits.values()]};
};

const tmdbAvailability = (details: TmdbDetails, regions: string[]): repo.AvailabilityRow[] =>
  regions.flatMap(region => {
    const entry = details['watch/providers'].results[region];
    if (!entry) {
      return [];
    }
    return OFFERS.flatMap(offer =>
      entry[offer].map(
        (provider): repo.AvailabilityRow => ({
          region,
          providerId: provider.provider_id,
          providerName: provider.provider_name ?? null,
          offer,
          // TMDB gives one page of JustWatch for the region, and no link to a title.
          webLink: entry.link,
          iosLink: null,
          androidLink: null,
          source: 'tmdb-justwatch',
        }),
      ),
    );
  });

const words = (text: string, max: number): string => text.split(/\s+/).slice(0, max).join(' ');

// Cuts a text in parts of `size` words at most. At most 4 parts.
const chunkWords = (text: string, size: number): string[] => {
  const all = text.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  for (let at = 0; at < all.length && parts.length < 4; at += size) {
    parts.push(all.slice(at, at + size).join(' '));
  }
  return parts;
};

const CURATE_SYSTEM =
  'From `candidates`, select at most two books, two albums and two games that share the feel of ' +
  'the movie. Use the names of the candidates only, as they are written. For each, write one ' +
  'reason of at most 14 words from the tropes and the overview of the movie. Answer with one ' +
  'JSON object and no other text: {"items": [{"kind": "book", "name": "text", "reason": "text"}]}.';

// Keeps the items of the model whose name and kind are in the candidates.
export const keepCurated = (
  items: unknown,
  candidates: {name: string; kind: 'book' | 'music' | 'game'}[],
): repo.CrossMedia[] => {
  const known = new Map(candidates.map(item => [`${item.kind}/${item.name}`, item]));
  const perKind: Record<string, number> = {};
  const kept: repo.CrossMedia[] = [];
  (Array.isArray(items) ? items : []).forEach(item => {
    const {kind, name, reason} = (item ?? {}) as {kind?: unknown; name?: unknown; reason?: unknown};
    const candidate = known.get(`${String(kind)}/${String(name)}`);
    if (!candidate || (perKind[candidate.kind] ?? 0) >= 2) {
      return;
    }
    known.delete(`${candidate.kind}/${candidate.name}`);
    perKind[candidate.kind] = (perKind[candidate.kind] ?? 0) + 1;
    const text = typeof reason === 'string' ? reason.replace(/\s+/g, ' ').trim() : '';
    kept.push({
      kind: candidate.kind,
      name: candidate.name,
      reason: text.length >= 3 && text.length <= 160 ? text : null,
    });
  });
  return kept;
};

// Enriches one movie. A failure of TMDB rejects: no page can show without
// it. A failure of a different step adds its name to `degraded`, and the
// other steps run.
export const enrichMovie = (
  deps: PipelineDeps,
  tmdbId: number,
  options: {force?: boolean} = {},
): Promise<EnrichResult> =>
  // The pipeline is a job in the background: it waits for the rate limits.
  runPatient(() => enrichOne(deps, tmdbId, options));

const enrichOne = async (
  deps: PipelineDeps,
  tmdbId: number,
  {force = false}: {force?: boolean} = {},
): Promise<EnrichResult> => {
  const {db, adapters, regions, log} = deps;
  const now = deps.now ?? (() => new Date());
  const before = await repo.getPipelineState(db, tmdbId);
  if (
    !force &&
    before?.enriched &&
    before.pipelineVersion === PIPELINE_VERSION &&
    before.degraded.length === 0
  ) {
    return {tmdbId, outcome: 'skipped', degraded: []};
  }

  const details = await adapters.tmdb.details(tmdbId);
  const keywords = details.keywords.keywords.map(keyword => keyword.name);
  const imdbId = details.imdb_id ?? details.external_ids?.imdb_id ?? null;
  const {people, credits} = peopleAndCredits(details);

  // Steps 1 and 2: the movie, the graph, and the providers of TMDB.
  await db.transaction(async tx => {
    await repo.upsertMovieBase(tx, {
      tmdbId,
      imdbId,
      title: details.title,
      overview: details.overview,
      originalLanguage: details.original_language,
      releaseDate: details.release_date,
      runtimeMin: details.runtime && details.runtime > 0 ? details.runtime : null,
      backdropPath: details.backdrop_path,
      posterPath: details.poster_path,
      voteAverage: details.vote_average ?? null,
      genres: details.genres.map(genre => genre.id),
      keywords,
      collectionId: details.belongs_to_collection?.id ?? null,
      postCredits: postCreditsOf(keywords),
    });
    await repo.replaceCredits(tx, tmdbId, people, credits);
    await repo.replaceCompanies(
      tx,
      tmdbId,
      details.production_companies.map(company => ({companyId: company.id, name: company.name})),
    );
    await repo.replaceAvailability(
      tx,
      tmdbId,
      'tmdb-justwatch',
      tmdbAvailability(details, regions),
      now(),
    );
  });

  const degraded: string[] = [];
  const step = async (name: string, run: () => Promise<void>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      degraded.push(name);
      log.warn('pipeline step failed', {tmdbId, step: name, error: String(error)});
    }
  };

  // Step 3: the ratings and the divergence score.
  let ratings: Ratings = {
    imdb: null,
    tomatometer: null,
    metascore: null,
    tmdb: details.vote_average ?? null,
  };
  await step('omdb', async () => {
    if (imdbId) {
      const omdb = await adapters.omdb.ratings(imdbId);
      ratings = {...ratings, ...(omdb ?? {})};
    }
  });
  await repo.setRatings(db, tmdbId, ratings, divergenceScore(ratings));

  // Step 4: the links of Watchmode.
  await step('watchmode', async () => {
    const sources = await adapters.watchmode.sources(tmdbId, regions);
    await repo.replaceAvailability(
      db,
      tmdbId,
      'watchmode',
      sources.map(source => ({
        region: source.region,
        providerId: source.sourceId,
        providerName: source.name,
        offer: source.offer,
        webLink: source.webUrl,
        iosLink: source.iosUrl,
        androidLink: source.androidUrl,
        source: 'watchmode',
      })),
      now(),
    );
  });

  // Step 5: the palette of the backdrop. No model runs here.
  const backdropPath = details.backdrop_path;
  if (backdropPath) {
    await step('palette', async () => {
      const image = jpeg.decode(await adapters.tmdb.backdrop(backdropPath), {
        useTArray: true,
        maxMemoryUsageInMB: 64,
      });
      const swatches = extractSwatches(samplePixels(image.data));
      await repo.setPalette(
        db,
        tmdbId,
        backdropPath,
        swatches,
        classifyMood(swatches),
        moodVector(swatches),
      );
    });
  }

  const ledger =
    (feature: string) =>
    async (result: {model: string; inputTokens: number; outputTokens: number; latencyMs: number}) =>
      repo.recordLlmUsage(db, {feature, principalId: null, outcome: 'ok', ...result});

  // Step 6: the micro-tropes. The tags that are not in the vocabulary go.
  // The tags of this version stay, so a new run for a different step that
  // failed does not pay for the model again.
  const keptTropes = !force && before?.pipelineVersion === PIPELINE_VERSION ? before.tropes : [];
  let tropes: string[] = keptTropes;
  await step('llm:tropes', async () => {
    if (keptTropes.length > 0) {
      return;
    }
    const result = await adapters.llm.complete({
      task: 'tropes',
      system: TROPES_SYSTEM,
      input: {
        title: details.title,
        overview: details.overview,
        genres: details.genres.map(genre => genre.name),
        keywords,
        vocabulary: TROPE_VOCABULARY,
      },
      maxTokens: 200,
    });
    await ledger('tropes')(result);
    const answer = z.object({tropes: z.unknown()}).parse(readJsonObject(result.text));
    tropes = keepKnownTropes(answer.tropes);
    await repo.setTropes(db, tmdbId, tropes);
  });

  // Step 7: the embeddings.
  await step('embeddings', async () => {
    const genres = details.genres.map(genre => genre.name).join(', ');
    const texts: {kind: 'plot' | 'vibe' | 'reviews'; text: string}[] = [
      {kind: 'plot', text: `${details.title}. ${details.overview}`},
      {
        kind: 'vibe',
        text: [tropes.join(', '), keywords.join(', '), genres].filter(Boolean).join('. '),
      },
    ];
    const reviews = details.reviews.results
      .slice(0, 3)
      .map(review => words(review.content, 250))
      .join('\n');
    if (reviews.trim() !== '') {
      texts.push({kind: 'reviews', text: reviews});
    }
    const usable = texts.filter(item => item.text.trim() !== '');
    const vectors = await adapters.embeddings.embed(usable.map(item => item.text));
    for (const [index, item] of usable.entries()) {
      await repo.upsertEmbedding(db, tmdbId, item.kind, adapters.embeddings.model, vectors[index]!);
    }
  });

  // Step 8: the recap of the earlier movies of the collection.
  const collectionId = details.belongs_to_collection?.id;
  const releaseDate = details.release_date;
  if (collectionId !== undefined && releaseDate) {
    await step('llm:recap', async () => {
      if (!force && (await repo.hasRecap(db, tmdbId, RECAP_LOCALE))) {
        return;
      }
      const collection = await adapters.tmdb.collection(collectionId);
      const earlier = collection.parts
        .filter(
          part =>
            part.id !== tmdbId && part.release_date !== null && part.release_date < releaseDate,
        )
        .sort((a, b) => (a.release_date as string).localeCompare(b.release_date as string));
      if (earlier.length === 0) {
        return;
      }
      const result = await adapters.llm.complete({
        task: 'recap',
        system: RECAP_SYSTEM,
        input: {
          next: {title: details.title},
          earlier: earlier.map(part => ({
            title: part.title,
            year: year(part.release_date),
            overview: part.overview,
          })),
        },
        maxTokens: 300,
      });
      await ledger('recap')(result);
      const answer = z.object({recap: z.string().min(1)}).parse(readJsonObject(result.text));
      await repo.upsertRecap(db, {
        collectionId,
        beforeTmdbId: tmdbId,
        locale: RECAP_LOCALE,
        // The model can go over the limit, so the server cuts the text.
        body: words(answer.recap.trim(), RECAP_MAX_WORDS),
        sources: earlier.map(part => `https://www.themoviedb.org/movie/${part.id}`),
      });
    });
  }

  // Step 9: the texts that the companion answers from. The overview has no
  // spoilers. A review can have them, so the pre-show mode never reads one.
  await step('companion', async () => {
    const movieUrl = `https://www.themoviedb.org/movie/${tmdbId}`;
    const chunks: repo.CompanionChunk[] = [];
    if (details.overview.trim() !== '') {
      chunks.push({
        spoiler: false,
        sourceUrl: movieUrl,
        label: 'TMDB overview',
        body: details.overview.trim(),
      });
    }
    details.reviews.results.slice(0, 3).forEach(review => {
      chunkWords(review.content, 110).forEach(body =>
        chunks.push({
          spoiler: true,
          sourceUrl: review.url ?? `${movieUrl}/reviews`,
          label: review.author ? `Review by ${review.author}` : 'Viewer review',
          body,
        }),
      );
    });
    const vectors = await adapters.embeddings.embed(chunks.map(chunk => chunk.body));
    await repo.replaceCompanionChunks(
      db,
      tmdbId,
      chunks.map((chunk, index) => ({...chunk, embedding: vectors[index]!})),
    );
  });

  // Step 10: the books, albums and games that share the feel of the movie.
  // TasteDive gives the names, and the model selects two of each kind with
  // one reason. With no model, the first two names show with no reason.
  await step('tastedive', async () => {
    const kinds = ['book', 'music', 'game'] as const;
    const found = await Promise.all(
      kinds.map(kind => adapters.tastedive.similar(details.title, kind, 5)),
    );
    const names = found.flat();
    if (names.length === 0) {
      await repo.setCrossMedia(db, tmdbId, []);
      return;
    }
    let curated: repo.CrossMedia[] | null = null;
    try {
      const result = await adapters.llm.complete({
        task: 'atmosphere_curate',
        system: CURATE_SYSTEM,
        input: {
          movie: {title: details.title, tropes, overview: details.overview},
          candidates: names,
        },
        maxTokens: 400,
      });
      await ledger('atmosphere')(result);
      curated = keepCurated((readJsonObject(result.text) as {items?: unknown}).items, names);
    } catch (error) {
      degraded.push('llm:atmosphere');
      log.warn('pipeline step failed', {tmdbId, step: 'llm:atmosphere', error: String(error)});
    }
    await repo.setCrossMedia(
      db,
      tmdbId,
      curated && curated.length > 0
        ? curated
        : kinds.flatMap((kind, index) =>
            found[index]!.slice(0, 2).map(item => ({kind, name: item.name, reason: null})),
          ),
    );
  });

  await repo.markEnriched(db, tmdbId, degraded, PIPELINE_VERSION, now());
  return {tmdbId, outcome: 'enriched', degraded};
};
