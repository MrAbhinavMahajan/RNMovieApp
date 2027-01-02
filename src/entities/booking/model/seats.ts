import {Seat, SeatLayout, SeatRow, SelectedSeat} from './types';

export const MAX_SEATS = 8;

export const seatLabel = (seat: Seat): string => `${seat.row}${seat.number}`;

export const allSeats = (layout: SeatLayout): Seat[] =>
  layout.rows.flatMap(row => row.blocks.flat());

export const toSelectedSeats = (
  layout: SeatLayout,
  seatIds: string[],
): SelectedSeat[] =>
  allSeats(layout)
    .filter(seat => seatIds.includes(seat.id))
    .map(seat => ({id: seat.id, label: seatLabel(seat), price: seat.price}));

const OPEN_SEAT = 'open-';

// A ticket of open seating has no seat of the map: the label has its number.
export const ticketSeatLabel = (seatId: string): string =>
  seatId.startsWith(OPEN_SEAT)
    ? `Open ${seatId.slice(OPEN_SEAT.length)}`
    : seatId;

export const openSeats = (layout: SeatLayout, count: number): SelectedSeat[] =>
  Array.from({length: count}, (_, index) => {
    const id = `${OPEN_SEAT}${index + 1}`;
    return {id, label: ticketSeatLabel(id), price: layout.openPrice};
  });

const isFree = (seat: Seat | undefined, selected: Set<string>): boolean =>
  seat !== undefined && !seat.isSold && !selected.has(seat.id);

// The free seats that stay in the group of free seats around a seat. Sold
// seats, an aisle and the end of the row are the limits of the group.
const freeSeatsAround = (
  block: Seat[],
  index: number,
  selected: Set<string>,
): number => {
  let start = index;
  while (start > 0 && !block[start - 1].isSold) {
    start--;
  }
  let end = index;
  while (end < block.length - 1 && !block[end + 1].isSold) {
    end++;
  }
  return block.slice(start, end + 1).filter(seat => !selected.has(seat.id))
    .length;
};

// The orphan rule: a selection must not leave one free seat with a selected
// seat on one side and no free seat on the other side. An aisle and the end
// of a row count as "no free seat". The rule does not apply when one seat
// stays in the group whatever the user selects, for example 2 seats of 3.
// Returns the seats that would be orphans.
export const orphanSeats = (layout: SeatLayout, seatIds: string[]): Seat[] => {
  const selected = new Set(seatIds);
  return layout.rows.flatMap(row =>
    row.blocks.flatMap(block =>
      block.filter((seat, index) => {
        if (!isFree(seat, selected)) {
          return false;
        }
        const left = block[index - 1];
        const right = block[index + 1];
        const nextToSelection = [left, right].some(
          neighbour => neighbour !== undefined && selected.has(neighbour.id),
        );
        return (
          nextToSelection &&
          !isFree(left, selected) &&
          !isFree(right, selected) &&
          freeSeatsAround(block, index, selected) > 1
        );
      }),
    ),
  );
};

// A seat that auto-assign can give: free, with a full view, and not kept for
// a wheelchair user.
const isAssignable = (seat: Seat): boolean =>
  !seat.isSold && !seat.isObstructed && seat.kind !== 'wheelchair';

// The best rows are two thirds of the way back from the screen.
const rowScore = (rowIndex: number, rowCount: number): number =>
  Math.abs(rowIndex - Math.floor((rowCount * 2) / 3));

const center = (row: SeatRow): number => (row.blocks.flat().length + 1) / 2;

// Finds seats side by side for the group: in the best row, nearest the
// center, and without an orphan seat. Returns null when no row has them.
export const bestAvailable = (
  layout: SeatLayout,
  count: number,
): string[] | null => {
  let best: {score: number; seatIds: string[]} | null = null;
  layout.rows.forEach((row, rowIndex) => {
    row.blocks.forEach(block => {
      for (let start = 0; start + count <= block.length; start++) {
        const group = block.slice(start, start + count);
        const seatIds = group.map(seat => seat.id);
        if (
          !group.every(isAssignable) ||
          orphanSeats(layout, seatIds).length > 0
        ) {
          continue;
        }
        const middle = (group[0].number + group[count - 1].number) / 2;
        const score =
          rowScore(rowIndex, layout.rows.length) * 100 +
          Math.abs(middle - center(row));
        if (best === null || score < best.score) {
          best = {score, seatIds};
        }
      }
    });
  });
  return (best as {seatIds: string[]} | null)?.seatIds ?? null;
};
