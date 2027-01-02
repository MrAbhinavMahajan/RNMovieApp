// Reciprocal rank fusion: an item gets 1 / (k + rank) from each list that
// has it, and the sum gives the order. A list is in order, the best first.
export const RRF_K = 60;

export const fuseRanks = <Id extends string | number>(lists: Id[][], k: number = RRF_K): Id[] => {
  const scores = new Map<Id, number>();
  lists.forEach(list =>
    list.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
    }),
  );
  // With the same score, the first item that came in stays first.
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
};
