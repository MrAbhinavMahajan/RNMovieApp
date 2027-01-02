import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  ImageStyle,
  StyleProp,
  StyleSheet,
  View,
} from 'react-native';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from './Text';

type RemoteImageProps = {
  uri: string | null;
  fallback: string;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
};

// A spinner shows while the image loads. The fallback text shows when
// there is no image or the load fails.
export const RemoteImage = ({
  uri,
  fallback,
  style,
  accessibilityLabel,
}: RemoteImageProps) => {
  const {colors} = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(false);
  const showImage = uri !== null && uri !== failedUri;
  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.frame,
        {backgroundColor: colors.surface.elevated},
        style as StyleProp<object>,
      ]}>
      {showImage ? (
        <>
          <Image
            source={{uri}}
            style={StyleSheet.absoluteFill}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onError={() => setFailedUri(uri)}
          />
          {isLoading && <ActivityIndicator color={colors.text.secondary} />}
        </>
      ) : (
        <Text variant="display" color="secondary">
          {fallback}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {alignItems: 'center', justifyContent: 'center', overflow: 'hidden'},
});
