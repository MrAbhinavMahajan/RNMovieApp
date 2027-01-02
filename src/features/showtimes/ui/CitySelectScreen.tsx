import React from 'react';
import {StyleSheet} from 'react-native';
import {useBookingStore} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {touchTarget} from '@shared/theme/themes';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {QueryView} from '@shared/ui/QueryView';
import {RadioRow} from '@shared/ui/RadioRow';
import {Skeletons} from '@shared/ui/Skeleton';
import {useCities} from '../api/showtimesApi';

const SKELETON_COUNT = 4;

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
      <QueryView
        query={cities}
        skeleton={<Skeletons count={SKELETON_COUNT} style={styles.skeleton} />}>
        {items =>
          items.map(city => (
            <RadioRow
              key={city.id}
              label={city.name}
              variant="title"
              checked={city.id === cityId}
              onPress={() => {
                setCity(city.id);
                onSelected();
              }}
            />
          ))
        }
      </QueryView>
    </FlowScreen>
  );
};

const styles = StyleSheet.create({skeleton: {height: touchTarget}});
