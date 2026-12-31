import React from 'react';
import {StyleSheet} from 'react-native';
import {useBookingStore} from '@entities/booking';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Icon} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useCities} from '../api/showtimesApi';

const SKELETONS = [0, 1, 2, 3];
const ROW_HEIGHT = 44;

type CitySelectScreenProps = {onSelected: () => void; onBack: () => void};

export const CitySelectScreen = ({
  onSelected,
  onBack,
}: CitySelectScreenProps) => {
  const cities = useCities();
  const cityId = useBookingStore(state => state.cityId);
  const setCity = useBookingStore(state => state.setCity);
  return (
    <FlowScreen title={t('booking.city.title')} onBack={onBack}>
      {isLoadError(cities) ? (
        <ErrorView onRetry={cities.refetch} />
      ) : cities.data === undefined ? (
        SKELETONS.map(key => <Skeleton key={key} style={styles.skeleton} />)
      ) : (
        cities.data.map(city => (
          <Pressable
            key={city.id}
            accessibilityRole="radio"
            accessibilityLabel={city.name}
            accessibilityState={{checked: city.id === cityId}}
            onPress={() => {
              setCity(city.id);
              onSelected();
            }}
            style={styles.row}>
            <Icon
              name={
                city.id === cityId
                  ? 'radio-button-checked'
                  : 'radio-button-unchecked'
              }
            />
            <Text variant="title">{city.name}</Text>
          </Pressable>
        ))
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  skeleton: {height: ROW_HEIGHT},
});
