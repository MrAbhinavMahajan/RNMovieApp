// A module, so its names are not in the scope of the other test files.
export {};

type Entry = {values: Map<string, unknown>};

const mockFiles = new Map<string, Entry>();

// Unlike the library mock, instances with the same id share data, as the
// files of a device do.
jest.mock('react-native-mmkv', () => ({
  MMKV: class {
    values: Map<string, unknown>;
    constructor({id}: {id: string}) {
      const entry = mockFiles.get(id) ?? {values: new Map()};
      mockFiles.set(id, entry);
      this.values = entry.values;
    }
    set(key: string, value: unknown) {
      this.values.set(key, value);
    }
    getString(key: string) {
      return this.values.get(key);
    }
    contains(key: string) {
      return this.values.has(key);
    }
    delete(key: string) {
      this.values.delete(key);
    }
    getAllKeys() {
      return [...this.values.keys()];
    }
    clearAll() {
      this.values.clear();
    }
  },
}));

const ticket = (id: string) => ({
  id,
  orderId: `order-${id}`,
  movieTitle: 'Nine',
  cinemaName: 'Central Cinemas',
  startsAt: '2027-01-02T18:00:00',
  format: '2D' as const,
  seats: ['E5', 'E6'],
  total: 42000,
  secret: `secret-${id}`,
});

const saved = (tickets: unknown[], cityId: string | null = 'blr') =>
  JSON.stringify({state: {cityId, tickets, pendingOrder: null}, version: 0});

const seed = (id: string, values: Record<string, string>) =>
  mockFiles.set(id, {values: new Map(Object.entries(values))});

const read = (id: string) =>
  Object.fromEntries(mockFiles.get(id)?.values ?? new Map());

// A start of the app: the modules read the files of the device again.
const launch = () => {
  jest.resetModules();
  const {default: storage} =
    require('../src/shared/lib/storage') as typeof import('../src/shared/lib/storage');
  const {useBookingStore} =
    require('../src/entities/booking') as typeof import('../src/entities/booking');
  return {
    storage,
    tickets: () => useBookingStore.getState().tickets,
    useBookingStore,
  };
};

beforeEach(() => {
  mockFiles.clear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

test('an upgrade moves the tickets of the device to the vault of the account', () => {
  seed('app-storage', {id: 'A'});
  seed('zustand-storage', {
    'booking-store': saved([ticket('1')]),
    'theme-store': 'theme',
  });

  const app = launch();

  expect(app.tickets()).toEqual([ticket('1')]);
  expect(read('vault-A')).toEqual({'booking-store': saved([ticket('1')])});
  expect(read('zustand-storage')).toEqual({'theme-store': 'theme'});
});

test('an interrupted upgrade does not replace the tickets in the vault', () => {
  seed('app-storage', {id: 'A'});
  seed('zustand-storage', {'booking-store': saved([])});
  seed('vault-A', {'booking-store': saved([ticket('1')])});

  expect(launch().tickets()).toEqual([ticket('1')]);
});

test('a sign-out empties the screen and keeps the tickets for the account', () => {
  const app = launch();
  app.storage.setUserStorageInstance('A');
  app.useBookingStore.getState().setCity('blr');
  app.useBookingStore.getState().confirm(ticket('1'));
  const before = read('vault-A');

  app.storage.clearSession();

  expect(app.useBookingStore.getState()).toMatchObject({
    cityId: null,
    tickets: [],
  });
  expect(read('vault-A')).toEqual(before);

  app.storage.setUserStorageInstance('A');

  expect(app.useBookingStore.getState()).toMatchObject({
    cityId: 'blr',
    tickets: [ticket('1')],
  });
});

test('a ticket that is saved while signed out goes to no vault', () => {
  const app = launch();

  app.useBookingStore.getState().confirm(ticket('1'));

  expect([...mockFiles.keys()].filter(id => id.startsWith('vault'))).toEqual(
    [],
  );
});

test('the next account does not see the tickets of the last account', () => {
  const app = launch();
  app.storage.setUserStorageInstance('A');
  app.useBookingStore.getState().confirm(ticket('1'));

  // With no sign-out between the two accounts.
  app.storage.setUserStorageInstance('B');

  expect(app.tickets()).toEqual([]);
  app.useBookingStore.getState().confirm(ticket('2'));
  expect(
    JSON.parse(String(read('vault-A')['booking-store'])).state.tickets,
  ).toEqual([ticket('1')]);
  expect(
    JSON.parse(String(read('vault-B')['booking-store'])).state.tickets,
  ).toEqual([ticket('2')]);
});

test('the tickets are there after a restart', () => {
  const first = launch();
  first.storage.setUserStorageInstance('A');
  first.useBookingStore.getState().confirm(ticket('1'));

  expect(launch().tickets()).toEqual([ticket('1')]);
});

test('a full erase of the app also erases the open vault', () => {
  const app = launch();
  app.storage.setUserStorageInstance('A');
  app.useBookingStore.getState().confirm(ticket('1'));

  app.storage.clearAll();

  expect(read('vault-A')).toEqual({});
});
