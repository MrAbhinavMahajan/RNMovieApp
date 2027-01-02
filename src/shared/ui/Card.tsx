import React from 'react';
import {View, ViewProps} from 'react-native';
import {useCardStyle} from '@shared/theme/useCardStyle';

// The raised box of a summary, a ticket, a review. A style can change each
// value of the box.
export const Card = ({style, ...rest}: ViewProps) => (
  <View style={[useCardStyle(), style]} {...rest} />
);
