import React from 'react';
import {Alert} from 'react-native';
import {act} from 'react-test-renderer';
import {
  ExploreScreen,
  HomeScreen,
  MovieListScreen,
  SearchScreen,
} from '../src/features/discovery';
import {LibraryActions, LibraryListScreen} from '../src/features/library';
import {ProfileScreen} from '../src/features/profile';
import {MovieDetailsScreen} from '../src/features/trailers';
import {request} from '../src/shared/lib/http';
import {useThemeStore} from '../src/shared/theme/useTheme';
import {movieDto, pageDto, renderScreen} from '../test-support/render';

jest.mock('../src/shared/lib/http', () => ({request: jest.fn()}));

const requestMock = request as jest.Mock;
const noop = () => {};

type Routes = Record<string, (options: {query?: {page?: number}}) => unknown>;

// Each test gives the responses by path. A path that is not there fails the test.
const serve = (routes: Routes) =>
  requestMock.mockImplementation(async (path: string, options = {}) => {
    const route = routes[path];
    if (!route) {
      throw new Error(`No mock for ${path}`);
    }
    return route(options);
  });

const callsTo = (path: string) =>
  requestMock.mock.calls.filter(([calledPath]) => calledPath === path);

let screen: Awaited<ReturnType<typeof renderScreen>>;

beforeEach(() => jest.clearAllMocks());
afterEach(() => screen.unmount());

describe('discovery', () => {
  test('Home shows the lists and opens a movie and a list', async () => {
    const empty = () => pageDto([]);
    serve({
      '/3/genre/movie/list': () => ({genres: [{id: 1, name: 'Drama'}]}),
      '/3/trending/movie/day': () => pageDto([movieDto(1, 'Hero')]),
      '/3/movie/now_playing': () => pageDto([movieDto(2, 'Now')]),
      '/3/movie/upcoming': empty,
      '/3/movie/top_rated': empty,
      '/4/account/acc/movie/recommendations': empty,
    });
    const onOpenMovie = jest.fn();
    const onViewAll = jest.fn();

    screen = await renderScreen(
      <HomeScreen
        accountId="acc"
        onOpenMovie={onOpenMovie}
        onViewAll={onViewAll}
      />,
    );

    expect(screen.hasText('Drama')).toBe(true);
    expect(screen.hasText('Upcoming Movies')).toBe(false);
    expect(callsTo('/4/account/acc/movie/recommendations')[0][1].auth).toBe(
      'user',
    );

    await screen.press('Now');
    await screen.press('View all: Latest Movies');

    expect(onOpenMovie).toHaveBeenCalledWith({id: 2, title: 'Now'});
    expect(onViewAll).toHaveBeenCalledWith('nowPlaying');
  });

  test('a failed list shows a retry that reads the list again', async () => {
    let fail = true;
    serve({
      '/3/movie/popular': () => {
        if (fail) {
          throw new Error('offline');
        }
        return pageDto([movieDto(1, 'Popular')]);
      },
    });

    screen = await renderScreen(
      <MovieListScreen
        title="Popular Movies"
        source={{kind: 'list', listId: 'popular'}}
        onOpenMovie={noop}
        onBack={noop}
        onSearch={noop}
      />,
    );
    expect(screen.byLabel('Popular')).toHaveLength(0);

    fail = false;
    await screen.press('Retry');

    expect(screen.byLabel('Popular')).not.toHaveLength(0);
  });

  test('a failed next page keeps the list and shows a retry', async () => {
    let fail = true;
    serve({
      '/3/movie/popular': ({query}) => {
        if (query?.page === 1) {
          return pageDto([movieDto(1, 'First')], 1, 2);
        }
        if (fail) {
          throw new Error('offline');
        }
        return pageDto([movieDto(2, 'Second')], 2, 2);
      },
    });

    screen = await renderScreen(
      <MovieListScreen
        title="Popular Movies"
        source={{kind: 'list', listId: 'popular'}}
        onOpenMovie={noop}
        onBack={noop}
        onSearch={noop}
      />,
    );
    const [list] = screen.renderer.root.findAll(
      node => typeof node.props.onEndReached === 'function',
    );
    await act(async () => list.props.onEndReached());
    await screen.settle();

    expect(screen.byLabel('First')).not.toHaveLength(0);

    fail = false;
    await screen.press('Retry');

    expect(screen.byLabel('First')).not.toHaveLength(0);
    expect(screen.byLabel('Second')).not.toHaveLength(0);
  });

  test('Explore shows one movie for each page and opens it', async () => {
    serve({
      '/3/genre/movie/list': () => ({genres: [{id: 1, name: 'Drama'}]}),
      '/3/discover/movie': () => pageDto([movieDto(4, 'Four')]),
    });
    const onOpenMovie = jest.fn();

    screen = await renderScreen(<ExploreScreen onOpenMovie={onOpenMovie} />);
    const [root] = screen.renderer.root.findAll(
      node => typeof node.props.onLayout === 'function',
    );
    await act(async () =>
      root.props.onLayout({nativeEvent: {layout: {height: 600}}}),
    );
    // The text of the page reads the genres when it shows.
    await screen.settle();

    expect(screen.hasText('Drama')).toBe(true);

    await screen.press('View details: Four');

    expect(onOpenMovie).toHaveBeenCalledWith(
      expect.objectContaining({id: 4, title: 'Four'}),
    );
  });

  test('Search sends the trimmed query and opens a result', async () => {
    serve({'/3/search/movie': () => pageDto([movieDto(3, 'Dune')])});
    const onOpenMovie = jest.fn();

    screen = await renderScreen(
      <SearchScreen query=" dune " topInset={0} onOpenMovie={onOpenMovie} />,
    );
    await screen.press('Dune');

    expect(callsTo('/3/search/movie')[0][1].query).toMatchObject({
      query: 'dune',
      page: 1,
    });
    expect(onOpenMovie).toHaveBeenCalledWith(
      expect.objectContaining({id: 3, title: 'Dune'}),
    );
  });
});

describe('trailers and library', () => {
  const favorites = '/3/account/acc/favorite/movies';
  const watchlist = '/3/account/acc/watchlist/movies';

  test('Details shows the trailer, the reviews and the library actions', async () => {
    serve({
      '/3/movie/5': () => ({title: 'Five', overview: 'Plot', genres: []}),
      '/3/movie/5/videos': () => ({
        results: [
          {key: 'abc', site: 'YouTube', type: 'Trailer', official: true},
        ],
      }),
      '/3/movie/5/similar': () => pageDto([movieDto(6, 'Six')]),
      '/3/movie/5/reviews': () =>
        pageDto([{id: 'r1', author: 'Critic', content: 'Good'}]),
      [favorites]: () => pageDto([movieDto(5)]),
      [watchlist]: () => pageDto([]),
      '/3/account/acc/favorite': () => ({}),
    });
    const onOpenMovie = jest.fn();

    screen = await renderScreen(
      <MovieDetailsScreen
        movieId={5}
        title="Five"
        actions={<LibraryActions accountId="acc" movieId={5} />}
        onBack={noop}
        onOpenMovie={onOpenMovie}
        onViewAllSimilar={noop}
      />,
    );

    const [player] = screen.renderer.root.findAll(
      node => (node.type as unknown) === 'WebView',
    );
    expect(player.props.source.baseUrl).toBe('https://com.rnmovieappv2');
    expect(player.props.source.html).toContain(
      'https://www.youtube.com/embed/abc?',
    );
    expect(screen.hasText('Critic')).toBe(true);
    const checked = (label: string) =>
      screen.byLabel(label)[0].props.accessibilityState.checked;
    expect(checked('Favorite')).toBe(true);
    expect(checked('Watchlist')).toBe(false);

    await screen.press('Favorite');
    await screen.press('Six');

    expect(checked('Favorite')).toBe(false);
    expect(callsTo('/3/account/acc/favorite')[0][1].body).toEqual({
      media_type: 'movie',
      media_id: 5,
      favorite: false,
    });
    expect(onOpenMovie).toHaveBeenCalledWith({id: 6, title: 'Six'});
  });

  test('one request gives the switches and the rating, and a star saves it', async () => {
    serve({
      '/3/movie/5/account_states': () => ({
        favorite: true,
        watchlist: false,
        rated: {value: 8},
      }),
      '/3/movie/5/rating': () => ({}),
      '/4/account/acc/movie/rated': () => pageDto([]),
    });

    screen = await renderScreen(<LibraryActions accountId="acc" movieId={5} />);
    const checked = (label: string) =>
      screen.byLabel(label)[0].props.accessibilityState.checked;

    expect(callsTo('/3/movie/5/account_states')[0][1]).toMatchObject({
      auth: 'user',
      keepSession: true,
    });
    expect(checked('Favorite')).toBe(true);
    expect(checked('Watchlist')).toBe(false);
    expect(checked('4 / 5')).toBe(true);

    await screen.press('5 / 5');

    expect(checked('5 / 5')).toBe(true);
    expect(callsTo('/3/movie/5/rating')[0][1]).toMatchObject({
      method: 'POST',
      body: {value: 10},
    });

    // A press on the current rating removes it.
    await screen.press('5 / 5');

    expect(callsTo('/3/movie/5/rating')[1][1].method).toBe('DELETE');
  });

  test('with no answer for the states, the lists are read and no stars show', async () => {
    serve({
      [favorites]: () => pageDto([movieDto(5)]),
      [watchlist]: () => pageDto([]),
    });

    screen = await renderScreen(<LibraryActions accountId="acc" movieId={5} />);

    expect(screen.byLabel('Favorite')[0].props.accessibilityState.checked).toBe(
      true,
    );
    expect(screen.byLabel('5 / 5')).toHaveLength(0);
  });

  test('a failed change restores the old state', async () => {
    serve({
      [favorites]: () => pageDto([]),
      [watchlist]: () => pageDto([]),
      '/3/account/acc/watchlist': () => {
        throw new Error('offline');
      },
    });

    screen = await renderScreen(<LibraryActions accountId="acc" movieId={5} />);
    await screen.press('Watchlist');

    expect(
      screen.byLabel('Watchlist')[0].props.accessibilityState.checked,
    ).toBe(false);
  });

  test('the list removes a movie only in edit mode', async () => {
    serve({
      [favorites]: () => pageDto([movieDto(5, 'Five')]),
      '/3/account/acc/favorite': () => ({}),
    });
    const onOpenMovie = jest.fn();

    screen = await renderScreen(
      <LibraryListScreen
        kind="favorites"
        accountId="acc"
        onOpenMovie={onOpenMovie}
        onBack={noop}
      />,
    );
    await screen.press('Five');

    expect(onOpenMovie).toHaveBeenCalledWith({id: 5, title: 'Five'});
    expect(callsTo('/3/account/acc/favorite')).toHaveLength(0);

    serve({
      [favorites]: () => pageDto([]),
      '/3/account/acc/favorite': () => ({}),
    });
    await screen.press('Edit the list');
    await screen.press('Remove: Five');

    expect(onOpenMovie).toHaveBeenCalledTimes(1);
    expect(callsTo('/3/account/acc/favorite')[0][1].body).toMatchObject({
      favorite: false,
    });
    expect(screen.byLabel('Remove: Five')).toHaveLength(0);
  });

  test('a removal that fails puts the movie back and says so', async () => {
    serve({
      [favorites]: () => pageDto([movieDto(5, 'Five')]),
      '/3/account/acc/favorite': () => {
        throw new Error('offline');
      },
    });

    screen = await renderScreen(
      <LibraryListScreen
        kind="favorites"
        accountId="acc"
        onOpenMovie={noop}
        onBack={noop}
      />,
    );
    await screen.press('Edit the list');
    await screen.press('Remove: Five');

    expect(screen.byLabel('Remove: Five')).not.toHaveLength(0);
    expect(screen.hasText('The movie was not removed. Try again.')).toBe(true);
  });

  test('the removal of a rating asks for a confirmation', async () => {
    serve({
      '/4/account/acc/movie/rated': () => pageDto([movieDto(5, 'Five')]),
      '/3/movie/5/rating': () => ({}),
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(noop);

    screen = await renderScreen(
      <LibraryListScreen
        kind="rated"
        accountId="acc"
        onOpenMovie={noop}
        onBack={noop}
      />,
    );
    await screen.press('Edit the list');
    await screen.press('Remove: Five');

    expect(callsTo('/3/movie/5/rating')).toHaveLength(0);

    const buttons = alert.mock.calls[0][2] ?? [];
    await act(async () =>
      buttons.find(button => button.text === 'Remove')?.onPress?.(),
    );
    await screen.settle();

    expect(callsTo('/3/movie/5/rating')).toHaveLength(1);
  });
});

describe('profile errors', () => {
  test('an account that does not load shows a retry', async () => {
    let fail = true;
    serve({
      '/3/account/acc': () => {
        if (fail) {
          throw new Error('offline');
        }
        return {username: 'user'};
      },
    });

    screen = await renderScreen(
      <ProfileScreen
        accountId="acc"
        library={null}
        onSignOut={noop}
        isSigningOut={false}
        signOutFailed={false}
      />,
    );

    expect(screen.hasText('Your account did not load.')).toBe(true);

    fail = false;
    await screen.press('Retry');

    expect(screen.hasText('user')).toBe(true);
  });
});

describe('profile', () => {
  test('shows the account, changes the theme and confirms the sign-out', async () => {
    serve({'/3/account/acc': () => ({username: 'user', name: 'Full Name'})});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(noop);
    const onSignOut = jest.fn();

    screen = await renderScreen(
      <ProfileScreen
        accountId="acc"
        library={null}
        onSignOut={onSignOut}
        isSigningOut={false}
        signOutFailed={false}
      />,
    );

    expect(screen.hasText('Full Name')).toBe(true);

    await screen.press('High contrast');

    expect(useThemeStore.getState().mode).toBe('high-contrast');

    await screen.press('Sign Out');

    expect(onSignOut).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] ?? [];
    buttons.find(button => button.text === 'Confirm')?.onPress?.();
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
