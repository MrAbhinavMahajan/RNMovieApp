import {
  OfferError,
  OfferRule,
  Seat,
  SeatLayout,
  SeatsTakenError,
  bestAvailable,
  createMockBookingClient,
  formatCountdown,
  idempotencyKey,
  milestoneCrossed,
  openSeats,
  orphanSeats,
  priceOrder,
  secondsLeft,
  secondsToNextCode,
  sha1,
  toSelectedSeats,
  totp,
} from '../src/entities/booking';
import {statusDelay} from '../src/features/dispute-recovery/model/backoff';
import {cleanBin, isCompleteBin} from '../src/features/offers/model/offerInput';
import {nextDates} from '../src/features/showtimes/model/dates';
import {formatTime} from '../src/shared/lib/i18n';
import {groupByCinema} from '../src/features/showtimes/model/showtimes';
import {formatMoney} from '../src/shared/lib/money';
import {setLocale} from '../src/shared/lib/i18n';

const seat = (row: string, number: number, overrides: Partial<Seat> = {}) => ({
  id: `${row}${number}`,
  row,
  number,
  kind: 'standard' as const,
  isSold: false,
  isObstructed: false,
  price: 20000,
  ...overrides,
});

// Rows with an aisle in the middle. sold has seat ids.
const layoutOf = (
  rows: string[],
  sold: string[] = [],
  blockSize = 3,
): SeatLayout => ({
  showtimeId: 's',
  seating: 'reserved',
  openAvailable: 0,
  openPrice: 15000,
  rows: rows.map(row => {
    const seats = Array.from({length: blockSize * 2}, (_, index) =>
      seat(row, index + 1, {isSold: sold.includes(`${row}${index + 1}`)}),
    );
    return {
      label: row,
      blocks: [seats.slice(0, blockSize), seats.slice(blockSize)],
    };
  }),
});

describe('orphan seats', () => {
  const ids = (layout: SeatLayout, selected: string[]) =>
    orphanSeats(layout, selected).map(item => item.id);

  test('one free seat between the selection and the end of the row', () => {
    expect(ids(layoutOf(['A']), ['A2'])).toEqual(['A1', 'A3']);
    expect(ids(layoutOf(['A'], [], 4), ['A2', 'A3'])).toEqual(['A1', 'A4']);
  });

  test('one free seat between the selection and a sold seat', () => {
    expect(ids(layoutOf(['A'], ['A1'], 4), ['A3'])).toEqual(['A2', 'A4']);
  });

  test('a selection that leaves no seat or two seats together is valid', () => {
    expect(ids(layoutOf(['A']), ['A1', 'A2', 'A3'])).toEqual([]);
    expect(ids(layoutOf(['A']), ['A1'])).toEqual([]);
    expect(ids(layoutOf(['A'], [], 4), ['A1', 'A2'])).toEqual([]);
  });

  test('one seat that must stay is not an orphan', () => {
    // 2 seats of a group of 3: each selection leaves one seat.
    expect(ids(layoutOf(['A']), ['A2', 'A3'])).toEqual([]);
    expect(ids(layoutOf(['A'], ['A1'], 4), ['A3', 'A4'])).toEqual([]);
  });

  test('a seat that was alone before the selection is not an orphan', () => {
    expect(ids(layoutOf(['A'], ['A1', 'A3']), ['A4'])).toEqual([]);
  });
});

describe('best available seats', () => {
  test('gives seats side by side in the best row with no orphan', () => {
    // Row 2 of 3 is the best row. 2 seats in a block of 3 must be at an end.
    expect(bestAvailable(layoutOf(['A', 'B', 'C']), 2)).toEqual(['C2', 'C3']);
    expect(bestAvailable(layoutOf(['A', 'B', 'C']), 3)).toEqual([
      'C1',
      'C2',
      'C3',
    ]);
  });

  test('goes to the next row when the best row is sold', () => {
    const sold = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];

    expect(bestAvailable(layoutOf(['A', 'B', 'C'], sold), 3)).toEqual([
      'B1',
      'B2',
      'B3',
    ]);
  });

  test('gives null when the group does not fit in one block', () => {
    expect(bestAvailable(layoutOf(['A']), 4)).toBeNull();
  });

  test('does not give a wheelchair space or a seat with a bad view', () => {
    const layout = layoutOf(['A']);
    layout.rows[0].blocks[0][0].kind = 'wheelchair';
    layout.rows[0].blocks[1][1].isObstructed = true;

    expect(bestAvailable(layout, 3)).toBeNull();
  });

  test('keeps the label and the price of each seat', () => {
    expect(toSelectedSeats(layoutOf(['A']), ['A2'])).toEqual([
      {id: 'A2', label: 'A2', price: 20000},
    ]);
    expect(openSeats(layoutOf([]), 2).map(item => item.price)).toEqual([
      15000, 15000,
    ]);
  });
});

describe('price of an order', () => {
  const seats = [
    {id: 'A1', label: 'A1', price: 20000},
    {id: 'A2', label: 'A2', price: 20000},
  ];
  const cart = [{item: {id: 'p', name: 'Popcorn', price: 30000}, quantity: 2}];
  const offer = (overrides: Partial<OfferRule>): OfferRule => ({
    code: 'X',
    label: 'X',
    source: 'promo',
    kind: 'percent',
    value: 50,
    cap: null,
    appliesTo: 'seats',
    minimum: 0,
    ...overrides,
  });

  test('adds the fee and the tax in whole paise', () => {
    expect(priceOrder(seats, cart, null)).toEqual({
      seats: 40000,
      food: 60000,
      fee: 6000,
      tax: 1080 + 3000,
      discount: 0,
      total: 110080,
      offerApplies: true,
    });
  });

  test('a percentage has a cap and applies to its part of the order', () => {
    expect(priceOrder(seats, cart, offer({})).discount).toBe(20000);
    expect(priceOrder(seats, cart, offer({cap: 15000})).discount).toBe(15000);
    expect(
      priceOrder(seats, cart, offer({kind: 'flat', value: 99900})).discount,
    ).toBe(40000);
  });

  test('an order that is too small keeps the offer but not the discount', () => {
    const price = priceOrder(
      seats,
      [],
      offer({appliesTo: 'food', kind: 'flat', value: 10000, minimum: 40000}),
    );

    expect(price.discount).toBe(0);
    expect(price.offerApplies).toBe(false);
  });

  test('shows whole rupees with no decimals', () => {
    setLocale('en-US');

    expect(formatMoney(18000)).toBe('₹180');
    expect(formatMoney(18050)).toBe('₹180.50');
  });
});

describe('seat lock', () => {
  test('announces each milestone one time', () => {
    expect(milestoneCrossed(301, 300)).toBe(300);
    expect(milestoneCrossed(300, 299)).toBeNull();
    expect(milestoneCrossed(61, 60)).toBe(60);
    expect(milestoneCrossed(31, 29)).toBe(30);
    expect(milestoneCrossed(0, 420)).toBeNull();
  });

  test('counts down to 0 and not below', () => {
    expect(secondsLeft(10500, 10000)).toBe(1);
    expect(secondsLeft(10000, 20000)).toBe(0);
    expect(formatCountdown(125)).toBe('2:05');
  });

  test('a retry has the same key, and a new attempt has a new key', () => {
    expect(idempotencyKey('lock-1', 0)).toBe(idempotencyKey('lock-1', 0));
    expect(idempotencyKey('lock-1', 1)).not.toBe(idempotencyKey('lock-1', 0));
  });
});

describe('entry code', () => {
  const hex = (bytes: number[]) =>
    bytes.map(byte => byte.toString(16).padStart(2, '0')).join('');

  test('SHA-1 gives the standard digest', () => {
    expect(hex(sha1([0x61, 0x62, 0x63]))).toBe(
      'a9993e364706816aba3e25717850c26c9cd0d89d',
    );
  });

  // The test vectors of RFC 6238, with 6 digits.
  test.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('at %i seconds the code is %s', (seconds, code) => {
    expect(totp('12345678901234567890', seconds * 1000)).toBe(code);
  });

  test('a code is valid for 30 seconds', () => {
    expect(totp('secret', 30000)).toBe(totp('secret', 59999));
    expect(secondsToNextCode(31000)).toBe(29);
  });
});

describe('small rules of the flow', () => {
  test('the bank number is 6 digits and never more', () => {
    expect(cleanBin('4111 1111 1111 1111')).toBe('411111');
    expect(isCompleteBin('41111')).toBe(false);
    expect(isCompleteBin('411111')).toBe(true);
  });

  test('the status of a pending payment is read with a longer wait each time', () => {
    expect([0, 1, 2, 9].map(statusDelay)).toEqual([2000, 4000, 8000, 30000]);
  });

  test('the dates start today in the time of the device', () => {
    const noon = new Date(2026, 11, 31, 12).getTime();

    expect(nextDates(noon, 3)).toEqual([
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(formatTime('2026-12-31T18:00:00')).toBe('18:00');
  });
});

describe('mock booking service', () => {
  let time = 1000;
  const service = () =>
    createMockBookingClient({
      latencyMs: 0,
      lockMs: 60000,
      queueStart: 4,
      pendingReads: 2,
      now: () => time,
    });
  const firstShowtimes = async (client: ReturnType<typeof service>) =>
    client.listShowtimes(9, 'blr', '2026-12-31');

  beforeEach(() => {
    time = 1000;
  });

  test('lists showtimes by cinema, with one waiting room and one open seating', async () => {
    const showtimes = await firstShowtimes(service());

    expect(
      groupByCinema(showtimes).map(group => group.showtimes.length),
    ).toEqual([4, 4, 4]);
    expect(showtimes.filter(item => item.demand === 'high')).toHaveLength(1);
    expect(showtimes.filter(item => item.seating === 'open')).toHaveLength(1);
  });

  test('the line gets shorter until it is 0', async () => {
    const client = service();

    expect(await client.queuePosition('s')).toBe(4);
    expect(await client.queuePosition('s')).toBe(1);
    expect(await client.queuePosition('s')).toBe(0);
  });

  test('a seat that another user took rejects the lock and shows as sold', async () => {
    const client = service();
    const [showtime] = await firstShowtimes(client);

    await expect(client.lockSeats(showtime.id, ['E7'])).rejects.toEqual(
      new SeatsTakenError(['E7']),
    );
    const layout = await client.getSeatLayout(showtime.id);
    const taken = layout.rows
      .flatMap(row => row.blocks.flat())
      .find(item => item.id === 'E7');
    expect(taken?.isSold).toBe(true);
  });

  const lockTwo = async (client: ReturnType<typeof service>) => {
    const [showtime] = await firstShowtimes(client);
    const layout = await client.getSeatLayout(showtime.id);
    const seatIds = bestAvailable(layout, 2) ?? [];
    return client.lockSeats(showtime.id, seatIds);
  };
  const payment = (
    lockId: string,
    method: 'upi' | 'netbanking' | 'wallet',
  ) => ({
    idempotencyKey: idempotencyKey(lockId, 0),
    lockId,
    movieTitle: 'Nine',
    cart: [],
    offerCode: null,
    total: 50000,
    method,
  });

  test('the same key gives the same ticket and one order', async () => {
    const client = service();
    const lock = await lockTwo(client);

    const first = await client.pay(payment(lock.id, 'upi'));
    const second = await client.pay(payment(lock.id, 'upi'));

    expect(first.status).toBe('confirmed');
    expect(second).toEqual(first);
  });

  test('a payment after the end of the lock is rejected', async () => {
    const client = service();
    const lock = await lockTwo(client);
    time += 60000;

    await expect(client.pay(payment(lock.id, 'upi'))).rejects.toThrow(
      'Lock expired',
    );
  });

  test('a pending payment is confirmed on a later read', async () => {
    const client = service();
    const lock = await lockTwo(client);
    const result = await client.pay(payment(lock.id, 'netbanking'));
    if (result.status !== 'pending') {
      throw new Error('Expected a pending payment');
    }

    expect(await client.getOrder(result.orderId)).toEqual({status: 'pending'});
    expect((await client.getOrder(result.orderId)).status).toBe('confirmed');
  });

  test('a wallet payment is declined', async () => {
    const client = service();
    const lock = await lockTwo(client);

    expect(await client.pay(payment(lock.id, 'wallet'))).toEqual({
      status: 'declined',
    });
  });

  test('finds an offer by code or by bank number, and says why not', async () => {
    const client = service();

    expect((await client.findOffer({promoCode: ' first50 '}, 40000)).code).toBe(
      'FIRST50',
    );
    expect((await client.findOffer({bin: '411111'}, 100)).source).toBe('bin');
    await expect(client.findOffer({promoCode: 'NOPE'}, 40000)).rejects.toEqual(
      new OfferError('unknown'),
    );
    await expect(client.findOffer({promoCode: 'FIRST50'}, 100)).rejects.toEqual(
      new OfferError('minimum'),
    );
  });
});
