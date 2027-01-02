export interface SoundtrackTrack {
  title: string;
  artist: string;
  // Null: no source of previews is selected (decision 5 of the design).
  previewUrl: string | null;
  externalUrl: string | null;
}

// The source of soundtrack data. Spotify gives no preview URLs to new
// apps, and Genius has no audio, so no live implementation exists. The
// fixture lets the atmosphere slice be built against the final shape.
export interface MusicProvider {
  source: 'mock' | 'live';
  soundtrack: (tmdbId: number, title: string) => Promise<SoundtrackTrack[]>;
}

export const createMockMusicProvider = (): MusicProvider => ({
  source: 'mock',
  soundtrack: async (_tmdbId, title) =>
    ['Main Title', 'Night Drive', 'End Credits'].map(name => ({
      title: `${name} (from "${title}")`,
      artist: 'Fixture Orchestra',
      previewUrl: null,
      externalUrl: null,
    })),
});
