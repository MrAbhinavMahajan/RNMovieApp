import {APP_ORIGIN, APP_SCHEME} from '@shared/config';

export interface Video {
  key: string;
  site: string;
  type: string;
  official: boolean;
}

// An official trailer comes first. Only YouTube can play in the embedded player.
export const pickTrailerKey = (videos: Video[]): string | null => {
  const trailers = videos.filter(
    video => video.site === 'YouTube' && video.type === 'Trailer',
  );
  return (trailers.find(video => video.official) ?? trailers[0])?.key ?? null;
};

// Captions are on, and the video plays in the page and not in full screen.
export const trailerEmbedUrl = (key: string, locale: string): string =>
  `https://www.youtube.com/embed/${encodeURIComponent(
    key,
  )}?playsinline=1&cc_load_policy=1&rel=0&hl=${encodeURIComponent(locale)}`;

export const trailerWatchUrl = (key: string): string =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;

// YouTube refuses an embed that sends no referrer. A WebView that opens the
// embed URL directly sends none, so the player is a frame in a page that has
// the origin of the app.
export const trailerHtml = (key: string, locale: string): string =>
  [
    '<!DOCTYPE html><html><head>',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;height:100%;background:black}',
    'iframe{border:0;width:100%;height:100%}</style></head><body>',
    `<iframe src="${trailerEmbedUrl(key, locale)}"`,
    ' referrerpolicy="strict-origin-when-cross-origin"',
    ' allow="autoplay; encrypted-media; picture-in-picture; fullscreen"',
    ' allowfullscreen></iframe></body></html>',
  ].join('');

const EMBED_URL = /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//;
const YOUTUBE_URL = /^https:\/\/([a-z0-9-]+\.)*youtube\.com\//;

export type NavigationDecision = 'allow' | 'external' | 'block';

// The player shows only its own page and the embed. A different YouTube page,
// such as the one behind the logo, opens outside the app. Nothing else loads.
export const decideNavigation = (request: {
  url: string;
  isTopFrame?: boolean;
}): NavigationDecision => {
  if (
    request.isTopFrame === false ||
    request.url === 'about:blank' ||
    request.url.startsWith(APP_ORIGIN) ||
    EMBED_URL.test(request.url)
  ) {
    return 'allow';
  }
  return YOUTUBE_URL.test(request.url) ? 'external' : 'block';
};

// The app decodes the path, then each value. Thus the title is encoded twice.
export const shareUrl = (movieId: number, title: string): string =>
  `${APP_SCHEME}://MOVIE_DETAILS_SCREEN/${encodeURIComponent(
    `movieId=${movieId}&movieName=${encodeURIComponent(title)}`,
  )}`;

// A link for a person who does not have the app.
export const webUrl = (movieId: number): string =>
  `https://www.themoviedb.org/movie/${movieId}`;

const decode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const parseSharePayload = (
  payload: string,
): {movieId: number; title: string} | null => {
  const params: Record<string, string> = {};
  payload.split('&').forEach(pair => {
    const [key, ...value] = pair.split('=');
    params[key] = decode(value.join('='));
  });
  const movieId = Number(params.movieId);
  return Number.isInteger(movieId) && movieId > 0
    ? {movieId, title: params.movieName ?? ''}
    : null;
};
