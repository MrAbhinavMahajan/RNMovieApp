// A small catalogue of invented movies for development with no API keys.
// The titles, the people and the scores are not real.

export interface FixtureMovie {
  id: number;
  title: string;
  overview: string;
  // What a review says about the end: a spoiler.
  ending: string;
  runtime: number;
  releaseDate: string;
  language: string;
  genres: [number, string][];
  collectionId: number | null;
  keywords: string[];
  // person ids by role
  director: number;
  dop: number;
  composer: number;
  editor: number;
  cast: number[];
  company: number;
  // The colors of the generated backdrop, as RGB.
  colors: [number, number, number][];
  scores: {imdb: string; metascore: string; tomatometer: string; tmdb: number};
  providers: {id: number; name: string; offer: 'flatrate' | 'rent'}[];
}

export const PEOPLE: Record<number, string> = {
  501: 'Asha Verane',
  502: 'Tomas Okoro',
  503: 'Lin Baptiste',
  511: 'Mira Solberg',
  512: 'Dev Kaplan',
  521: 'Ines Morrow',
  522: 'Kofi Lindqvist',
  531: 'Sana Whitlock',
  532: 'Rafael Odum',
  541: 'Nadia Ferro',
  542: 'Jonas Achebe',
  543: 'Priya Castellan',
  544: 'Theo Nakamura',
  545: 'Elif Varga',
  546: 'Marcus Oyelaran',
};

export const COMPANIES: Record<number, string> = {
  801: 'Lantern Street Pictures',
  802: 'Northlight Films',
};

export const COLLECTIONS: Record<number, string> = {7001: 'The Meridian Collection'};

const GENRES = {
  mystery: [9648, 'Mystery'],
  thriller: [53, 'Thriller'],
  scifi: [878, 'Science Fiction'],
  drama: [18, 'Drama'],
  comedy: [35, 'Comedy'],
  romance: [10749, 'Romance'],
  adventure: [12, 'Adventure'],
  horror: [27, 'Horror'],
} satisfies Record<string, [number, string]>;

const NETFLIX = {id: 8, name: 'Netflix', offer: 'flatrate'} as const;
const PRIME = {id: 119, name: 'Amazon Prime Video', offer: 'flatrate'} as const;
const RENT = {id: 2, name: 'Apple TV', offer: 'rent'} as const;

export const MOVIES: FixtureMovie[] = [
  {
    id: 9001,
    ending: 'the cartographer burns the map and stays in the city.',
    title: 'Meridian',
    runtime: 112,
    releaseDate: '2019-10-18',
    language: 'en',
    overview:
      'A cartographer finds a city that no map shows, and a rule that no one can leave it at night.',
    genres: [GENRES.scifi, GENRES.mystery],
    collectionId: 7001,
    keywords: ['hidden city', 'cartographer', 'aftercreditsstinger'],
    director: 501,
    dop: 511,
    composer: 521,
    editor: 531,
    cast: [541, 542, 543],
    company: 801,
    colors: [
      [18, 22, 48],
      [230, 40, 160],
      [30, 200, 220],
      [10, 10, 20],
    ],
    scores: {imdb: '7.6', metascore: '81', tomatometer: '90%', tmdb: 7.4},
    providers: [NETFLIX, RENT],
  },
  {
    id: 9002,
    ending: 'the sea takes the city, and the cartographer lets it go.',
    title: 'Meridian: Low Tide',
    runtime: 124,
    releaseDate: '2022-11-04',
    language: 'en',
    overview:
      'The city starts to move toward the sea, and the cartographer must find who steers it.',
    genres: [GENRES.scifi, GENRES.thriller],
    collectionId: 7001,
    keywords: ['hidden city', 'sea', 'duringcreditsstinger', 'aftercreditsstinger'],
    director: 501,
    dop: 511,
    composer: 521,
    editor: 532,
    cast: [541, 542, 544],
    company: 801,
    colors: [
      [12, 40, 60],
      [20, 120, 140],
      [240, 150, 60],
      [8, 16, 24],
    ],
    scores: {imdb: '7.1', metascore: '68', tomatometer: '74%', tmdb: 7.0},
    providers: [NETFLIX],
  },
  {
    id: 9003,
    ending: 'the last map turns out to be a drawing by a child.',
    title: 'Meridian: The Last Map',
    runtime: 131,
    releaseDate: '2025-12-12',
    language: 'en',
    overview: 'With the city gone from every record, one map is left, and three people want it.',
    genres: [GENRES.scifi, GENRES.adventure],
    collectionId: 7001,
    keywords: ['hidden city', 'map', 'final chapter'],
    director: 502,
    dop: 511,
    composer: 521,
    editor: 532,
    cast: [541, 544, 545],
    company: 801,
    colors: [
      [200, 160, 90],
      [240, 200, 120],
      [120, 80, 40],
      [250, 230, 190],
    ],
    scores: {imdb: '6.4', metascore: '77', tomatometer: '85%', tmdb: 6.6},
    providers: [],
  },
  {
    id: 9004,
    ending: 'the guest who is not on the list is the night clerk.',
    title: 'Rainlight',
    runtime: 94,
    releaseDate: '2024-07-19',
    language: 'en',
    overview:
      'In one night of rain, a night clerk and a stranger search a locked hotel for a guest who is not on the list.',
    genres: [GENRES.mystery, GENRES.thriller],
    collectionId: null,
    keywords: ['rain', 'hotel', 'one night', 'synthesizer score', 'locked room'],
    director: 503,
    dop: 512,
    composer: 522,
    editor: 531,
    cast: [543, 546],
    company: 802,
    colors: [
      [14, 16, 30],
      [200, 30, 120],
      [40, 60, 200],
      [6, 6, 12],
    ],
    scores: {imdb: '7.3', metascore: '84', tomatometer: '93%', tmdb: 7.2},
    providers: [PRIME],
  },
  {
    id: 9005,
    ending: 'the sisters send the letters of their mother.',
    title: 'The Quiet Orchard',
    runtime: 104,
    releaseDate: '2023-03-10',
    language: 'en',
    overview:
      'Two sisters go back to the family orchard for one harvest and find the letters that their mother did not send.',
    genres: [GENRES.drama],
    collectionId: null,
    keywords: ['sisters', 'orchard', 'family secrets', 'grief'],
    director: 502,
    dop: 512,
    composer: 522,
    editor: 531,
    cast: [543, 545],
    company: 802,
    colors: [
      [236, 214, 196],
      [244, 190, 170],
      [220, 200, 160],
      [250, 240, 228],
    ],
    scores: {imdb: '7.9', metascore: '88', tomatometer: '96%', tmdb: 7.8},
    providers: [PRIME, RENT],
  },
  {
    id: 9006,
    ending: 'the signal comes from the lighthouse keeper of the future.',
    title: 'Salt and Static',
    runtime: 99,
    releaseDate: '2021-09-03',
    language: 'en',
    overview: 'A lighthouse keeper hears a radio signal from a ship that sank forty years ago.',
    genres: [GENRES.horror, GENRES.mystery],
    collectionId: null,
    keywords: ['lighthouse', 'radio', 'isolation', 'black and white'],
    director: 503,
    dop: 511,
    composer: 521,
    editor: 532,
    cast: [542, 546],
    company: 802,
    colors: [
      [30, 30, 30],
      [90, 90, 90],
      [160, 160, 160],
      [220, 220, 220],
    ],
    scores: {imdb: '6.8', metascore: '79', tomatometer: '88%', tmdb: 6.7},
    providers: [RENT],
  },
  {
    id: 9007,
    ending: 'the band stays in the town for one more monsoon.',
    title: 'Second Monsoon',
    runtime: 128,
    releaseDate: '2026-12-18',
    language: 'hi',
    overview:
      'A wedding band on its last tour takes a wrong train and plays for a town that the rain cut off.',
    genres: [GENRES.comedy, GENRES.romance],
    collectionId: null,
    keywords: ['monsoon', 'wedding band', 'train', 'music'],
    director: 502,
    dop: 512,
    composer: 522,
    editor: 531,
    cast: [544, 545, 546],
    company: 801,
    colors: [
      [230, 120, 30],
      [250, 190, 40],
      [200, 60, 40],
      [40, 120, 110],
    ],
    scores: {imdb: '7.4', metascore: '66', tomatometer: '71%', tmdb: 7.5},
    providers: [],
  },
  {
    id: 9008,
    ending: 'the crate is empty, and the officer keeps the job.',
    title: 'Glass Harbor',
    runtime: 117,
    releaseDate: '2026-11-27',
    language: 'en',
    overview:
      'A customs officer with one week to retirement finds that every ship in her harbor carries the same crate.',
    genres: [GENRES.thriller, GENRES.drama],
    collectionId: null,
    keywords: ['harbor', 'corruption', 'last job', 'conspiracy'],
    director: 501,
    dop: 512,
    composer: 521,
    editor: 532,
    cast: [541, 546],
    company: 802,
    colors: [
      [60, 80, 100],
      [90, 110, 130],
      [40, 56, 72],
      [150, 165, 180],
    ],
    scores: {imdb: '7.0', metascore: '72', tomatometer: '80%', tmdb: 6.9},
    providers: [],
  },
];

export const movieById = (id: number): FixtureMovie | undefined =>
  MOVIES.find(movie => movie.id === id);

export const imdbIdOf = (movie: FixtureMovie): string => `tt${String(movie.id).padStart(7, '0')}`;

// The movies that the lists of the fixture return.
export const NOW_PLAYING = [9007, 9008, 9003];
export const TRENDING = MOVIES.map(movie => movie.id);
