import React, {useMemo, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {Showtime} from '@entities/booking';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Pressable} from '@shared/ui/Pressable';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useCities, useShowtimes} from '../api/showtimesApi';
import {dateLabel, nextDates, timeLabel} from '../model/dates';
import {groupByCinema} from '../model/showtimes';

const DAYS = 5;
const SKELETONS = [0, 1, 2];
const CINEMA_SKELETON_HEIGHT = 96;

// The words that say why a showtime is not a usual one. Color is not the
// only sign.
const notes = (showtime: Showtime): string[] =>
  [
    showtime.availability === 'soldOut' && t('booking.showtimes.soldOut'),
    showtime.availability === 'filling' && t('booking.showtimes.filling'),
    showtime.demand === 'high' && t('booking.showtimes.highDemand'),
    showtime.seating === 'open' && t('booking.showtimes.open'),
  ].filter((note): note is string => typeof note === 'string');

type ShowtimesScreenProps = {
  movieId: number;
  title: string;
  cityId: string;
  onChangeCity: () => void;
  onSelect: (showtime: Showtime) => void;
  onBack: () => void;
};

export const ShowtimesScreen = ({
  movieId,
  title,
  cityId,
  onChangeCity,
  onSelect,
  onBack,
}: ShowtimesScreenProps) => {
  const {colors} = useTheme();
  const dates = useMemo(() => nextDates(Date.now(), DAYS), []);
  const [date, setDate] = useState(dates[0]);
  const showtimes = useShowtimes(movieId, cityId, date);
  const city = useCities().data?.find(item => item.id === cityId);

  return (
    <FlowScreen title={title} onBack={onBack}>
      <View style={styles.city}>
        <Text variant="title" accessibilityRole="header" style={styles.grow}>
          {city?.name ?? t('booking.showtimes.title')}
        </Text>
        <Button
          variant="secondary"
          label={t('booking.city.change')}
          onPress={onChangeCity}
        />
      </View>
      <ScrollView
        horizontal
        accessibilityRole="tablist"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        {dates.map(day => (
          <Pressable
            key={day}
            accessibilityRole="tab"
            accessibilityLabel={dateLabel(day)}
            accessibilityState={{selected: day === date}}
            onPress={() => setDate(day)}
            style={[
              styles.chip,
              day === date && styles.chipSelected,
              {
                borderColor:
                  day === date ? colors.action.primary : colors.border.subtle,
              },
            ]}>
            <Text>{dateLabel(day)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {isLoadError(showtimes) ? (
        <ErrorView onRetry={showtimes.refetch} />
      ) : showtimes.data === undefined ? (
        SKELETONS.map(key => <Skeleton key={key} style={styles.skeleton} />)
      ) : showtimes.data.length === 0 ? (
        <StateView title={t('booking.showtimes.empty')} />
      ) : (
        groupByCinema(showtimes.data).map(cinema => (
          <View key={cinema.cinemaId} style={styles.cinema}>
            <Text variant="title" accessibilityRole="header">
              {cinema.cinemaName}
            </Text>
            <View style={styles.chips}>
              {cinema.showtimes.map(showtime => {
                const isSoldOut = showtime.availability === 'soldOut';
                const details = [
                  showtime.format,
                  formatMoney(showtime.priceFrom),
                  ...notes(showtime),
                ];
                return (
                  <Pressable
                    key={showtime.id}
                    accessibilityLabel={[
                      cinema.cinemaName,
                      timeLabel(showtime.startsAt),
                      ...details,
                    ].join(', ')}
                    accessibilityState={{disabled: isSoldOut}}
                    disabled={isSoldOut}
                    onPress={() => onSelect(showtime)}
                    style={[
                      styles.chip,
                      styles.showtime,
                      {borderColor: colors.border.subtle},
                    ]}>
                    <Text
                      variant="title"
                      color={isSoldOut ? 'secondary' : 'primary'}>
                      {timeLabel(showtime.startsAt)}
                    </Text>
                    <Text variant="caption" color="secondary">
                      {details.join(' · ')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  city: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  grow: {flex: 1},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  chip: {
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  chipSelected: {borderWidth: 2},
  showtime: {alignItems: 'flex-start'},
  cinema: {gap: spacing.sm},
  skeleton: {height: CINEMA_SKELETON_HEIGHT},
});
