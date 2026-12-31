import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {Pressable} from './Pressable';
import {Text} from './Text';

type ExpandableTextProps = {text: string; lines: number};

// A hidden copy without a line limit gives the full line count. The toggle
// shows only when the text is longer than the limit.
export const ExpandableText = ({text, lines}: ExpandableTextProps) => {
  const [isExpanded, setExpanded] = useState(false);
  const [lineCount, setLineCount] = useState(0);
  const label = t(isExpanded ? 'common.showLess' : 'common.showMore');
  return (
    <View>
      <Text numberOfLines={isExpanded ? undefined : lines}>{text}</Text>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}
        onTextLayout={event => setLineCount(event.nativeEvent.lines.length)}>
        {text}
      </Text>
      {lineCount > lines && (
        <Pressable
          accessibilityLabel={label}
          accessibilityState={{expanded: isExpanded}}
          onPress={() => setExpanded(value => !value)}
          style={styles.toggle}>
          <Text variant="caption" color="secondary">
            {label}
          </Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  measure: {position: 'absolute', left: 0, right: 0, opacity: 0},
  toggle: {alignSelf: 'flex-start', justifyContent: 'center'},
});
