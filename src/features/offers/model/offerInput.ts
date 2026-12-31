export const BIN_LENGTH = 6;

// Only digits, and never more than the 6 that identify the bank.
export const cleanBin = (text: string): string =>
  text.replace(/\D/g, '').slice(0, BIN_LENGTH);

export const isCompleteBin = (bin: string): boolean =>
  bin.length === BIN_LENGTH;
