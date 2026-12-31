import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {getZustandStateStorage} from '@shared/lib/storage';
import {
  CartLine,
  MenuItem,
  OfferRule,
  PendingOrder,
  SeatLock,
  SelectedSeat,
  Showtime,
  Ticket,
} from './model/types';

// The order that the user makes now. It is not saved: a seat lock does not
// survive a restart of the app.
export interface Draft {
  showtime: Showtime;
  movieTitle: string;
  seats: SelectedSeat[];
  lock: SeatLock | null;
  cart: CartLine[];
  offer: OfferRule | null;
  // The number of declined payments. It is part of the idempotency key.
  attempt: number;
  isPaying: boolean;
}

interface BookingStore {
  cityId: string | null;
  // Saved on the device, so a ticket opens with no network.
  tickets: Ticket[];
  pendingOrder: (PendingOrder & {movieTitle: string}) | null;
  draft: Draft | null;
  setCity: (cityId: string) => void;
  startDraft: (showtime: Showtime, movieTitle: string) => void;
  updateDraft: (change: Partial<Draft>) => void;
  setQuantity: (item: MenuItem, quantity: number) => void;
  confirm: (ticket: Ticket) => void;
  setPending: (order: BookingStore['pendingOrder']) => void;
  reset: () => void;
}

export const useBookingStore = create<BookingStore>()(
  persist(
    (set, get) => ({
      cityId: null,
      tickets: [],
      pendingOrder: null,
      draft: null,
      setCity: cityId => set({cityId}),
      startDraft: (showtime, movieTitle) =>
        set({
          draft: {
            showtime,
            movieTitle,
            seats: [],
            lock: null,
            cart: [],
            offer: null,
            attempt: 0,
            isPaying: false,
          },
        }),
      updateDraft: change => {
        const {draft} = get();
        if (draft) {
          set({draft: {...draft, ...change}});
        }
      },
      setQuantity: (item, quantity) => {
        const {draft, updateDraft} = get();
        const others = (draft?.cart ?? []).filter(
          line => line.item.id !== item.id,
        );
        updateDraft({
          cart: quantity > 0 ? [...others, {item, quantity}] : others,
        });
      },
      // The ticket is saved, and the order in progress ends.
      confirm: ticket =>
        set(state => ({
          tickets: [
            ticket,
            ...state.tickets.filter(other => other.id !== ticket.id),
          ],
          pendingOrder: null,
          draft: null,
        })),
      setPending: pendingOrder => set({pendingOrder, draft: null}),
      reset: () =>
        set({cityId: null, tickets: [], pendingOrder: null, draft: null}),
    }),
    {
      name: 'booking-store',
      storage: createJSONStorage(() => getZustandStateStorage()),
      partialize: ({cityId, tickets, pendingOrder}) => ({
        cityId,
        tickets,
        pendingOrder,
      }),
    },
  ),
);

export const useDraft = (): Draft | null =>
  useBookingStore(state => state.draft);
