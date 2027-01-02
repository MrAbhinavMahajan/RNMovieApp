import jpeg from 'jpeg-js';
import {HttpResponse, http} from 'msw';
import type {RequestHandler} from 'msw';
import {parseVibeRules} from '../../domain/vibeRules';
import {MOCK_EMBEDDINGS_BASE, hashEmbedding} from '../embeddings';
import {OMDB_BASE} from '../omdb';
import {TASTEDIVE_BASE} from '../tastedive';
import {TMDB_BASE, TMDB_IMAGE_BASE} from '../tmdb';
import {TRAKT_BASE} from '../trakt';
import {WATCHMODE_BASE} from '../watchmode';
import {
  COLLECTIONS,
  COMPANIES,
  FixtureMovie,
  MOVIES,
  NOW_PLAYING,
  PEOPLE,
  TRENDING,
  imdbIdOf,
  movieById,
} from './catalogue';

// The handlers that answer for a provider that has no key. Each answer has
// the shape of the real provider, so the adapter and its schema run as in
// production.

const person = (id: number) => ({id, name: PEOPLE[id] ?? `Person ${id}`, profile_path: null});

const listItem = (movie: FixtureMovie) => ({
  id: movie.id,
  title: movie.title,
  overview: movie.overview,
  poster_path: `/poster${movie.id}.jpg`,
  backdrop_path: `/backdrop${movie.id}.jpg`,
  release_date: movie.releaseDate,
  vote_average: movie.scores.tmdb,
  genre_ids: movie.genres.map(([id]) => id),
});

const page = (movies: FixtureMovie[]) => ({
  page: 1,
  total_pages: 1,
  total_results: movies.length,
  results: movies.map(listItem),
});

const byIds = (ids: number[]): FixtureMovie[] =>
  ids.map(movieById).filter((movie): movie is FixtureMovie => movie !== undefined);

const details = (movie: FixtureMovie) => ({
  ...listItem(movie),
  runtime: movie.runtime,
  original_language: movie.language,
  imdb_id: imdbIdOf(movie),
  vote_count: 1200,
  genres: movie.genres.map(([id, name]) => ({id, name})),
  belongs_to_collection:
    movie.collectionId === null
      ? null
      : {id: movie.collectionId, name: COLLECTIONS[movie.collectionId] ?? ''},
  production_companies: [{id: movie.company, name: COMPANIES[movie.company] ?? ''}],
  credits: {
    cast: movie.cast.map((id, order) => ({...person(id), order})),
    crew: [
      {...person(movie.director), job: 'Director'},
      {...person(movie.dop), job: 'Director of Photography'},
      {...person(movie.composer), job: 'Original Music Composer'},
      {...person(movie.editor), job: 'Editor'},
      {...person(movie.director), job: 'Screenplay'},
    ],
  },
  keywords: {keywords: movie.keywords.map((name, index) => ({id: index + 1, name}))},
  reviews: {
    results: [
      {
        id: `r${movie.id}`,
        author: 'fixture',
        url: `https://www.themoviedb.org/review/r${movie.id}`,
        content: `A review of ${movie.title}. In the end, ${movie.ending}`,
      },
    ],
  },
  'watch/providers': {
    results: {
      IN: {
        link: `https://www.themoviedb.org/movie/${movie.id}/watch?locale=IN`,
        flatrate: movie.providers
          .filter(provider => provider.offer === 'flatrate')
          .map(provider => ({provider_id: provider.id, provider_name: provider.name})),
        rent: movie.providers
          .filter(provider => provider.offer === 'rent')
          .map(provider => ({provider_id: provider.id, provider_name: provider.name})),
      },
    },
  },
  external_ids: {imdb_id: imdbIdOf(movie)},
});

const notFound = () =>
  HttpResponse.json({success: false, status_code: 34, status_message: 'Not found'}, {status: 404});

// A small JPEG with one band for each color of the movie.
const backdropJpeg = (movie: FixtureMovie): Uint8Array => {
  const width = 64;
  const height = 36;
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = movie.colors[Math.floor((x / width) * movie.colors.length)] ?? [0, 0, 0];
      const at = (y * width + x) * 4;
      data[at] = color[0];
      data[at + 1] = color[1];
      data[at + 2] = color[2];
      data[at + 3] = 255;
    }
  }
  return new Uint8Array(jpeg.encode({data, width, height}, 92).data);
};

export const tmdbHandlers = (): RequestHandler[] => [
  http.get(`${TMDB_BASE}/3/trending/movie/day`, () => HttpResponse.json(page(byIds(TRENDING)))),
  http.get(`${TMDB_BASE}/3/movie/now_playing`, () => HttpResponse.json(page(byIds(NOW_PLAYING)))),
  http.get(`${TMDB_BASE}/3/movie/upcoming`, () => HttpResponse.json(page(byIds(NOW_PLAYING)))),
  http.get(`${TMDB_BASE}/3/movie/top_rated`, () => HttpResponse.json(page(MOVIES))),
  http.get(`${TMDB_BASE}/3/movie/popular`, () => HttpResponse.json(page(MOVIES))),
  http.get(`${TMDB_BASE}/3/discover/movie`, () => HttpResponse.json(page(MOVIES))),
  http.get(`${TMDB_BASE}/3/search/movie`, ({request}) => {
    const query = (new URL(request.url).searchParams.get('query') ?? '').toLowerCase();
    return HttpResponse.json(
      page(MOVIES.filter(movie => movie.title.toLowerCase().includes(query))),
    );
  }),
  http.get(`${TMDB_BASE}/3/genre/movie/list`, () => {
    const genres = new Map<number, string>();
    MOVIES.forEach(movie => movie.genres.forEach(([id, name]) => genres.set(id, name)));
    return HttpResponse.json({genres: [...genres].map(([id, name]) => ({id, name}))});
  }),
  http.get(`${TMDB_BASE}/3/account`, ({request}) =>
    // The fixture accepts each user token but an empty one and 'invalid'.
    /^Bearer (?!invalid$).+/.test(request.headers.get('authorization') ?? '')
      ? HttpResponse.json({id: 42, username: 'fixture-user'})
      : HttpResponse.json({success: false, status_code: 3}, {status: 401}),
  ),
  http.get(`${TMDB_BASE}/3/collection/:id`, ({params}) => {
    const id = Number(params.id);
    const parts = MOVIES.filter(movie => movie.collectionId === id);
    return parts.length === 0
      ? notFound()
      : HttpResponse.json({id, name: COLLECTIONS[id] ?? '', parts: parts.map(listItem)});
  }),
  http.get(`${TMDB_BASE}/3/movie/:id/similar`, ({params}) =>
    HttpResponse.json(page(MOVIES.filter(movie => movie.id !== Number(params.id)).slice(0, 4))),
  ),
  http.get(`${TMDB_BASE}/3/movie/:id/videos`, ({params}) =>
    HttpResponse.json({id: Number(params.id), results: []}),
  ),
  http.get(`${TMDB_BASE}/3/movie/:id/reviews`, ({params}) => {
    const movie = movieById(Number(params.id));
    return movie
      ? HttpResponse.json({page: 1, total_pages: 1, results: details(movie).reviews.results})
      : notFound();
  }),
  http.get(`${TMDB_BASE}/3/movie/:id`, ({params}) => {
    const movie = movieById(Number(params.id));
    return movie ? HttpResponse.json(details(movie)) : notFound();
  }),
  http.get(`${TMDB_IMAGE_BASE}/t/p/:size/:file`, ({params}) => {
    const movie = movieById(Number(String(params.file).replace(/\D/g, '')));
    return movie
      ? new HttpResponse(backdropJpeg(movie), {headers: {'content-type': 'image/jpeg'}})
      : new HttpResponse(null, {status: 404});
  }),
];

export const omdbHandlers = (): RequestHandler[] => [
  http.get(`${OMDB_BASE}/`, ({request}) => {
    const imdbId = new URL(request.url).searchParams.get('i');
    const movie = MOVIES.find(item => imdbIdOf(item) === imdbId);
    if (!movie) {
      return HttpResponse.json({Response: 'False', Error: 'Incorrect IMDb ID.'});
    }
    return HttpResponse.json({
      Response: 'True',
      Title: movie.title,
      imdbRating: movie.scores.imdb,
      Metascore: movie.scores.metascore,
      Ratings: [
        {Source: 'Internet Movie Database', Value: `${movie.scores.imdb}/10`},
        {Source: 'Rotten Tomatoes', Value: movie.scores.tomatometer},
        {Source: 'Metacritic', Value: `${movie.scores.metascore}/100`},
      ],
    });
  }),
];

export const watchmodeHandlers = (): RequestHandler[] => [
  http.get(`${WATCHMODE_BASE}/v1/title/:title/sources/`, ({params}) => {
    const movie = movieById(Number(String(params.title).replace('movie-', '')));
    if (!movie) {
      return HttpResponse.json({success: false, statusCode: 404}, {status: 404});
    }
    return HttpResponse.json(
      movie.providers.map(provider => ({
        source_id: provider.id,
        name: provider.name,
        type: provider.offer === 'flatrate' ? 'sub' : 'rent',
        region: 'IN',
        web_url: `https://watch.fixture.invalid/${provider.id}/${movie.id}`,
        ios_url: `fixture-app-${provider.id}://title/${movie.id}`,
        android_url: `fixture-app-${provider.id}://title/${movie.id}`,
      })),
    );
  }),
];

export const traktHandlers = (): RequestHandler[] => [
  http.post(`${TRAKT_BASE}/oauth/token`, () =>
    HttpResponse.json({
      access_token: 'fixture-access',
      refresh_token: 'fixture-refresh',
      expires_in: 7776000,
      token_type: 'bearer',
    }),
  ),
  http.get(`${TRAKT_BASE}/sync/watched/movies`, () =>
    HttpResponse.json(
      [9001, 9002, 9004, 9006].map(tmdb => ({plays: 1, movie: {title: '', ids: {tmdb}}})),
    ),
  ),
  http.get(`${TRAKT_BASE}/sync/ratings/movies`, () =>
    HttpResponse.json([
      {rating: 9, movie: {ids: {tmdb: 9004}}},
      {rating: 8, movie: {ids: {tmdb: 9001}}},
    ]),
  ),
];

export const tastediveHandlers = (): RequestHandler[] => [
  http.get(`${TASTEDIVE_BASE}/api/similar`, ({request}) => {
    const url = new URL(request.url);
    const type = url.searchParams.get('type') ?? 'book';
    const limit = Number(url.searchParams.get('limit') ?? 5);
    const title = (url.searchParams.get('q') ?? '').replace(/^movie:/, '');
    return HttpResponse.json({
      similar: {
        info: [{name: title, type: 'movie'}],
        results: Array.from({length: Math.min(limit, 3)}, (_, index) => ({
          name: `Fixture ${type} ${index + 1} for ${title}`,
          type,
        })),
      },
    });
  }),
];

// Which micro-tropes the fixture model gives for a word in the text.
const TROPE_RULES: [RegExp, string[]][] = [
  [/\brain\b|monsoon/, ['rain-soaked']],
  [/monsoon/, ['monsoon']],
  [/hotel|locked|lighthouse/, ['one-location', 'claustrophobic']],
  [/locked room/, ['locked-room-mystery']],
  [/synth/, ['synth-score']],
  [/one night/, ['real-time']],
  [/sisters|family/, ['family-drama']],
  [/grief/, ['grief', 'melancholic']],
  [/isolation|lighthouse/, ['dread-building']],
  [/\btrain\b/, ['train-journey']],
  [/music|band/, ['music-driven', 'feel-good']],
  [/conspiracy|corruption/, ['conspiracy']],
  [/last job|retirement/, ['last-job']],
  [/hidden city|\bmaps?\b/, ['grounded-sci-fi', 'dreamlike']],
  [/\bsea\b|harbor/, ['coastal']],
];

const firstSentence = (text: string): string => text.split(/(?<=\.)\s/)[0] ?? text;

const llmAnswer = (task: string, input: Record<string, unknown>): unknown => {
  if (task === 'tropes') {
    const text = JSON.stringify([input.overview, input.keywords, input.genres]).toLowerCase();
    const tropes = TROPE_RULES.filter(([pattern]) => pattern.test(text)).flatMap(
      ([, tags]) => tags,
    );
    // One tag that is not in the vocabulary, as a real model can give.
    return {tropes: [...new Set(tropes.length ? tropes : ['slow-burn']), 'not-a-trope']};
  }
  if (task === 'recap') {
    const earlier = Array.isArray(input.earlier)
      ? (input.earlier as Record<string, unknown>[])
      : [];
    return {
      recap: earlier
        .map(
          part =>
            `${String(part.title)} (${String(part.year)}): ${firstSentence(String(part.overview))}`,
        )
        .join(' '),
    };
  }
  if (task === 'vibe_parse') {
    // The fixture model reads a query as the rules of the server read it.
    const parsed = parseVibeRules(String(input.query ?? ''), String(input.defaultRegion ?? 'IN'));
    return {...parsed.filters, semanticText: parsed.semanticText, tropes: parsed.tropes};
  }
  if (task === 'room_rationale') {
    const picks = Array.isArray(input.picks) ? (input.picks as Record<string, unknown>[]) : [];
    return {
      rationales: picks.map(pick => ({
        tmdbId: pick.tmdbId,
        sentence: `${String(pick.title)} suits this group and is ${String(pick.where)}.`,
      })),
    };
  }
  if (task === 'companion_answer') {
    // The fixture model answers with the sentence of each text that shares
    // the most words with the question.
    const chunks = Array.isArray(input.chunks) ? (input.chunks as Record<string, unknown>[]) : [];
    const asked = new Set(
      String(input.question ?? '')
        .toLowerCase()
        .match(/[a-z]{3,}/g) ?? [],
    );
    const best = (text: string): string =>
      text
        .split(/(?<=[.!?])\s+/)
        .map(sentence => ({
          sentence,
          shared: (sentence.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(word => asked.has(word))
            .length,
        }))
        .sort((x, y) => y.shared - x.shared)[0]!.sentence;
    return {
      sentences: chunks
        .slice(0, 2)
        .map(chunk => ({text: best(String(chunk.text)), cites: [chunk.id]})),
    };
  }
  if (task === 'atmosphere_curate') {
    const candidates = Array.isArray(input.candidates)
      ? (input.candidates as Record<string, unknown>[])
      : [];
    return {
      items: [
        ...candidates.map(item => ({
          kind: item.kind,
          name: item.name,
          reason: 'Shares the mood of the movie.',
        })),
        // A name that TasteDive did not give, as a real model can invent.
        {kind: 'book', name: 'An Invented Book', reason: 'Not in the candidates.'},
      ],
    };
  }
  return {text: 'fixture'};
};

export const llmHandlers = (baseUrl: string): RequestHandler[] => [
  http.post(`${baseUrl}/v1/messages`, async ({request}) => {
    const body = (await request.json()) as {
      model?: string;
      tools?: {name: string}[];
      messages?: {content?: string}[];
      system?: string;
    };
    const content = body.messages?.[0]?.content ?? '{}';
    let message: {task?: string; input?: Record<string, unknown>} = {};
    try {
      message = JSON.parse(content);
    } catch {
      // The fixture answers a message that is not JSON with the default.
    }
    const answer = llmAnswer(message.task ?? '', message.input ?? {});
    const text = JSON.stringify(answer);
    const tool = body.tools?.[0];
    return HttpResponse.json({
      id: 'msg_fixture',
      type: 'message',
      role: 'assistant',
      model: body.model ?? 'fixture',
      content: tool
        ? [{type: 'tool_use', id: 'toolu_fixture', name: tool.name, input: answer}]
        : [{type: 'text', text}],
      stop_reason: tool ? 'tool_use' : 'end_turn',
      usage: {
        input_tokens: Math.ceil((content.length + (body.system?.length ?? 0)) / 4),
        output_tokens: Math.ceil(text.length / 4),
      },
    });
  }),
];

export const embeddingsHandlers = (baseUrl: string = MOCK_EMBEDDINGS_BASE): RequestHandler[] => [
  http.post(`${baseUrl}/embeddings`, async ({request}) => {
    const body = (await request.json()) as {input?: string[]; dimensions?: number; model?: string};
    const dimension = body.dimensions ?? 1024;
    return HttpResponse.json({
      object: 'list',
      model: body.model ?? 'mock-hash-v1',
      data: (body.input ?? []).map((text, index) => ({
        object: 'embedding',
        index,
        embedding: hashEmbedding(text, dimension),
      })),
    });
  }),
];
