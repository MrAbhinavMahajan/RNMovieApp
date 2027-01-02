import React from 'react';
import {StyleSheet, TextInput, TextInputProps, View} from 'react-native';
import {radius, spacing, stroke, touchTarget} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from './Text';

type TextFieldProps = Pick<
  TextInputProps,
  'value' | 'onChangeText' | 'keyboardType' | 'maxLength' | 'autoCapitalize'
> & {label: string; help?: string};

export const TextField = ({label, help, ...input}: TextFieldProps) => {
  const {colors, typography} = useTheme();
  return (
    <View style={styles.field}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        autoCorrect={false}
        maxFontSizeMultiplier={2}
        placeholderTextColor={colors.text.secondary}
        style={[
          styles.input,
          typography.body,
          {color: colors.text.primary, borderColor: colors.text.primary},
        ]}
        {...input}
      />
      {help !== undefined && (
        <Text variant="caption" color="secondary">
          {help}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  field: {gap: spacing.xs},
  input: {
    minHeight: touchTarget,
    borderWidth: stroke.thin,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
});
