let mockCredentials: {username: string; password: string} | false = false;

jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {},
  STORAGE_TYPE: {},
  setGenericPassword: jest.fn(async (username: string, password: string) => {
    mockCredentials = {username, password};
    return {};
  }),
  getGenericPassword: jest.fn(async () => mockCredentials),
  resetGenericPassword: jest.fn(async () => {
    mockCredentials = false;
    return true;
  }),
}));
jest.mock('../src/shared/lib/http', () => ({
  ...jest.requireActual('../src/shared/lib/http'),
  request: jest.fn(),
}));

import React from 'react';
import {AccessibilityInfo, Linking} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {QueryClientProvider} from '@tanstack/react-query';
import App from '../src/app/App';
import {queryClient} from '../src/app/queryClient';
import {
  BookingClient,
  LockBanner,
  SeatLayout,
  SeatsTakenError,
  Showtime,
  createMockBookingClient,
  setBookingClient,
  useBookingStore,
} from '../src/entities/booking';
import {useSessionStore} from '../src/features/auth';
import {SeatMapScreen} from '../src/features/seat-map';
import {shareUrl} from '../src/features/trailers/model/trailer';
import {request} from '../src/shared/lib/http';
import {pageDto, renderScreen, settle} from '../test-support/render';

const requestMock = request as jest.Mock;

queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  mutations: {gcTime: Infinity},
});

let renderer: ReactTestRenderer.ReactTestRenderer;

// The step of the order in progress, and the order of that step.
const flow = () => useBookingStore.getState().flow;
const order = () => {
  const current = flow();
  return current.step === 'idle' ? null : current.order;
};

const pressables = (label: string) =>
  renderer.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.props.accessibilityLabel?.startsWith(label),
  );

// Presses the control with a label that starts with the text. The last one
// is on the top screen: the screens below it stay in the tree.
const press = async (label: string) => {
  const target = pressables(label).pop();
  if (!target) {
    throw new Error(`No pressable element has a label that starts "${label}"`);
  }
  await act(async () => target.props.onPress());
  await settle(queryClient);
};

const type = async (label: string, text: string) => {
  const [input] = renderer.root.findAll(
    node =>
      typeof node.props.onChangeText === 'function' &&
      node.props.accessibilityLabel === label,
  );
  await act(async () => input.props.onChangeText(text));
};

const hasText = (text: string) =>
  renderer.root.findAll(
    node =>
      (node.type as unknown) === 'Text' &&
      [node.props.children].flat().join('').includes(text),
  ).length > 0;

// From the launch with a link to movie 9 to the showtimes of Bengaluru.
const goToShowtimes = async () => {
  await act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await settle(queryClient);
  await press('Book tickets');
  await press('Bengaluru');
};

const goToOffers = async () => {
  await goToShowtimes();
  await press('Central Cinemas, 10:30');
  await press('Select the best seats for me');
  await press('Hold the seats');
  await press('Add one: Salted popcorn');
  await press('Continue');
};

const goToCheckout = async () => {
  await goToOffers();
  await type('Promo code', 'first50');
  await press('Apply the code');
  expect(hasText('FIRST50: 50% off the seats')).toBe(true);
  await press('Continue');
};

beforeEach(async () => {
  jest.clearAllMocks();
  setBookingClient(createMockBookingClient({latencyMs: 0, pendingReads: 1}));
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(shareUrl(9, 'Nine'));
  requestMock.mockImplementation(async (path: string) => {
    if (path === '/3/movie/9') {
      return {title: 'Nine', overview: '', genres: []};
    }
    if (path === '/3/movie/9/videos') {
      return {results: []};
    }
    if (path === '/3/movie/9/account_states') {
      return {favorite: false, watchlist: false, rated: false};
    }
    if (path === '/3/account/acc') {
      return {username: 'user'};
    }
    if (path === '/3/genre/movie/list') {
      return {genres: []};
    }
    return pageDto([]);
  });
  await act(async () => {
    await useSessionStore
      .getState()
      .signIn({accountId: 'acc', accessToken: 'token'});
  });
});

afterEach(async () => {
  await act(() => renderer.unmount());
  await act(async () => useSessionStore.getState().signOut());
  useBookingStore.getState().reset();
  queryClient.clear();
});

describe('booking flow', () => {
  test('from the movie to the ticket, with snacks and an offer', async () => {
    await goToCheckout();

    // 2 seats of ₹180, popcorn of ₹280, fee ₹60, tax ₹24.80, offer ₹150.
    expect(hasText('Total: ₹574.80')).toBe(true);

    await press('Pay ');

    expect(hasText('Your ticket')).toBe(true);
    const [ticket] = useBookingStore.getState().tickets;
    expect(ticket).toMatchObject({movieTitle: 'Nine', total: 57480});
    expect(ticket.seats).toHaveLength(2);
    expect(flow().step).toBe('idle');

    // Back from the ticket goes to the tabs, not to the payment.
    await press('Done');
    expect(pressables('Pay ')).toHaveLength(0);
    expect(pressables('Home, tab')).not.toHaveLength(0);
  });

  test('a declined payment can be tried again with a different method', async () => {
    await goToCheckout();
    await press('Wallet');
    await press('Pay ');

    expect(hasText('The payment was declined.')).toBe(true);
    expect(flow()).toMatchObject({step: 'held', attempt: 1});

    await press('UPI app');
    await press('Pay ');

    expect(useBookingStore.getState().tickets).toHaveLength(1);
  });

  test('money taken with no ticket goes to the pending screen, then to the ticket', async () => {
    // The order stays pending for the first two status reads.
    setBookingClient(createMockBookingClient({latencyMs: 0, pendingReads: 3}));
    await goToCheckout();
    await press('Net banking');
    await press('Pay ');

    expect(hasText('Payment received, ticket pending')).toBe(true);
    expect(useBookingStore.getState().pendingOrder?.total).toBe(57480);
    expect(useBookingStore.getState().tickets).toHaveLength(0);

    await press('Check now');
    await press('Check now');

    expect(hasText('Your ticket')).toBe(true);
    expect(useBookingStore.getState().pendingOrder).toBeNull();
    expect(useBookingStore.getState().tickets).toHaveLength(1);
  });

  test('a showtime with high demand opens the seats after the waiting room', async () => {
    setBookingClient(createMockBookingClient({latencyMs: 0, queueStart: 0}));
    await goToShowtimes();
    await press('Central Cinemas, 14:15');

    expect(pressables('Select the best seats for me')).not.toHaveLength(0);
    // The waiting room is not in the history: Back goes to the showtimes.
    expect(pressables('Leave the line')).toHaveLength(0);
  });

  test('open seating takes a number of tickets and no seat map', async () => {
    await goToShowtimes();
    await press('Orion Mall Cinemas, 21:45');

    expect(hasText('This showtime has open seating.')).toBe(true);
    expect(pressables('Select the best seats for me')).toHaveLength(0);

    await press('Add one: Number of seats');
    await press('Hold the seats');

    expect(order()?.seats.map(seat => seat.label)).toEqual([
      'Open 1',
      'Open 2',
      'Open 3',
    ]);
    expect(pressables('Add one: Salted popcorn')).not.toHaveLength(0);
  });

  test('the first 6 digits of a card find a bank offer', async () => {
    await goToOffers();
    await type('First 6 digits of your card', '4111 1111 1111 1111');
    await press('Find a bank offer');

    expect(hasText('BANK10: 10% bank offer')).toBe(true);
    expect(order()?.offer?.source).toBe('bin');

    await press('Remove the offer');

    expect(order()?.offer).toBeNull();
  });

  test('a ticket opens again from the profile', async () => {
    await goToCheckout();
    await press('Pay ');
    await press('Done');
    await press('Profile, tab');
    await press('My tickets');
    await press('Nine, Central Cinemas');

    expect(hasText('Entry code')).toBe(true);
  });

  test('the tickets and the city of one account do not stay for the next', async () => {
    await goToCheckout();
    await press('Pay ');
    await act(async () => useSessionStore.getState().signOut());

    expect(useBookingStore.getState()).toMatchObject({
      cityId: null,
      tickets: [],
    });
  });
});

describe('seat map', () => {
  const showtime: Showtime = {
    id: 's1',
    movieId: 9,
    cinemaId: 'c1',
    cinemaName: 'Central Cinemas',
    startsAt: '2026-12-31T18:00:00',
    format: '2D',
    priceFrom: 20000,
    demand: 'normal',
    availability: 'available',
    seating: 'reserved',
  };
  const layout: SeatLayout = {
    showtimeId: 's1',
    seating: 'reserved',
    openAvailable: 0,
    openPrice: 0,
    rows: [
      {
        label: 'A',
        blocks: [
          [1, 2, 3, 4].map(number => ({
            id: `A${number}`,
            row: 'A',
            number,
            kind: 'standard' as const,
            isSold: false,
            isObstructed: number === 4,
            price: 20000,
          })),
        ],
      },
    ],
  };
  const lockSeats = jest.fn();
  const releaseLock = jest.fn(async () => undefined);
  const client = {
    getSeatLayout: async () => layout,
    lockSeats,
    releaseLock,
  } as Partial<BookingClient> as BookingClient;

  const renderMap = () =>
    renderScreen(
      <SeatMapScreen
        showtime={showtime}
        initialSeatIds={[]}
        seatsWereTaken={false}
        onLocked={onLocked}
        onBack={() => undefined}
      />,
    );
  const onLocked = jest.fn();
  const seatNode = (
    screen: Awaited<ReturnType<typeof renderMap>>,
    start: string,
  ) =>
    screen.renderer.root.findAll(
      node =>
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityLabel?.startsWith(start),
    )[0];

  beforeEach(() => {
    setBookingClient(client);
    useBookingStore.getState().start(showtime, 'Nine');
  });

  test('each seat says its place, kind, view, price and state', async () => {
    const screen = await renderMap();

    expect(seatNode(screen, 'Row A seat 4').props.accessibilityLabel).toBe(
      'Row A seat 4, standard, part of the screen is not visible, ₹200, available',
    );
    await screen.unmount();
  });

  test('a selection that leaves one seat alone is not held', async () => {
    const screen = await renderMap();
    await act(async () => seatNode(screen, 'Row A seat 2').props.onPress());
    await screen.press('Hold the seats');

    expect(
      screen.hasText('Do not leave one empty seat next to your seats.'),
    ).toBe(true);
    expect(lockSeats).not.toHaveBeenCalled();
    await screen.unmount();
  });

  test('seats that another user took leave the selection, and the rest stays', async () => {
    lockSeats
      .mockRejectedValueOnce(new SeatsTakenError(['A2']))
      .mockResolvedValueOnce({id: 'lock-1', expiresAt: Date.now() + 60000});
    const screen = await renderMap();
    await act(async () => seatNode(screen, 'Row A seat 1').props.onPress());
    await act(async () => seatNode(screen, 'Row A seat 2').props.onPress());
    await screen.press('Hold the seats');

    expect(
      screen.hasText('Some of your seats were taken. Select different seats.'),
    ).toBe(true);
    const checked = (start: string) =>
      seatNode(screen, start).props.accessibilityState.checked;
    expect(checked('Row A seat 1')).toBe(true);
    expect(checked('Row A seat 2')).toBe(false);

    await screen.press('Hold the seats');

    expect(onLocked).toHaveBeenCalledTimes(1);
    expect(flow()).toMatchObject({
      order: {seats: [{id: 'A1', label: 'A1', price: 20000}]},
      lock: {id: 'lock-1'},
    });
    await screen.unmount();
  });

  test('an order with no seat cannot be held', async () => {
    const screen = await renderMap();
    const [hold] = screen.byLabel('Hold the seats');

    expect(hold.props.disabled).toBe(true);
    expect(hold.props.accessibilityState).toMatchObject({disabled: true});

    await act(async () => seatNode(screen, 'Row A seat 1').props.onPress());

    expect(screen.byLabel('Hold the seats')[0].props.disabled).toBe(false);
    await screen.unmount();
  });

  test('the best seats are selected for the user', async () => {
    const screen = await renderMap();
    await screen.press('Select the best seats for me');

    expect(
      ['Row A seat 1', 'Row A seat 2'].map(
        start => seatNode(screen, start).props.accessibilityState.checked,
      ),
    ).toEqual([true, true]);
    await screen.unmount();
  });
});

describe('seat lock banner', () => {
  const showtime = {id: 's1'} as Showtime;
  const lockSeats = jest.fn();
  const onSeatsTaken = jest.fn();
  let banner: ReactTestRenderer.ReactTestRenderer;

  const text = () => JSON.stringify(banner.toJSON());
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  beforeEach(async () => {
    jest.useFakeTimers();
    setBookingClient({
      lockSeats,
      releaseLock: async () => undefined,
    } as Partial<BookingClient> as BookingClient);
    useBookingStore.getState().start(showtime, 'Nine');
    useBookingStore.getState().hold([{id: 'A1', label: 'A1', price: 20000}], {
      id: 'lock-1',
      expiresAt: Date.now() + 31000,
    });
    await act(() => {
      banner = ReactTestRenderer.create(
        <QueryClientProvider client={queryClient}>
          <LockBanner onSeatsTaken={onSeatsTaken} />
        </QueryClientProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(() => banner.unmount());
    jest.useRealTimers();
  });

  test('says the time at a milestone and not each second', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    expect(text()).toContain('0:31');

    await advance(1000);
    await advance(5000);

    expect(announce.mock.calls).toEqual([['30 seconds left to pay']]);
  });

  test('after the end, the same seats can be held again', async () => {
    lockSeats.mockResolvedValueOnce({
      id: 'lock-2',
      expiresAt: Date.now() + 31000 + 60000,
    });
    await advance(31000);

    expect(text()).toContain('Your selection is saved');
    expect(order()?.seats).toHaveLength(1);

    const [again] = banner.root.findAll(
      node =>
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityLabel === 'Hold the seats again',
    );
    await act(async () => again.props.onPress());
    await advance(0);

    expect(lockSeats).toHaveBeenCalledWith('s1', ['A1']);
    expect(flow()).toMatchObject({lock: {id: 'lock-2'}});
    expect(text()).toContain('Seats held for');
  });

  test('seats that went to another user send the order back to the map', async () => {
    lockSeats.mockRejectedValueOnce(new SeatsTakenError(['A1']));
    await advance(31000);
    const [again] = banner.root.findAll(
      node =>
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityLabel === 'Hold the seats again',
    );
    await act(async () => again.props.onPress());
    await advance(0);

    expect(onSeatsTaken).toHaveBeenCalledTimes(1);
  });
});
