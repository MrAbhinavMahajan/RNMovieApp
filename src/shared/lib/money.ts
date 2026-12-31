import {getLocale} from './i18n';

// Amounts are whole paise, so sums have no rounding error.
export type Paise = number;

export const formatMoney = (amount: Paise): string =>
  new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100);
