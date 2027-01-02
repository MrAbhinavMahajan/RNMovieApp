import React, {ReactNode} from 'react';
import {Linking, StyleProp, StyleSheet, ViewStyle} from 'react-native';
import {Pressable} from './Pressable';

// The promise rejects when no app can open the URL.
export const openExternally = (url: string): void => {
  Linking.openURL(url).catch(() => undefined);
};

type ExternalLinkProps = {
  url: string;
  // What a screen reader says.
  label: string;
  // Runs before the URL opens.
  onOpen?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// A control that opens a URL outside the app.
export const ExternalLink = ({
  url,
  label,
  onOpen,
  style,
  children,
}: ExternalLinkProps) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={label}
    onPress={() => {
      onOpen?.();
      openExternally(url);
    }}
    style={[styles.link, style]}>
    {children}
  </Pressable>
);

const styles = StyleSheet.create({link: {justifyContent: 'center'}});
