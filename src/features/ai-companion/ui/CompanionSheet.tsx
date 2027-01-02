import React, {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {trackEvent} from '@shared/lib/analytics';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {Pressable} from '@shared/ui/Pressable';
import {Sheet} from '@shared/ui/Sheet';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {useCompanionInfo} from '../api/companionApi';
import {useCompanionAnswer} from '../hooks/useCompanionAnswer';
import {creditsMessage, isBusy, refusalMessage} from '../model/companion';

type CompanionSheetProps = {
  movieId: number;
  visible: boolean;
  // True: a ticket of the user shows that the movie is seen.
  watched: boolean;
  onClose: () => void;
};

const QUESTION_MAX = 300;

// Before the show: the recap of the earlier movies and the credits scene.
// The questions have no spoilers until the user says that the movie is seen.
export const CompanionSheet = ({
  movieId,
  visible,
  watched,
  onClose,
}: CompanionSheetProps) => {
  const {colors} = useTheme();
  const info = useCompanionInfo(movieId, visible);
  const {answer, connection, ask, stop} = useCompanionAnswer(movieId);
  const [seen, setSeen] = useState(watched);
  const [question, setQuestion] = useState('');
  const busy = isBusy(answer);
  const lastSentence = answer?.sentences[answer.sentences.length - 1];

  useEffect(() => {
    if (visible) {
      trackEvent('companion_opened', {watched});
    }
  }, [visible, watched]);
  // iOS reads no live region, so each sentence is announced when it comes.
  useEffect(() => {
    if (lastSentence !== undefined) {
      AccessibilityInfo.announceForAccessibility(lastSentence);
    }
  }, [lastSentence]);

  const send = () => {
    const text = question.trim();
    if (text.length >= 2 && !busy) {
      ask(text, seen ? 'post' : 'pre', seen);
    }
  };

  return (
    <Sheet
      visible={visible}
      title={t('companion.title')}
      closeLabel={t('companion.close')}
      onClose={onClose}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {isLoadError(info) ? (
          <ErrorView onRetry={info.refetch} />
        ) : info.data === undefined ? (
          <Skeleton style={styles.skeleton} />
        ) : (
          <>
            {info.data.recap !== null && (
              <View style={styles.section}>
                <Text variant="title" accessibilityRole="header">
                  {t('companion.recap.title')}
                </Text>
                <Text>{info.data.recap.body}</Text>
              </View>
            )}
            <View style={styles.section}>
              <Text variant="title" accessibilityRole="header">
                {t('companion.credits.title')}
              </Text>
              <Text>{creditsMessage(info.data.postCredits)}</Text>
            </View>

            <View style={styles.section}>
              <Text variant="title" accessibilityRole="header">
                {t('companion.ask.title')}
              </Text>
              {!info.data.canAnswer ? (
                <Text color="secondary">{t('companion.unavailable')}</Text>
              ) : (
                <>
                  <View style={styles.modes} accessibilityRole="radiogroup">
                    <Chip
                      label={t('companion.mode.pre')}
                      selected={!seen}
                      onPress={() => setSeen(false)}
                    />
                    <Chip
                      label={t('companion.mode.post')}
                      selected={seen}
                      onPress={() => setSeen(true)}
                    />
                  </View>
                  {seen && (
                    <Text variant="caption" color="secondary">
                      {t('companion.mode.post.confirm')}
                    </Text>
                  )}
                  <TextField
                    label={t('companion.ask.label')}
                    value={question}
                    onChangeText={setQuestion}
                    maxLength={QUESTION_MAX}
                  />
                  {busy ? (
                    <Button
                      variant="secondary"
                      label={t('companion.ask.stop')}
                      onPress={stop}
                    />
                  ) : (
                    <Button label={t('companion.ask.action')} onPress={send} />
                  )}
                </>
              )}
            </View>

            {answer !== null && (
              <View style={styles.section} accessibilityLiveRegion="polite">
                {connection === 'offline' && busy && (
                  <Text color="secondary">{t('live.offline')}</Text>
                )}
                {answer.status === 'waiting' && (
                  <View style={styles.loading}>
                    <ActivityIndicator color={colors.text.primary} />
                    <Text color="secondary">
                      {t('companion.answer.loading')}
                    </Text>
                  </View>
                )}
                {answer.fallback && (
                  <Text variant="caption" color="secondary">
                    {t('companion.answer.fallback')}
                  </Text>
                )}
                {answer.sentences.map((sentence, index) => (
                  <Text key={`${index}-${sentence}`}>{sentence}</Text>
                ))}
                {answer.refusal !== null && (
                  <Text accessibilityRole="alert">
                    {refusalMessage(answer.refusal)}
                  </Text>
                )}
                {answer.citations.length > 0 && (
                  <View style={styles.sources}>
                    <Text variant="caption" color="secondary">
                      {t('companion.answer.sources')}
                    </Text>
                    {answer.citations.map(url => (
                      <Pressable
                        key={url}
                        accessibilityRole="link"
                        accessibilityLabel={url}
                        onPress={() => {
                          Linking.openURL(url).catch(() => undefined);
                        }}
                        style={styles.source}>
                        <Text
                          variant="caption"
                          numberOfLines={1}
                          style={{color: colors.action.primary}}>
                          {url}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {gap: spacing.lg, paddingVertical: spacing.md},
  section: {gap: spacing.sm},
  modes: {flexDirection: 'row', gap: spacing.sm},
  loading: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  sources: {gap: spacing.xs},
  source: {justifyContent: 'center'},
  skeleton: {height: 120},
});
