import React from 'react';
import {formatDate, t} from '@shared/lib/i18n';
import {Text} from '@shared/ui/Text';

type MovieMetaProps = {releaseDate: string | null; rating: number};

export const MovieMeta = ({releaseDate, rating}: MovieMetaProps) => {
  const date = releaseDate ? formatDate(releaseDate) : undefined;
  const score = rating > 0 ? rating.toFixed(1) : undefined;
  if (!date && !score) {
    return null;
  }
  return (
    <Text
      color="secondary"
      accessibilityLabel={[date, score && `${t('movies.rating')} ${score}`]
        .filter(Boolean)
        .join(', ')}>
      {[date, score && `★ ${score}`].filter(Boolean).join(' · ')}
    </Text>
  );
};
