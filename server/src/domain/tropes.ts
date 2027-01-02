// The start of the controlled vocabulary of micro-tropes. The model can
// select from this list only, so a tag is always one that the filters know.
// The design plans about 300 tags: add to this list, and raise
// TROPES_VERSION so that the pipeline tags the movies again.
export const TROPES_VERSION = 1;

export const TROPE_VOCABULARY = [
  'rain-soaked',
  'claustrophobic',
  'slow-burn',
  'synth-score',
  'neon-lit',
  'one-location',
  'unreliable-narrator',
  'heist-gone-wrong',
  'found-family',
  'chosen-one',
  'time-loop',
  'locked-room-mystery',
  'whodunit',
  'small-town-secrets',
  'road-trip',
  'coming-of-age',
  'fish-out-of-water',
  'enemies-to-lovers',
  'slow-dance-romance',
  'star-crossed',
  'revenge-quest',
  'last-job',
  'mentor-and-rookie',
  'lone-wolf',
  'reluctant-hero',
  'antihero-lead',
  'ensemble-cast',
  'bottle-episode-feel',
  'real-time',
  'nonlinear-timeline',
  'twist-ending',
  'ambiguous-ending',
  'bittersweet-ending',
  'downer-ending',
  'feel-good',
  'cozy',
  'melancholic',
  'dread-building',
  'paranoid',
  'dreamlike',
  'surreal',
  'gritty',
  'grounded-sci-fi',
  'space-isolation',
  'dystopian-city',
  'post-apocalyptic',
  'man-vs-nature',
  'survival',
  'body-horror',
  'haunted-house',
  'folk-horror',
  'creature-feature',
  'psychological-thriller',
  'courtroom',
  'political-intrigue',
  'conspiracy',
  'cat-and-mouse',
  'undercover',
  'corrupt-cops',
  'gangland',
  'underdog-sports',
  'training-montage',
  'music-driven',
  'dance-numbers',
  'needle-drops',
  'orchestral-score',
  'minimal-dialogue',
  'talky',
  'dark-comedy',
  'satire',
  'deadpan',
  'slapstick',
  'buddy-duo',
  'family-drama',
  'generational-saga',
  'grief',
  'redemption-arc',
  'fall-from-grace',
  'class-divide',
  'period-piece',
  'war-is-hell',
  'epic-scale',
  'intimate-scale',
  'monsoon',
  'night-city',
  'desert',
  'snowbound',
  'coastal',
  'train-journey',
  'festival-backdrop',
] as const;

const KNOWN = new Set<string>(TROPE_VOCABULARY);

export const MAX_TROPES = 8;

// Keeps the tags of the vocabulary, each one time, in the order of the model.
export const keepKnownTropes = (candidates: unknown): string[] => {
  if (!Array.isArray(candidates)) {
    return [];
  }
  const kept: string[] = [];
  candidates.forEach(candidate => {
    const tag = typeof candidate === 'string' ? candidate.trim().toLowerCase() : '';
    if (KNOWN.has(tag) && !kept.includes(tag)) {
      kept.push(tag);
    }
  });
  return kept.slice(0, MAX_TROPES);
};
