export type CreditRole = 'director' | 'dop' | 'composer' | 'editor' | 'writer' | 'cast';

// The crew jobs of TMDB that the Cinema DNA graph keeps.
const JOB_ROLES: Record<string, CreditRole> = {
  Director: 'director',
  'Director of Photography': 'dop',
  Cinematography: 'dop',
  'Original Music Composer': 'composer',
  Music: 'composer',
  Editor: 'editor',
  Screenplay: 'writer',
  Writer: 'writer',
  Story: 'writer',
};

export const roleOfJob = (job: string): CreditRole | null => JOB_ROLES[job] ?? null;

export const TOP_CAST = 10;

// TMDB keywords that say that a scene comes during or after the credits.
const MID = 'duringcreditsstinger';
const END = 'aftercreditsstinger';

export type PostCredits = 'none' | 'mid' | 'end' | 'both' | 'unknown';

// 'unknown' and not 'none' when no keyword exists: a movie without the
// keyword can have a scene that no one tagged.
export const postCreditsOf = (keywords: string[]): PostCredits => {
  const names = new Set(keywords.map(keyword => keyword.toLowerCase().replace(/\s+/g, '')));
  const mid = names.has(MID);
  const end = names.has(END);
  if (mid && end) {
    return 'both';
  }
  if (mid) {
    return 'mid';
  }
  return end ? 'end' : 'unknown';
};
