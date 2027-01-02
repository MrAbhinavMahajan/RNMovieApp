import {describe, expect, it} from 'vitest';
import {hashEmbedding} from '../src/adapters/embeddings';
import {postCreditsOf, roleOfJob} from '../src/domain/credits';
import {
  Rgb,
  classifyMood,
  extractSwatches,
  moodVector,
  rgbToLab,
  samplePixels,
} from '../src/domain/palette';
import {divergenceScore, parseScore} from '../src/domain/ratings';
import {keepKnownTropes} from '../src/domain/tropes';
import {issueToken, verifyToken} from '../src/http/auth';

const fill = (colors: Rgb[], each = 50): Rgb[] =>
  colors.flatMap(color => Array.from({length: each}, () => color));
const moodOf = (colors: Rgb[]) => classifyMood(extractSwatches(fill(colors)));

describe('ratings', () => {
  it('reads the score texts of OMDb', () => {
    expect(parseScore('7.8')).toBe(7.8);
    expect(parseScore('87%')).toBe(87);
    expect(parseScore('74/100')).toBe(74);
    expect(parseScore('N/A')).toBeNull();
    expect(parseScore(undefined)).toBeNull();
  });

  it('gives critics minus audience on a scale of 100', () => {
    // Critics (90 + 80) / 2 = 85. Audience (70 + 60) / 2 = 65.
    expect(divergenceScore({imdb: 7, tmdb: 6, tomatometer: 90, metascore: 80})).toBe(20);
    expect(divergenceScore({imdb: 9, tmdb: null, tomatometer: 40, metascore: null})).toBe(-50);
  });

  it('gives no score when one side has no rating', () => {
    expect(divergenceScore({imdb: null, tmdb: 7, tomatometer: null, metascore: null})).toBeNull();
    expect(divergenceScore({imdb: null, tmdb: null, tomatometer: 90, metascore: 80})).toBeNull();
  });
});

describe('credits', () => {
  it('maps the crew jobs that the graph keeps', () => {
    expect(roleOfJob('Director of Photography')).toBe('dop');
    expect(roleOfJob('Original Music Composer')).toBe('composer');
    expect(roleOfJob('Editor')).toBe('editor');
    expect(roleOfJob('Gaffer')).toBeNull();
  });

  it('reads the credits scene from the keywords, and unknown with no keyword', () => {
    expect(postCreditsOf(['aftercreditsstinger'])).toBe('end');
    expect(postCreditsOf(['duringcreditsstinger'])).toBe('mid');
    expect(postCreditsOf(['During Credits Stinger', 'aftercreditsstinger'])).toBe('both');
    expect(postCreditsOf(['heist'])).toBe('unknown');
  });
});

describe('palette', () => {
  it('converts the reference colors to Lab', () => {
    const [l, a, b] = rgbToLab([255, 255, 255]);
    expect(l).toBeCloseTo(100, 1);
    expect(Math.abs(a)).toBeLessThan(0.01);
    expect(Math.abs(b)).toBeLessThan(0.01);
    const red = rgbToLab([255, 0, 0]);
    expect(red[0]).toBeCloseTo(53.24, 1);
    expect(red[1]).toBeCloseTo(80.09, 1);
    expect(red[2]).toBeCloseTo(67.2, 1);
  });

  it('finds the colors of an image with their weights, the largest first', () => {
    const pixels = [
      ...fill([[255, 0, 0]], 60),
      ...fill([[0, 0, 255]], 30),
      ...fill([[0, 255, 0]], 10),
    ];
    const swatches = extractSwatches(pixels, 3);
    expect(swatches.map(swatch => swatch.hex)).toEqual(['#ff0000', '#0000ff', '#00ff00']);
    expect(swatches.map(swatch => swatch.weight)).toEqual([0.6, 0.3, 0.1]);
  });

  it('gives the same swatches for the same image', () => {
    const pixels: Rgb[] = Array.from({length: 500}, (_, index) => [
      (index * 37) % 256,
      (index * 91) % 256,
      (index * 13) % 256,
    ]);
    expect(extractSwatches(pixels)).toEqual(extractSwatches(pixels));
  });

  it('names the mood of a palette', () => {
    expect(
      moodOf([
        [30, 30, 30],
        [120, 120, 120],
        [220, 220, 220],
      ]),
    ).toBe('desaturated-mono');
    expect(
      moodOf([
        [14, 16, 30],
        [200, 30, 120],
        [40, 60, 200],
        [6, 6, 12],
      ]),
    ).toBe('neon-noir');
    expect(
      moodOf([
        [12, 40, 60],
        [20, 120, 140],
        [240, 150, 60],
        [8, 16, 24],
      ]),
    ).toBe('teal-orange');
    expect(
      moodOf([
        [236, 214, 196],
        [244, 190, 170],
        [250, 240, 228],
      ]),
    ).toBe('warm-pastel');
    expect(
      moodOf([
        [60, 80, 100],
        [90, 110, 130],
        [40, 56, 72],
      ]),
    ).toBe('cold-steel');
    expect(moodOf([])).toBe('desaturated-mono');
  });

  it('makes a vector of 15 numbers for each palette', () => {
    expect(moodVector(extractSwatches(fill([[255, 0, 0]])))).toHaveLength(15);
    expect(moodVector([])).toEqual(new Array(15).fill(0));
  });

  it('samples RGBA data at even steps', () => {
    const rgba = new Uint8Array(4 * 100).map((_, index) => index % 256);
    const pixels = samplePixels(rgba, 10);
    expect(pixels).toHaveLength(10);
    expect(pixels[1]).toEqual([40, 41, 42]);
  });
});

describe('micro-tropes', () => {
  it('keeps the tags of the vocabulary, each one time', () => {
    expect(
      keepKnownTropes(['Rain-Soaked', 'made-up-tag', 'slow-burn', 'rain-soaked', 42, null]),
    ).toEqual(['rain-soaked', 'slow-burn']);
    expect(keepKnownTropes('rain-soaked')).toEqual([]);
  });
});

describe('mock embeddings', () => {
  it('gives a vector of length 1 that is the same for the same text', () => {
    const vector = hashEmbedding('a rain-soaked mystery', 64);
    expect(vector).toHaveLength(64);
    expect(Math.hypot(...vector)).toBeCloseTo(1, 6);
    expect(hashEmbedding('a rain-soaked mystery', 64)).toEqual(vector);
    expect(Math.hypot(...hashEmbedding('', 64))).toBe(1);
  });
});

describe('session tokens', () => {
  const payload = {sub: 'tmdb:42', exp: 2000};

  it('accepts its own token before the end time only', () => {
    const token = issueToken(payload, 'secret');
    expect(verifyToken(token, 'secret', 1999)).toEqual(payload);
    expect(verifyToken(token, 'secret', 2000)).toBeNull();
  });

  it('refuses a changed token and a token of a different secret', () => {
    const token = issueToken(payload, 'secret');
    const [body, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify({sub: 'tmdb:1', exp: 9999})).toString('base64url');
    expect(verifyToken(`${forged}.${signature}`, 'secret', 0)).toBeNull();
    expect(verifyToken(`${body}.`, 'secret', 0)).toBeNull();
    expect(verifyToken(token, 'other', 0)).toBeNull();
    expect(verifyToken('', 'secret', 0)).toBeNull();
    expect(verifyToken('a.b.c', 'secret', 0)).toBeNull();
  });
});
