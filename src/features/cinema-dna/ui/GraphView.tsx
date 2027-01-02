import type {GraphNeighbourhood, GraphNode} from '@contracts';
import React from 'react';
import {StyleSheet, View, useWindowDimensions} from 'react-native';
import {radius, spacing, stroke, touchTarget} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {hiddenFromScreenReader} from '@shared/ui/a11y';
import {edgeGeometry, openLabel, rolesLabel} from '../model/dna';

type GraphViewProps = {
  graph: GraphNeighbourhood;
  onSelect: (node: GraphNode) => void;
};

const NODE_WIDTH = 92;
const NODE_HEIGHT = touchTarget;

// The picture of one node and its links. The server gives the place of each
// node, so nothing moves: no physics runs, with or without reduced motion.
export const GraphView = ({graph, onSelect}: GraphViewProps) => {
  const {colors} = useTheme();
  const {width} = useWindowDimensions();
  const size = Math.min(width - 2 * spacing.lg, 520);
  const place = (node: {x: number; y: number}) => ({
    left: node.x * size - NODE_WIDTH / 2,
    top: node.y * size - NODE_HEIGHT / 2,
  });
  return (
    <View style={{width: size, height: size}}>
      {/* The lines say nothing that the nodes do not say. */}
      <View
        {...hiddenFromScreenReader}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}>
        {graph.neighbours.map(node => {
          const edge = edgeGeometry(node, size);
          return (
            <View
              key={node.key}
              style={[
                styles.edge,
                {
                  left: edge.left,
                  top: edge.top,
                  width: edge.length,
                  backgroundColor: colors.border.subtle,
                  transform: [{rotate: edge.angle}],
                },
              ]}
            />
          );
        })}
      </View>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={graph.center.label}
        style={[
          styles.node,
          place({x: 0.5, y: 0.5}),
          {
            backgroundColor: colors.action.primary,
            borderColor: colors.action.primary,
          },
        ]}>
        <Text variant="caption" color="onAction" numberOfLines={2}>
          {graph.center.label}
        </Text>
      </View>
      {graph.neighbours.map(node => (
        <Pressable
          key={node.key}
          accessibilityLabel={openLabel(node, rolesLabel(node.roles))}
          onPress={() => onSelect(node)}
          style={[
            styles.node,
            place(node),
            {
              backgroundColor: colors.surface.elevated,
              borderColor:
                node.type === 'movie'
                  ? colors.action.primary
                  : colors.border.subtle,
            },
          ]}>
          <Text variant="caption" numberOfLines={2}>
            {node.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  edge: {position: 'absolute', height: 1},
  node: {
    position: 'absolute',
    width: NODE_WIDTH,
    minHeight: NODE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke.thin,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xs,
  },
});
