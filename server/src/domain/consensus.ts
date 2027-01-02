// The scoring of a room: pure functions, so the same answers of the group
// give the same picks with or without the model.

export interface Candidate {
  tmdbId: number;
  // The vibe embedding of the movie. Null: the movie has none.
  vector: number[] | null;
  tropes: string[];
}

export interface Voter {
  id: string;
  // The embedding of the vibes that the participant selected.
  chipVector: number[] | null;
  // The answers to the cards: 1 for yes, -1 for no.
  votes: Map<number, 1 | -1>;
}

export interface Pick {
  tmdbId: number;
  // The fit of each voter, in the order of the voters, 0 to 1.
  fits: number[];
  minFit: number;
  meanFit: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const cosine = (a: number[], b: number[]): number => {
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    dot += a[index]! * b[index]!;
    aa += a[index]! ** 2;
    bb += b[index]! ** 2;
  }
  return aa === 0 || bb === 0 ? 0 : dot / Math.sqrt(aa * bb);
};

const jaccard = (a: string[], b: string[]): number => {
  if (a.length === 0 || b.length === 0) {
    return 0;
  }
  const other = new Set(b);
  const shared = a.filter(tag => other.has(tag)).length;
  return shared / (a.length + b.length - shared);
};

// How well a movie fits one voter. An answer to the card of the movie has
// the most weight. For a different movie, the answers count by the tropes
// that the movie shares with the cards that the voter liked and did not like.
export const fitOf = (voter: Voter, candidate: Candidate, byId: Map<number, Candidate>): number => {
  const chip =
    voter.chipVector && candidate.vector
      ? clamp01((cosine(voter.chipVector, candidate.vector) + 1) / 2)
      : 0.5;
  const direct = voter.votes.get(candidate.tmdbId);
  if (direct !== undefined) {
    return 0.3 * chip + 0.7 * (direct === 1 ? 1 : 0);
  }
  let liked = 0;
  let disliked = 0;
  voter.votes.forEach((verdict, tmdbId) => {
    const card = byId.get(tmdbId);
    if (!card) {
      return;
    }
    const similarity = jaccard(candidate.tropes, card.tropes);
    if (verdict === 1) {
      liked = Math.max(liked, similarity);
    } else {
      disliked = Math.max(disliked, similarity);
    }
  });
  return 0.6 * chip + 0.4 * clamp01(0.5 + 0.5 * (liked - disliked));
};

// True when `a` is at least as good as `b` for each voter and better for one.
const dominates = (a: number[], b: number[]): boolean =>
  a.every((value, index) => value >= b[index]!) && a.some((value, index) => value > b[index]!);

const order = (a: Pick, b: Pick): number =>
  b.minFit - a.minFit || b.meanFit - a.meanFit || a.tmdbId - b.tmdbId;

// The best movies for the group. A movie that a different movie dominates
// is not a pick while a movie of the Pareto front is free. In the front, the
// order is the fit of the voter with the lowest fit, then the mean.
export const rankPicks = (candidates: Candidate[], voters: Voter[], count = 3): Pick[] => {
  if (voters.length === 0) {
    return [];
  }
  const byId = new Map(candidates.map(candidate => [candidate.tmdbId, candidate]));
  const scored = candidates.map((candidate): Pick => {
    const fits = voters.map(voter => fitOf(voter, candidate, byId));
    return {
      tmdbId: candidate.tmdbId,
      fits,
      minFit: Math.min(...fits),
      meanFit: fits.reduce((sum, fit) => sum + fit, 0) / fits.length,
    };
  });
  const front = scored.filter(pick => !scored.some(other => dominates(other.fits, pick.fits)));
  const inFront = new Set(front.map(pick => pick.tmdbId));
  const rest = scored.filter(pick => !inFront.has(pick.tmdbId));
  return [...front.sort(order), ...rest.sort(order)].slice(0, count);
};

// The cards of a room: the movies with the best rating, one mood after the
// other, so the cards are not all of one kind.
export const dealDeck = <Movie extends {tmdbId: number; mood: string | null; rating: number}>(
  movies: Movie[],
  size = 6,
): Movie[] => {
  const groups = new Map<string, Movie[]>();
  [...movies]
    .sort((a, b) => b.rating - a.rating || a.tmdbId - b.tmdbId)
    .forEach(movie => {
      const mood = movie.mood ?? '';
      groups.set(mood, [...(groups.get(mood) ?? []), movie]);
    });
  const deck: Movie[] = [];
  const lists = [...groups.values()];
  for (let round = 0; deck.length < size && lists.some(list => list.length > round); round++) {
    lists.forEach(list => {
      const movie = list[round];
      if (movie && deck.length < size) {
        deck.push(movie);
      }
    });
  }
  return deck;
};
