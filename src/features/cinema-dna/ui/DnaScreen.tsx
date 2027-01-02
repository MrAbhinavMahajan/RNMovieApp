import type {GraphNode} from '@contracts';
import React, {useEffect, useState} from 'react';
import {AccessibilityInfo, ScrollView, StyleSheet, View} from 'react-native';
import {OpenMovie} from '@entities/movie';
import {trackEvent} from '@shared/lib/analytics';
import {isLoadError} from '@shared/lib/feed';
import {fill, t} from '@shared/lib/i18n';
import {useScreenReader} from '@shared/lib/useScreenReader';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {AttributionFooter} from '@shared/ui/AttributionFooter';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {Pressable} from '@shared/ui/Pressable';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {
  useGraphNode,
  useGraphPath,
  useGraphSearch,
  useTaste,
} from '../api/dnaApi';
import {
  DnaTab,
  groupByRole,
  parseNodeKey,
  roleLabel,
  rolesLabel,
} from '../model/dna';
import {GraphView} from './GraphView';

type DnaScreenProps = {
  // The node that the screen opens on: 'movie:9001'. Undefined: the taste tab.
  startKey?: string;
  startLabel?: string;
  // The rated and favorite movies of the user. Undefined: not read yet.
  tasteMovieIds: number[] | undefined;
  onOpenMovie: OpenMovie;
  onBack: () => void;
};

const TABS: DnaTab[] = ['explore', 'path', 'taste'];

const NodeRow = ({
  node,
  detail,
  label,
  onPress,
}: {
  node: GraphNode;
  detail?: string;
  label: string;
  onPress: () => void;
}) => {
  const {colors} = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, {borderColor: colors.border.subtle}]}>
      <Text>{node.label}</Text>
      {detail !== undefined && detail !== '' && (
        <Text variant="caption" color="secondary">
          {detail}
        </Text>
      )}
    </Pressable>
  );
};

const Explore = ({
  nodeKey,
  onSelect,
  onOpenMovie,
}: {
  nodeKey: string;
  onSelect: (node: GraphNode) => void;
  onOpenMovie: OpenMovie;
}) => {
  const screenReader = useScreenReader();
  // The list is the first view for a screen reader. Each user can change it.
  const [asList, setAsList] = useState<boolean | null>(null);
  const showList = asList ?? screenReader;
  const parsed = parseNodeKey(nodeKey) ?? {type: 'movie' as const, id: 0};
  const graph = useGraphNode(parsed.type, parsed.id);
  const center = graph.data?.center;

  useEffect(() => {
    if (center) {
      AccessibilityInfo.announceForAccessibility(center.label);
    }
  }, [center]);

  if (isLoadError(graph)) {
    return <ErrorView onRetry={graph.refetch} />;
  }
  if (graph.data === undefined) {
    return <Skeleton style={styles.skeleton} />;
  }
  if (graph.data === null) {
    return <StateView title={t('dna.empty')} />;
  }
  const data = graph.data;
  return (
    <View style={styles.section}>
      <View style={styles.toolbar}>
        <Chip
          label={t(showList ? 'dna.view.graph' : 'dna.view.list')}
          onPress={() => setAsList(!showList)}
        />
        {data.center.type === 'movie' && (
          <Chip
            label={t('dna.node.movie')}
            onPress={() =>
              onOpenMovie({id: data.center.id, title: data.center.label})
            }
          />
        )}
      </View>
      {showList ? (
        <>
          <Text variant="title" accessibilityRole="header">
            {data.center.label}
          </Text>
          {groupByRole(data.neighbours).map(group => (
            <View key={group.role} style={styles.group}>
              <Text
                variant="caption"
                color="secondary"
                accessibilityRole="header">
                {roleLabel(group.role)}
              </Text>
              {group.nodes.map(node => (
                <NodeRow
                  key={node.key}
                  node={node}
                  detail={node.roles.length > 1 ? rolesLabel(node.roles) : ''}
                  label={`${fill(t('dna.node.open'), {
                    label: node.label,
                  })}, ${rolesLabel(node.roles)}`}
                  onPress={() => onSelect(node)}
                />
              ))}
            </View>
          ))}
        </>
      ) : (
        <GraphView graph={data} onSelect={onSelect} />
      )}
      {data.truncated && (
        <Text variant="caption" color="secondary">
          {t('dna.truncated')}
        </Text>
      )}
    </View>
  );
};

const NodePicker = ({
  title,
  selected,
  onSelect,
}: {
  title: string;
  selected: GraphNode | null;
  onSelect: (node: GraphNode | null) => void;
}) => {
  const [text, setText] = useState('');
  const results = useGraphSearch(selected === null ? text : '');
  return (
    <View style={styles.group}>
      <TextField
        label={`${title}: ${t('dna.path.search')}`}
        value={selected?.label ?? text}
        onChangeText={value => {
          onSelect(null);
          setText(value);
        }}
        autoCapitalize="words"
      />
      {selected === null &&
        (results.data ?? []).map(node => (
          <NodeRow
            key={node.key}
            node={node}
            label={fill(t('dna.path.pick'), {label: node.label})}
            onPress={() => onSelect(node)}
          />
        ))}
    </View>
  );
};

const Path = ({
  start,
  onSelect,
}: {
  start: GraphNode | null;
  onSelect: (node: GraphNode) => void;
}) => {
  const [from, setFrom] = useState<GraphNode | null>(start);
  const [to, setTo] = useState<GraphNode | null>(null);
  const path = useGraphPath(from?.key ?? null, to?.key ?? null);
  const steps = path.data ? path.data.length - 1 : null;

  useEffect(() => {
    if (path.data === undefined) {
      return;
    }
    trackEvent('dna_path_found', {found: path.data !== null});
    AccessibilityInfo.announceForAccessibility(
      path.data === null
        ? t('dna.path.none')
        : fill(t('dna.path.steps'), {count: path.data.length - 1}),
    );
  }, [path.data]);

  return (
    <View style={styles.section}>
      <NodePicker
        title={t('dna.path.from')}
        selected={from}
        onSelect={setFrom}
      />
      <NodePicker title={t('dna.path.to')} selected={to} onSelect={setTo} />
      {isLoadError(path) ? (
        <ErrorView onRetry={path.refetch} />
      ) : path.data === null ? (
        <StateView title={t('dna.path.none')} />
      ) : (
        path.data !== undefined && (
          <View style={styles.group}>
            <Text variant="title" accessibilityRole="header">
              {fill(t('dna.path.steps'), {count: steps ?? 0})}
            </Text>
            {path.data.map(node => (
              <NodeRow
                key={node.key}
                node={node}
                detail={
                  node.linkToNext === null
                    ? ''
                    : `↓ ${rolesLabel(node.linkToNext.split(', '))}`
                }
                label={[
                  fill(t('dna.node.open'), {label: node.label}),
                  node.linkToNext === null
                    ? null
                    : rolesLabel(node.linkToNext.split(', ')),
                ]
                  .filter(Boolean)
                  .join(', ')}
                onPress={() => onSelect(node)}
              />
            ))}
          </View>
        )
      )}
    </View>
  );
};

const Taste = ({
  movieIds,
  onSelect,
}: {
  movieIds: number[] | undefined;
  onSelect: (node: GraphNode) => void;
}) => {
  const taste = useTaste(movieIds, true);
  if (isLoadError(taste)) {
    return <ErrorView onRetry={taste.refetch} />;
  }
  if (taste.data === undefined) {
    return <Skeleton style={styles.skeleton} />;
  }
  if (taste.data.clusters.length === 0) {
    return <StateView title={t('dna.taste.none')} />;
  }
  return (
    <View style={styles.section}>
      <Text color="secondary">{t('dna.taste.intro')}</Text>
      {taste.data.clusters.map(cluster => {
        const detail = `${rolesLabel(cluster.roles)} · ${fill(
          t('dna.taste.movies'),
          {count: cluster.movies.length},
        )}: ${cluster.movies.map(movie => movie.title).join(', ')}`;
        return (
          <NodeRow
            key={cluster.person.key}
            node={cluster.person}
            detail={detail}
            label={`${fill(t('dna.node.open'), {
              label: cluster.person.label,
            })}, ${detail}`}
            onPress={() => onSelect(cluster.person)}
          />
        );
      })}
    </View>
  );
};

export const DnaScreen = ({
  startKey,
  startLabel,
  tasteMovieIds,
  onOpenMovie,
  onBack,
}: DnaScreenProps) => {
  const {colors} = useTheme();
  const [tab, setTab] = useState<DnaTab>(startKey ? 'explore' : 'taste');
  const [nodeKey, setNodeKey] = useState(startKey);
  const startParsed = startKey ? parseNodeKey(startKey) : null;
  const startNode: GraphNode | null =
    startKey && startParsed
      ? {key: startKey, ...startParsed, label: startLabel ?? startKey}
      : null;

  useEffect(() => {
    trackEvent('dna_opened', {tab: startKey ? 'explore' : 'taste'});
  }, [startKey]);

  const explore = (node: GraphNode) => {
    setNodeKey(node.key);
    setTab('explore');
  };

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader title={t('dna.title')} onBack={onBack} />
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map(item => (
          <Chip
            key={item}
            label={t(`dna.tab.${item}`)}
            selected={tab === item}
            onPress={() => setTab(item)}
          />
        ))}
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {tab === 'explore' &&
          (nodeKey ? (
            <Explore
              nodeKey={nodeKey}
              onSelect={explore}
              onOpenMovie={onOpenMovie}
            />
          ) : (
            <View style={styles.section}>
              <StateView title={t('dna.path.search')} />
              <Button
                variant="secondary"
                label={t('dna.tab.path')}
                onPress={() => setTab('path')}
              />
            </View>
          ))}
        {tab === 'path' && <Path start={startNode} onSelect={explore} />}
        {tab === 'taste' && (
          <Taste movieIds={tasteMovieIds} onSelect={explore} />
        )}
        <AttributionFooter lines={[t('attribution.tmdb')]} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  tabs: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  content: {padding: spacing.lg},
  section: {gap: spacing.md},
  toolbar: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  group: {gap: spacing.xs},
  row: {
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  skeleton: {height: 240},
});
