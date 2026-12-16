import { useCallback, useRef, type ComponentRef } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

/** The reader controls the first-use guide can light up. */
export type GuideTargetId = 'play' | 'mode' | 'surah' | 'panel' | 'mic';

/** A mounted native view, as a ref to `View` or `Pressable` hands it over. */
export type GuideNode = ComponentRef<typeof View>;

interface GuideTargets {
  nodes: Partial<Record<GuideTargetId, GuideNode>>;
}

/** The mounted view of each control, for the guide to measure. Nothing else reads it. */
export const useGuideTargets = create<GuideTargets>(() => ({ nodes: {} }));

/**
 * A ref for a control the guide may point at. When two views claim the same id the newest wins,
 * and a view going away only clears the id while it is still the one held.
 */
export function useGuideTarget(id: GuideTargetId): (node: GuideNode | null) => void {
  const mine = useRef<GuideNode | null>(null);
  return useCallback(
    (node: GuideNode | null) => {
      const { nodes } = useGuideTargets.getState();
      if (node) {
        mine.current = node;
        if (nodes[id] !== node) useGuideTargets.setState({ nodes: { ...nodes, [id]: node } });
        return;
      }
      if (mine.current && nodes[id] === mine.current) {
        const rest = { ...nodes };
        delete rest[id];
        useGuideTargets.setState({ nodes: rest });
      }
      mine.current = null;
    },
    [id],
  );
}
