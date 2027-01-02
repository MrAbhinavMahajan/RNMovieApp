// The offers that count as streaming, as a list for `offer IN`: a rental and
// a purchase do not.
export const STREAMING_OFFERS = "('flatrate', 'free', 'ads')";

export const escapeLike = (text: string): string =>
  text.replace(/[\\%_]/g, character => `\\${character}`);

// The LIKE pattern of a name that can be a part of a longer name.
export const likePattern = (name: string): string => `%${escapeLike(name)}%`;
