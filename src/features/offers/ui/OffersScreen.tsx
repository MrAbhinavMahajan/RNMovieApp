import React, {useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {
  Draft,
  LockBanner,
  OfferError,
  OrderSummary,
  bookingClient,
  priceOrder,
  useBookingStore,
  useLockSeconds,
} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {BIN_LENGTH, cleanBin, isCompleteBin} from '../model/offerInput';

type OffersScreenProps = {
  draft: Draft;
  onContinue: () => void;
  onSeatsTaken: () => void;
  onBack: () => void;
};

export const OffersScreen = ({
  draft,
  onContinue,
  onSeatsTaken,
  onBack,
}: OffersScreenProps) => {
  const {colors} = useTheme();
  const updateDraft = useBookingStore(state => state.updateDraft);
  const isHeld = useLockSeconds() > 0;
  const [promoCode, setPromoCode] = useState('');
  const [bin, setBin] = useState('');
  // The price with no offer is the amount that an offer must qualify for.
  const base = priceOrder(draft.seats, draft.cart, null);
  const price = priceOrder(draft.seats, draft.cart, draft.offer);

  const find = useMutation({
    networkMode: 'always',
    mutationFn: (query: {promoCode: string} | {bin: string}) =>
      bookingClient().findOffer(query, base.seats + base.food),
    onSuccess: offer => updateDraft({offer}),
  });
  const reason = find.error instanceof OfferError ? find.error.reason : null;

  return (
    <FlowScreen
      title={t('booking.offers.title')}
      onBack={onBack}
      footer={
        <>
          <OrderSummary price={price} />
          {isHeld && (
            <Button label={t('common.continue')} onPress={onContinue} />
          )}
        </>
      }>
      <LockBanner onSeatsTaken={onSeatsTaken} />
      {draft.offer !== null && (
        <>
          <Text variant="title" accessibilityLiveRegion="polite">
            {draft.offer.code}: {draft.offer.label}
          </Text>
          {!price.offerApplies && (
            <Text
              accessibilityRole="alert"
              style={{color: colors.status.danger}}>
              {t('booking.offers.dropped')}
            </Text>
          )}
          <Button
            variant="secondary"
            label={t('booking.offers.remove')}
            onPress={() => updateDraft({offer: null})}
          />
        </>
      )}
      <TextField
        label={t('booking.offers.promo')}
        value={promoCode}
        onChangeText={setPromoCode}
        autoCapitalize="characters"
      />
      <Button
        variant="secondary"
        label={t('booking.offers.apply.promo')}
        onPress={() => find.mutate({promoCode})}
        busy={find.isPending}
      />
      <TextField
        label={t('booking.offers.bin')}
        help={t('booking.offers.binHelp')}
        value={bin}
        onChangeText={text => setBin(cleanBin(text))}
        keyboardType="number-pad"
        maxLength={BIN_LENGTH}
      />
      {isCompleteBin(bin) && (
        <Button
          variant="secondary"
          label={t('booking.offers.apply.bin')}
          onPress={() => find.mutate({bin})}
          busy={find.isPending}
        />
      )}
      {find.isError && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{color: colors.status.danger}}>
          {t(
            reason
              ? `booking.offers.error.${reason}`
              : 'error.generic.subtitle',
          )}
        </Text>
      )}
    </FlowScreen>
  );
};
