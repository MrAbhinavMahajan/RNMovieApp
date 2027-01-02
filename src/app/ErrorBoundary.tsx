import React, {ComponentType, ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';
import {logError} from '@shared/lib/telemetry';
import {useTheme} from '@shared/theme/useTheme';
import {ErrorCard} from '@shared/ui/StateCard';

type Props = {children: ReactNode};

// The fallback can show with no screen behind it, so it has its own background.
const Fallback = ({onRetry}: {onRetry: () => void}) => {
  const {colors} = useTheme();
  return (
    <View style={[styles.fallback, {backgroundColor: colors.surface.canvas}]}>
      <ErrorCard onRetry={onRetry} />
    </View>
  );
};

export class ErrorBoundary extends React.Component<Props, {hasError: boolean}> {
  state = {hasError: false};

  static getDerivedStateFromError() {
    return {hasError: true};
  }

  componentDidCatch(error: Error) {
    logError(`Render failed: ${error.message}`);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return <Fallback onRetry={() => this.setState({hasError: false})} />;
  }
}

// An error in one screen must not remove the navigator and the other screens.
export const withErrorBoundary = <P extends object>(
  Screen: ComponentType<P>,
) => {
  const Bounded = (props: P) => (
    <ErrorBoundary>
      <Screen {...props} />
    </ErrorBoundary>
  );
  Bounded.displayName = `withErrorBoundary(${
    Screen.displayName ?? Screen.name
  })`;
  return Bounded;
};

const styles = StyleSheet.create({
  fallback: {flex: 1, justifyContent: 'center'},
});
