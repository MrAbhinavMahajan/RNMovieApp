export type Rgb = [number, number, number];
export type Lab = [number, number, number];

export interface Swatch {
  hex: string;
  lab: Lab;
  weight: number;
}

export const SWATCH_COUNT = 5;

const toLinear = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const labCurve = (value: number): number =>
  value > 216 / 24389 ? Math.cbrt(value) : ((24389 / 27) * value + 16) / 116;

// sRGB to CIE Lab with the D65 white point.
export const rgbToLab = ([r, g, b]: Rgb): Lab => {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const x = labCurve((lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047);
  const y = labCurve(lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175);
  const z = labCurve((lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

const hex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

const distance = (a: Lab, b: Lab): number =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// k-means in Lab. The start points are spread over the pixels sorted by
// lightness, so the same image always gives the same swatches.
export const extractSwatches = (
  pixels: Rgb[],
  count: number = SWATCH_COUNT,
  iterations = 12,
): Swatch[] => {
  if (pixels.length === 0) {
    return [];
  }
  const points = pixels.map(rgb => ({rgb, lab: rgbToLab(rgb)}));
  const sorted = [...points].sort((a, b) => a.lab[0] - b.lab[0]);
  let centers: Lab[] = Array.from({length: count}, (_, index) => {
    const at = Math.floor(((index + 0.5) / count) * sorted.length);
    return sorted[Math.min(at, sorted.length - 1)]!.lab;
  });
  let assignment = new Array<number>(points.length).fill(0);
  for (let round = 0; round < iterations; round++) {
    assignment = points.map(point => {
      let best = 0;
      let bestDistance = Infinity;
      centers.forEach((center, index) => {
        const d = distance(point.lab, center);
        if (d < bestDistance) {
          bestDistance = d;
          best = index;
        }
      });
      return best;
    });
    centers = centers.map((center, index) => {
      const members = points.filter((_, at) => assignment[at] === index);
      if (members.length === 0) {
        return center;
      }
      return [0, 1, 2].map(
        axis => members.reduce((sum, member) => sum + member.lab[axis]!, 0) / members.length,
      ) as Lab;
    });
  }
  const swatches = centers
    .map((center, index) => {
      const members = points.filter((_, at) => assignment[at] === index);
      if (members.length === 0) {
        return null;
      }
      const rgb = [0, 1, 2].map(
        axis => members.reduce((sum, member) => sum + member.rgb[axis]!, 0) / members.length,
      ) as Rgb;
      return {hex: hex(rgb), lab: center, weight: members.length / points.length};
    })
    .filter((swatch): swatch is Swatch => swatch !== null)
    .sort((a, b) => b.weight - a.weight);
  return swatches;
};

export const MOODS = [
  'neon-noir',
  'warm-pastel',
  'desaturated-mono',
  'teal-orange',
  'golden-hour',
  'cold-steel',
  'earthy',
  'high-key',
  'low-key',
  'vivid',
] as const;
export type Mood = (typeof MOODS)[number];

const chroma = (lab: Lab): number => Math.hypot(lab[1], lab[2]);
// The hue angle in degrees: 0 red, 90 yellow, 180 green, 270 blue.
const hue = (lab: Lab): number => ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360;

// Names the visual mood of a palette with rules on lightness, chroma and
// hue. The first rule that matches gives the mood.
export const classifyMood = (swatches: Swatch[]): Mood => {
  if (swatches.length === 0) {
    return 'desaturated-mono';
  }
  const weighted = (read: (swatch: Swatch) => number): number =>
    swatches.reduce((sum, swatch) => sum + read(swatch) * swatch.weight, 0);
  const lightness = weighted(swatch => swatch.lab[0]);
  const meanChroma = weighted(swatch => chroma(swatch.lab));
  const share = (test: (swatch: Swatch) => boolean): number =>
    swatches.filter(test).reduce((sum, swatch) => sum + swatch.weight, 0);
  const colored = (swatch: Swatch) => chroma(swatch.lab) >= 8;
  const inHue = (from: number, to: number) => (swatch: Swatch) =>
    colored(swatch) && hue(swatch.lab) >= from && hue(swatch.lab) < to;
  // Orange and yellow. Red and pink count as magenta, the color of neon signs.
  const warm = share(inHue(20, 100));
  const cool = share(inHue(180, 300));
  const magenta = share(inHue(300, 360)) + share(inHue(0, 20));
  const neon = share(swatch => chroma(swatch.lab) >= 45);

  if (meanChroma < 10) {
    return 'desaturated-mono';
  }
  if (warm >= 0.2 && cool >= 0.2) {
    return 'teal-orange';
  }
  if (lightness < 40 && neon >= 0.12 && (magenta >= 0.08 || cool >= 0.1)) {
    return 'neon-noir';
  }
  if (lightness >= 68 && meanChroma < 32 && warm >= 0.3) {
    return 'warm-pastel';
  }
  if (lightness >= 75) {
    return 'high-key';
  }
  if (warm >= 0.5 && lightness >= 45 && meanChroma >= 28) {
    return 'golden-hour';
  }
  if (cool >= 0.45 && meanChroma < 30) {
    return 'cold-steel';
  }
  if (warm >= 0.4 && meanChroma < 30) {
    return 'earthy';
  }
  if (lightness < 28) {
    return 'low-key';
  }
  return 'vivid';
};

// Five swatches as one vector of 15 numbers, for a search of the nearest
// palettes. A palette with fewer swatches repeats its last one.
export const moodVector = (swatches: Swatch[]): number[] => {
  if (swatches.length === 0) {
    return new Array<number>(SWATCH_COUNT * 3).fill(0);
  }
  return Array.from({length: SWATCH_COUNT}, (_, index) => {
    const swatch = swatches[Math.min(index, swatches.length - 1)]!;
    return [swatch.lab[0] / 100, swatch.lab[1] / 128, swatch.lab[2] / 128];
  }).flat();
};

// Takes at most `max` pixels of RGBA data, at even steps.
export const samplePixels = (rgba: Uint8Array, max = 4000): Rgb[] => {
  const total = Math.floor(rgba.length / 4);
  const step = Math.max(1, Math.floor(total / max));
  const pixels: Rgb[] = [];
  for (let index = 0; index < total; index += step) {
    pixels.push([rgba[index * 4]!, rgba[index * 4 + 1]!, rgba[index * 4 + 2]!]);
  }
  return pixels;
};
