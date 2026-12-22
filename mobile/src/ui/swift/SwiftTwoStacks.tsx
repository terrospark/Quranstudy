import type { ReactNode } from 'react';
import { HStack, VStack } from '@expo/ui/swift-ui';
import { frame } from '@expo/ui/swift-ui/modifiers';
import { COLUMN_GAP, useColumns } from '../primitives/columns';

/**
 * The SwiftUI twin of `TwoStacks`, for a `SwiftScreen` with `column="columns"`. One column adds
 * nothing around the cards, so a phone's page is drawn as it always was.
 */
export function SwiftTwoStacks({ first, second }: { first: ReactNode; second: ReactNode }) {
  const { columns, column } = useColumns();
  if (columns === 1) return <>{first}{second}</>;
  const width = [frame({ width: column, alignment: 'topLeading' })];
  return (
    <HStack testID="swift-two-stacks" alignment="top" spacing={COLUMN_GAP}>
      <VStack alignment="leading" spacing={COLUMN_GAP} modifiers={width}>{first}</VStack>
      <VStack alignment="leading" spacing={COLUMN_GAP} modifiers={width}>{second}</VStack>
    </HStack>
  );
}
