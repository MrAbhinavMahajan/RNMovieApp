// The fields of a list item, so a search result can show with no request
// to TMDB.
export const migration002 = (): string => `
ALTER TABLE movies_enriched ADD COLUMN poster_path text;
ALTER TABLE movies_enriched ADD COLUMN vote_average real;
`;
