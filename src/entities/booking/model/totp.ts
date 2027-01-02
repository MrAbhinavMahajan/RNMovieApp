// A time-based one-time code (RFC 6238, HMAC-SHA-1). The ticket shows it, and
// the gate can check it with no network. The project has no crypto package,
// so SHA-1 is here. It is used only for this code, not to protect a secret.

const rotl = (value: number, bits: number): number =>
  (value << bits) | (value >>> (32 - bits));

type Mix = (b: number, c: number, d: number) => number;

const parity: Mix = (b, c, d) => b ^ c ^ d;

// The function and the constant of each group of 20 steps.
const ROUNDS: [mix: Mix, constant: number][] = [
  [(b, c, d) => (b & c) | (~b & d), 0x5a827999],
  [parity, 0x6ed9eba1],
  [(b, c, d) => (b & c) | (b & d) | (c & d), 0x8f1bbcdc],
  [parity, 0xca62c1d6],
];

export const sha1 = (message: number[]): number[] => {
  const bitLength = message.length * 8;
  const bytes = [...message, 0x80];
  while (bytes.length % 64 !== 56) {
    bytes.push(0);
  }
  for (let shift = 56; shift >= 0; shift -= 8) {
    bytes.push(shift >= 32 ? 0 : (bitLength >>> shift) & 0xff);
  }
  const hash = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const words = new Array<number>(80);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const at = offset + i * 4;
      words[i] =
        (bytes[at] << 24) |
        (bytes[at + 1] << 16) |
        (bytes[at + 2] << 8) |
        bytes[at + 3];
    }
    for (let i = 16; i < 80; i++) {
      words[i] = rotl(
        words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16],
        1,
      );
    }
    let [a, b, c, d, e] = hash;
    for (let i = 0; i < 80; i++) {
      const [mix, constant] = ROUNDS[Math.floor(i / 20)];
      const next = (rotl(a, 5) + mix(b, c, d) + e + constant + words[i]) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = next;
    }
    [a, b, c, d, e].forEach((value, i) => {
      hash[i] = (hash[i] + value) | 0;
    });
  }
  return hash.flatMap(word => [24, 16, 8, 0].map(s => (word >>> s) & 0xff));
};

const toBytes = (text: string): number[] =>
  Array.from(text, character => character.charCodeAt(0) & 0xff);

export const hmacSha1 = (key: number[], message: number[]): number[] => {
  const block = key.length > 64 ? sha1(key) : key;
  const padded = [...block, ...new Array<number>(64 - block.length).fill(0)];
  const inner = sha1([...padded.map(byte => byte ^ 0x36), ...message]);
  return sha1([...padded.map(byte => byte ^ 0x5c), ...inner]);
};

export const TOTP_STEP_SECONDS = 30;
const DIGITS = 6;

export const totp = (secret: string, timeMs: number): string => {
  let counter = Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS);
  const message = new Array<number>(8).fill(0);
  for (let i = 7; i >= 0; i--) {
    message[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }
  const mac = hmacSha1(toBytes(secret), message);
  const offset = mac[19] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) |
    (mac[offset + 1] << 16) |
    (mac[offset + 2] << 8) |
    mac[offset + 3];
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
};

export const secondsToNextCode = (timeMs: number): number =>
  TOTP_STEP_SECONDS - (Math.floor(timeMs / 1000) % TOTP_STEP_SECONDS);
