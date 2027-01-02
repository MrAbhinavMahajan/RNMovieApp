import React, {useState} from 'react';
import {
  LockBanner,
  OfferError,
  Order,
  OrderSummary,
  priceOrder,
  useBookingStore,
  useIsHeld,
} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {ErrorText, Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {useFindOffer} from '../api/offerApi';
import {BIN_LENGTH, cleanBin, isCompleteBin} from '../model/offerInput';

type OffersScreenProps = {
  order: Order;
  onContinue: () => void;
  onSeatsTaken: () => void;
  onBack: () => void;
};

export const OffersScreen = ({
  order,
  onContinue,
  onSeatsTaken,
  onBack,
}: OffersScreenProps) => {
  const setOffer = useBookingStore(state => state.setOffer);
  const isHeld = useIsHeld();
  const [promoCode, setPromoCode] = useState('');
  const [bin, setBin] = useState('');
  // The price with no offer is the amount that an offer must qualify for.
  const base = priceOrder(order.seats, order.cart, null);
  const price = priceOrder(order.seats, order.cart, order.offer);

  const find = useFindOffer(base.seats + base.food);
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
      {order.offer !== null && (
        <>
          <Text variant="title" accessibilityLiveRegion="polite">
            {order.offer.code}: {order.offer.label}
          </Text>
          {!price.offerApplies && (
            <Text accessibilityRole="alert" color="danger">
              {t('booking.offers.dropped')}
            </Text>
          )}
          <Button
            variant="secondary"
            label={t('booking.offers.remove')}
            onPress={() => setOffer(null)}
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
        <ErrorText>
          {t(
            reason
              ? `booking.offers.error.${reason}`
              : 'error.generic.subtitle',
          )}
        </ErrorText>
      )}
    </FlowScreen>
  );
};
