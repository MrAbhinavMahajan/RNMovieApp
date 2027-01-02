import React, {useMemo, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {Showtime} from '@entities/booking';
import {formatTime, t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Pressable} from '@shared/ui/Pressable';
import {QueryView} from '@shared/ui/QueryView';
import {Skeletons} from '@shared/ui/Skeleton';
import {StateCard} from '@shared/ui/StateCard';
import {Heading, Text} from '@shared/ui/Text';
import {useCities, useShowtimes} from '../api/showtimesApi';
import {dateLabel, nextDates} from '../model/dates';
import {groupByCinema} from '../model/showtimes';

const DAYS = 5;
const SKELETON_COUNT = 3;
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
        <Heading style={styles.grow}>
          {city?.name ?? t('booking.showtimes.title')}
        </Heading>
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
      <QueryView
        query={showtimes}
        skeleton={<Skeletons count={SKELETON_COUNT} style={styles.skeleton} />}>
        {items =>
          items.length === 0 ? (
            <StateCard icon="event-busy" title={t('booking.showtimes.empty')} />
          ) : (
            groupByCinema(items).map(cinema => (
              <View key={cinema.cinemaId} style={styles.cinema}>
                <Heading>{cinema.cinemaName}</Heading>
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
                          formatTime(showtime.startsAt),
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
                          {formatTime(showtime.startsAt)}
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
          )
        }
      </QueryView>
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
    borderWidth: stroke.thin,
    borderRadius: radius.md,
  },
  chipSelected: {borderWidth: stroke.thick},
  showtime: {alignItems: 'flex-start'},
  cinema: {gap: spacing.sm},
  skeleton: {height: CINEMA_SKELETON_HEIGHT},
});
