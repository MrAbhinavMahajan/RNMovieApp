import React from 'react';
import {Text} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {
  BookingClient,
  Flow,
  MenuItem,
  OfferRule,
  PaymentResult,
  SeatLock,
  Showtime,
  Ticket,
  createMockBookingClient,
  recoverPayment,
  setBookingClient,
  toDeviceLock,
  useBookingStore,
  useIsHeld,
} from '../src/entities/booking';
import {
  FlowEvent,
  IDLE,
  lockToRelease,
  transition,
} from '../src/entities/booking/model/flow';

const showtime = {id: 's1', cinemaName: 'Central Cinemas'} as Showtime;
const seats = [{id: 'A1', label: 'A1', price: 20000}];
const lock: SeatLock = {id: 'lock-1', expiresAt: 10000};
const popcorn: MenuItem = {id: 'popcorn', name: 'Popcorn', price: 28000};
const offer = {code: 'FIRST50', kind: 'flat', value: 5000} as OfferRule;
const ticket = {id: 'ticket-1', movieTitle: 'Nine'} as Ticket;

// The steps of an order, each made from the step before it.
const start: FlowEvent = {type: 'start', showtime, movieTitle: 'Nine'};
const selecting = transition(IDLE, start);
const held = transition(selecting, {type: 'hold', seats, lock});
const paying = transition(held, {type: 'pay', now: 0});
const STEPS: Flow[] = [IDLE, selecting, held, paying];

describe('the steps of an order', () => {
  test('an order goes from the seats to the payment', () => {
    expect(STEPS.map(flow => flow.step)).toEqual([
      'idle',
      'selecting',
      'held',
      'paying',
    ]);
    expect(held).toMatchObject({order: {seats}, lock, attempt: 0});
  });

  test('an order with no seat is not held', () => {
    expect(transition(selecting, {type: 'hold', seats: [], lock})).toBe(
      selecting,
    );
  });

  test('a lock that ended does not start a payment', () => {
    expect(transition(held, {type: 'pay', now: lock.expiresAt})).toBe(held);
  });

  test('the order changes while the user selects, and not while the user pays', () => {
    const add: FlowEvent = {type: 'setQuantity', item: popcorn, quantity: 2};
    const withFood = transition(held, add);

    expect(withFood).toMatchObject({
      step: 'held',
      order: {cart: [{item: popcorn, quantity: 2}]},
    });
    expect(transition(withFood, {...add, quantity: 0})).toMatchObject({
      order: {cart: []},
    });
    expect(transition(held, {type: 'setOffer', offer})).toMatchObject({
      order: {offer},
    });
    expect(transition(paying, add)).toBe(paying);
    expect(transition(paying, {type: 'setOffer', offer})).toBe(paying);
  });

  test('a new lock keeps the order', () => {
    const again = {id: 'lock-2', expiresAt: 20000};
    expect(transition(held, {type: 'relock', lock: again})).toEqual({
      ...held,
      lock: again,
    });
  });

  test('seats that a different user has send the order back to the seats', () => {
    expect(transition(held, {type: 'seatsTaken'})).toEqual({
      step: 'selecting',
      order: {...(selecting as {order: object}).order, seats},
    });
  });

  test('a declined payment is a new payment, and a failed one is the same', () => {
    const end = (outcome: 'complete' | 'declined' | 'failed') =>
      transition(paying, {type: 'payEnded', outcome});

    expect(end('declined')).toMatchObject({step: 'held', attempt: 1});
    expect(end('failed')).toMatchObject({step: 'held', attempt: 0});
    expect(end('complete')).toBe(IDLE);
  });

  test('the user cannot go out of a payment, or start a new order in it', () => {
    expect(transition(paying, {type: 'leave'})).toBe(paying);
    expect(transition(paying, start)).toBe(paying);
    expect(transition(paying, {type: 'pay', now: 0})).toBe(paying);
    expect(transition(held, {type: 'leave'})).toBe(IDLE);
    expect(transition(selecting, {type: 'leave'})).toBe(IDLE);
  });

  test('an event that a step cannot have does nothing', () => {
    const events: FlowEvent[] = [
      {type: 'relock', lock},
      {type: 'seatsTaken'},
      {type: 'pay', now: 0},
      {type: 'payEnded', outcome: 'complete'},
    ];
    events.forEach(event => {
      expect(transition(IDLE, event)).toBe(IDLE);
      expect(transition(selecting, event)).toBe(selecting);
    });
  });
});

describe('the lock of an order', () => {
  test('goes back to the server when the order does not have it now', () => {
    const leave: FlowEvent = {type: 'leave'};
    const again: FlowEvent = {
      type: 'hold',
      seats,
      lock: {id: 'lock-2', expiresAt: 20000},
    };

    expect(lockToRelease(held, IDLE, leave)).toBe(lock);
    expect(lockToRelease(held, transition(held, start), start)).toBe(lock);
    expect(lockToRelease(held, transition(held, again), again)).toBe(lock);
  });

  test('stays when the order keeps it, and when a payment used it', () => {
    const add: FlowEvent = {type: 'setQuantity', item: popcorn, quantity: 1};
    const done: FlowEvent = {type: 'payEnded', outcome: 'complete'};

    expect(lockToRelease(held, transition(held, add), add)).toBeNull();
    expect(lockToRelease(held, paying, {type: 'pay', now: 0})).toBeNull();
    expect(lockToRelease(paying, IDLE, done)).toBeNull();
    expect(lockToRelease(selecting, IDLE, {type: 'leave'})).toBeNull();
  });

  test('ends after the same time on a device with a wrong clock', () => {
    const grant = {id: 'lock-1', expiresAt: 1_420_000, serverNow: 1_000_000};

    // The clock of the device is one hour behind the server.
    expect(toDeviceLock(grant, 1_000_000 - 3_600_000)).toEqual({
      id: 'lock-1',
      expiresAt: 1_420_000 - 3_600_000,
    });
    // A server that gives no time: the clocks are taken as equal.
    expect(toDeviceLock({id: 'lock-1', expiresAt: 5}, 99)).toEqual({
      id: 'lock-1',
      expiresAt: 5,
    });
  });
});

describe('the booking store', () => {
  const releaseLock = jest.fn(async () => undefined);
  const findPayment = jest.fn();
  const store = () => useBookingStore.getState();
  const holdSeats = (expiresAt = Date.now() + 60000) => {
    store().start(showtime, 'Nine');
    store().hold(seats, {id: 'lock-1', expiresAt});
  };
  const confirmed: PaymentResult = {status: 'confirmed', ticket};
  const pending: PaymentResult = {
    status: 'pending',
    orderId: 'order-1',
    reference: 'PAY1',
    total: 23540,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setBookingClient({
      releaseLock,
      findPayment,
    } as Partial<BookingClient> as BookingClient);
    store().reset();
    releaseLock.mockClear();
  });

  test('the payment has the order, and is saved before it goes', () => {
    holdSeats();
    store().setQuantity(popcorn, 2);
    store().setOffer(offer);

    const payment = store().beginPayment('upi', Date.now());

    expect(payment).toMatchObject({
      idempotencyKey: 'lock-1:0',
      lockId: 'lock-1',
      cart: [{itemId: 'popcorn', quantity: 2}],
      offerCode: 'FIRST50',
      method: 'upi',
    });
    expect(store().flow.step).toBe('paying');
    expect(store().paymentIntent).toEqual({
      idempotencyKey: 'lock-1:0',
      movieTitle: 'Nine',
      total: payment?.total,
    });
  });

  test('a lock that ended gives no payment', () => {
    holdSeats(Date.now() - 1);

    expect(store().beginPayment('upi', Date.now())).toBeNull();
    expect(store().paymentIntent).toBeNull();
    expect(store().flow.step).toBe('held');
  });

  test('a confirmed payment saves the ticket and ends the order', () => {
    holdSeats();
    store().beginPayment('upi', Date.now());

    store().endPayment(confirmed);

    expect(store()).toMatchObject({
      tickets: [ticket],
      paymentIntent: null,
      flow: IDLE,
    });
    // The payment used the lock.
    expect(releaseLock).not.toHaveBeenCalled();
  });

  test('money with no ticket saves the pending order with its movie', () => {
    holdSeats();
    store().beginPayment('netbanking', Date.now());

    store().endPayment(pending);

    expect(store()).toMatchObject({
      pendingOrder: {orderId: 'order-1', reference: 'PAY1', movieTitle: 'Nine'},
      paymentIntent: null,
      flow: IDLE,
    });
  });

  test('a payment with no answer stays saved, and the next try has the same key', () => {
    holdSeats();
    const first = store().beginPayment('upi', Date.now());

    store().endPayment('failed');

    expect(store().paymentIntent?.idempotencyKey).toBe(first?.idempotencyKey);
    expect(store().beginPayment('upi', Date.now())?.idempotencyKey).toBe(
      first?.idempotencyKey,
    );
  });

  test('a declined payment is not saved, and the next try has a new key', () => {
    holdSeats();
    store().beginPayment('wallet', Date.now());

    store().endPayment({status: 'declined'});

    expect(store().paymentIntent).toBeNull();
    expect(store().beginPayment('upi', Date.now())?.idempotencyKey).toBe(
      'lock-1:1',
    );
  });

  test('a payment that the server did not start is not saved', () => {
    holdSeats();
    store().beginPayment('upi', Date.now());

    store().endPayment('rejected');

    expect(store()).toMatchObject({
      paymentIntent: null,
      flow: {step: 'held', attempt: 0},
    });
  });

  test('a result with no payment in progress changes nothing', () => {
    holdSeats();

    store().endPayment(confirmed);

    expect(store()).toMatchObject({tickets: [], flow: {step: 'held'}});
  });

  test('the seats go back when the user leaves, starts again or signs out', () => {
    holdSeats();
    store().leave();
    holdSeats();
    store().start(showtime, 'Nine');
    store().hold(seats, {id: 'lock-2', expiresAt: Date.now() + 60000});
    store().reset();

    expect(releaseLock.mock.calls).toEqual([
      ['lock-1'],
      ['lock-1'],
      ['lock-2'],
    ]);
    expect(store().flow).toBe(IDLE);
  });

  describe('a payment that had no answer before a restart', () => {
    const leftWithNoAnswer = () => {
      holdSeats();
      store().beginPayment('upi', Date.now());
      store().endPayment('failed');
      store().leave();
    };

    test('gives its ticket at the next start', async () => {
      leftWithNoAnswer();
      findPayment.mockResolvedValueOnce(confirmed);

      await recoverPayment();

      expect(findPayment).toHaveBeenCalledWith('lock-1:0');
      expect(store()).toMatchObject({tickets: [ticket], paymentIntent: null});
    });

    test('gives its pending order at the next start', async () => {
      leftWithNoAnswer();
      findPayment.mockResolvedValueOnce(pending);

      await recoverPayment();

      expect(store()).toMatchObject({
        pendingOrder: {orderId: 'order-1', movieTitle: 'Nine'},
        paymentIntent: null,
      });
    });

    test('is forgotten when the server did not get it', async () => {
      leftWithNoAnswer();
      findPayment.mockResolvedValueOnce(null);

      await recoverPayment();

      expect(store()).toMatchObject({tickets: [], paymentIntent: null});
    });

    test('stays for the next start when the server cannot be read', async () => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      leftWithNoAnswer();
      findPayment.mockRejectedValueOnce(new Error('Network request failed'));

      await recoverPayment();

      expect(store().paymentIntent).not.toBeNull();
    });

    test('is not read while a payment is in progress, or with nothing saved', async () => {
      await recoverPayment();
      holdSeats();
      store().beginPayment('upi', Date.now());

      await recoverPayment();

      expect(findPayment).not.toHaveBeenCalled();
    });
  });
});

describe('the mock booking service', () => {
  test('a ticket of open seating has labels, and a released lock cannot pay', async () => {
    const client = createMockBookingClient({latencyMs: 0});
    const showtimes = await client.listShowtimes(9, 'blr', '2027-01-02');
    const open = showtimes.find(item => item.seating === 'open');
    const pay = (lockId: string) =>
      client.pay({
        idempotencyKey: `${lockId}:0`,
        lockId,
        movieTitle: 'Nine',
        cart: [],
        offerCode: null,
        total: 50000,
        method: 'upi',
      });

    const first = await client.lockSeats(open?.id ?? '', ['open-1', 'open-2']);
    const result = await pay(first.id);
    const second = await client.lockSeats(open?.id ?? '', ['open-1']);
    await client.releaseLock(second.id);

    expect(first.serverNow).toEqual(expect.any(Number));
    expect(result).toMatchObject({ticket: {seats: ['Open 1', 'Open 2']}});
    expect(await client.findPayment(`${first.id}:0`)).toEqual(result);
    expect(await client.findPayment('no-such-key')).toBeNull();
    await expect(pay(second.id)).rejects.toThrow('Lock expired');
  });
});

describe('a screen that needs to know if the seats are held', () => {
  let renders = 0;
  const Probe = () => {
    renders += 1;
    return <Text>{String(useIsHeld())}</Text>;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    setBookingClient({
      releaseLock: async () => undefined,
    } as Partial<BookingClient> as BookingClient);
    useBookingStore.getState().reset();
    renders = 0;
  });
  afterEach(() => jest.useRealTimers());

  test('renders at the end of the lock, and not each second', async () => {
    useBookingStore.getState().start(showtime, 'Nine');
    useBookingStore
      .getState()
      .hold(seats, {id: 'lock-1', expiresAt: Date.now() + 30000});
    let probe!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      probe = ReactTestRenderer.create(<Probe />);
    });
    const text = () => JSON.stringify(probe.toJSON());

    await act(async () => {
      await jest.advanceTimersByTimeAsync(29000);
    });
    expect(text()).toContain('true');
    expect(renders).toBe(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(text()).toContain('false');
    expect(renders).toBe(2);

    await act(async () => probe.unmount());
    useBookingStore.getState().reset();
  });
});
