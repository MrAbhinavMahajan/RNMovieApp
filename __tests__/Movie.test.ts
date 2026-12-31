import {
  genreNames,
  imageUrl,
  listSource,
  nextPageParam,
  toGenres,
  toMovie,
  toPage,
} from '../src/entities/movie';
import {searchSource} from '../src/features/discovery/model/lists';
import {
  fetchContains,
  setMembership,
  toAccountStates,
  withoutMovie,
} from '../src/features/library/api/libraryApi';
import {toAccount} from '../src/features/profile/api/accountApi';
import {displayName} from '../src/features/profile/model/account';
import {
  toMovieDetails,
  toReview,
  toVideos,
} from '../src/features/trailers/api/detailsApi';
import {
  decideNavigation,
  parseSharePayload,
  pickTrailerKey,
  shareUrl,
  trailerHtml,
  trailerWatchUrl,
  webUrl,
} from '../src/features/trailers/model/trailer';
import {request} from '../src/shared/lib/http';
import {movieDto, pageDto} from '../test-support/render';

jest.mock('../src/shared/lib/http', () => ({request: jest.fn()}));

const requestMock = request as jest.Mock;
const signal = new AbortController().signal;

beforeEach(() => jest.clearAllMocks());

describe('movie mappers', () => {
  test('map a movie response to the domain', () => {
    expect(toMovie(movieDto(7, 'Seven'))).toEqual({
      id: 7,
      title: 'Seven',
      overview: 'Overview 7',
      posterPath: '/poster7.jpg',
      backdropPath: '/backdrop7.jpg',
      releaseDate: '2026-01-02',
      rating: 7.5,
      genreIds: [1],
    });
  });

  test('use safe defaults for fields that are not there', () => {
    expect(toMovie({id: 7, poster_path: null})).toEqual({
      id: 7,
      title: '',
      overview: '',
      posterPath: null,
      backdropPath: null,
      releaseDate: null,
      rating: 0,
      genreIds: [],
    });
  });

  test.each([null, {}, {id: '7'}])('reject the movie %p', dto => {
    expect(() => toMovie(dto)).toThrow('Invalid movie response');
  });

  test('map a page and reject a response without results', () => {
    expect(toPage(pageDto([movieDto(1)], 2, 5), toMovie)).toMatchObject({
      page: 2,
      totalPages: 5,
      items: [{id: 1}],
    });
    expect(() => toPage({page: 1}, toMovie)).toThrow('Invalid page response');
  });

  test('leave out an item that is not valid and keep the page', () => {
    expect(
      toPage(pageDto([movieDto(1), {id: 'bad'}, movieDto(2)]), toMovie).items,
    ).toMatchObject([{id: 1}, {id: 2}]);
  });

  test('only the recommended list is specific to the account', () => {
    expect(listSource('popular', 'acc')).toEqual({
      kind: 'list',
      listId: 'popular',
    });
    expect(listSource('recommended', 'acc')).toEqual({
      kind: 'list',
      listId: 'recommended',
      accountId: 'acc',
    });
  });

  test('stop paging at the last page', () => {
    expect(nextPageParam({page: 1, totalPages: 3, items: []})).toBe(2);
    expect(nextPageParam({page: 3, totalPages: 3, items: []})).toBeUndefined();
  });

  test('show the genre names that are known', () => {
    const genres = toGenres({
      genres: [
        {id: 1, name: 'Drama'},
        {id: 2, name: 'Crime'},
      ],
    });

    expect(genreNames([2, 9, 1], genres)).toBe('Crime | Drama');
  });

  test('build a sized image URL', () => {
    expect(imageUrl('/a.jpg', 'w342')).toBe(
      'https://image.tmdb.org/t/p/w342/a.jpg',
    );
    expect(imageUrl(null, 'w342')).toBeNull();
  });
});

describe('discovery', () => {
  test('an empty search shows the popular movies', () => {
    expect(searchSource('  ')).toEqual({kind: 'list', listId: 'popular'});
    expect(searchSource(' dune ')).toEqual({kind: 'search', query: 'dune'});
  });
});

describe('trailers', () => {
  const video = (key: string, overrides = {}) => ({
    key,
    site: 'YouTube',
    type: 'Trailer',
    official: false,
    ...overrides,
  });

  test('prefer the official YouTube trailer', () => {
    const videos = toVideos({
      results: [
        video('clip', {type: 'Clip', official: true}),
        video('vimeo', {site: 'Vimeo', official: true}),
        video('fan'),
        video('official', {official: true}),
      ],
    });

    expect(pickTrailerKey(videos)).toBe('official');
    expect(pickTrailerKey(videos.slice(0, 3))).toBe('fan');
    expect(pickTrailerKey(videos.slice(0, 2))).toBeNull();
  });

  test('the player shows only its page and the embed', () => {
    const decide = (url: string, isTopFrame?: boolean) =>
      decideNavigation({url, isTopFrame});

    expect(decide('https://com.rnmovieappv2/')).toBe('allow');
    expect(decide('https://www.youtube.com/embed/abc?hl=en')).toBe('allow');
    expect(decide('https://example.com/', false)).toBe('allow');
    expect(decide('https://www.youtube.com/watch?v=abc')).toBe('external');
    expect(decide('https://example.com/')).toBe('block');
    expect(decide('https://youtube.com.example.com/')).toBe('block');
  });

  test('the player page sends a referrer and asks for captions', () => {
    const html = trailerHtml('a"b', 'en-US');

    expect(html).toContain(
      'src="https://www.youtube.com/embed/a%22b?playsinline=1&cc_load_policy=1&rel=0&hl=en-US"',
    );
    expect(html).toContain('referrerpolicy="strict-origin-when-cross-origin"');
    expect(trailerWatchUrl('abc')).toBe('https://www.youtube.com/watch?v=abc');
  });

  test('a shared link keeps a title with special characters', () => {
    const payload = decodeURIComponent(
      shareUrl(5, 'Tom & Jerry = 100%').split('MOVIE_DETAILS_SCREEN/')[1],
    );

    expect(parseSharePayload(payload)).toEqual({
      movieId: 5,
      title: 'Tom & Jerry = 100%',
    });
  });

  test('a link from an older version opens, and a bad link does not', () => {
    expect(parseSharePayload('movieId=5&movieName=Rocky 100%')).toEqual({
      movieId: 5,
      title: 'Rocky 100%',
    });
    expect(parseSharePayload('movieName=Rocky')).toBeNull();
  });

  test('the web link works without the app', () => {
    expect(webUrl(5)).toBe('https://www.themoviedb.org/movie/5');
  });

  test('map details and reviews', () => {
    expect(
      toMovieDetails({title: 'T', overview: 'O', genres: [{id: 1, name: 'G'}]}),
    ).toEqual({title: 'T', overview: 'O', genres: ['G']});
    expect(toReview({id: 'r1', author: 'A', content: 'C'})).toEqual({
      id: 'r1',
      author: 'A',
      content: 'C',
    });
    expect(() => toReview({id: 1})).toThrow('Invalid review response');
  });
});

describe('library', () => {
  test('reads pages until it finds the movie', async () => {
    requestMock
      .mockResolvedValueOnce(pageDto([movieDto(1)], 1, 3))
      .mockResolvedValueOnce(pageDto([movieDto(2)], 2, 3));

    await expect(fetchContains('favorites', 'acc', 2, signal)).resolves.toBe(
      true,
    );
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  test('stops at the last page when the movie is not in the list', async () => {
    requestMock
      .mockResolvedValueOnce(pageDto([movieDto(1)], 1, 2))
      .mockResolvedValueOnce(pageDto([movieDto(2)], 2, 2));

    await expect(fetchContains('watchlist', 'acc', 9, signal)).resolves.toBe(
      false,
    );
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  test('sends the request for each kind of list', () => {
    requestMock.mockResolvedValue({});

    setMembership('favorites', 'acc', 5, true);
    setMembership('watchlist', 'acc', 5, false);
    setMembership('rated', 'acc', 5, false);

    expect(requestMock.mock.calls).toEqual([
      [
        '/3/account/acc/favorite',
        {
          method: 'POST',
          auth: 'user',
          body: {media_type: 'movie', media_id: 5, favorite: true},
        },
      ],
      [
        '/3/account/acc/watchlist',
        {
          method: 'POST',
          auth: 'user',
          body: {media_type: 'movie', media_id: 5, watchlist: false},
        },
      ],
      ['/3/movie/5/rating', {method: 'DELETE', auth: 'user'}],
    ]);
  });
});

describe('account states', () => {
  test('map the three states of a movie', () => {
    expect(
      toAccountStates({favorite: true, watchlist: false, rated: {value: 7}}),
    ).toEqual({favorites: true, watchlist: false, rating: 7});
    expect(
      toAccountStates({favorite: false, watchlist: true, rated: false}).rating,
    ).toBeNull();
    expect(() => toAccountStates({})).toThrow('Invalid account states');
  });
});

describe('library cache', () => {
  const page = toPage(pageDto([movieDto(1), movieDto(2)]), toMovie);

  test('removes a movie from the first page and from all pages', () => {
    expect(withoutMovie(page, 1)).toMatchObject({items: [{id: 2}]});
    expect(
      withoutMovie({pages: [page, page], pageParams: [1, 2]}, 2),
    ).toMatchObject({pages: [{items: [{id: 1}]}, {items: [{id: 1}]}]});
    expect(withoutMovie(undefined, 1)).toBeUndefined();
  });
});

describe('profile', () => {
  test('maps the account and prefers the full name', () => {
    const account = toAccount({
      username: 'user',
      name: 'Full Name',
      avatar: {tmdb: {avatar_path: '/a.jpg'}},
    });

    expect(account.avatarPath).toBe('/a.jpg');
    expect(displayName(account)).toBe('Full Name');
    expect(displayName(toAccount({username: 'user'}))).toBe('user');
  });
});
