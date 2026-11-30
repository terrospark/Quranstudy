import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useMe } from '../../api/queries';
import type { Learner } from '../../api/types';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { sheet } from '../reader/sheetStyles';

export const SheetLoading = ({ height = 160 }: { height?: number }) => (
  <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
    <Shimmer width="100%" height={height} radius={14} />
  </View>
);

/** An inline error under a sheet's controls. */
export function SheetError({ message }: { message: string | null }) {
  const j = useJariya();
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20, color: j.error }}>
      {message}
    </Text>
  );
}

/**
 * A profile sheet opened with `?id=`: waits for /me, shows ErrorCard when it failed,
 * and renders `children` with the learner. No Save button: the note says changes save as you go.
 */
export function ProfileSheet({
  title,
  note = true,
  children,
}: {
  title: string;
  note?: boolean;
  children: (learner: Learner) => ReactNode;
}) {
  const j = useJariya();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const learner = me.data?.learners.find((l) => l.id === id);
  let body: ReactNode;
  if (!me.data && me.error) body = <ErrorCard error={me.error} onRetry={() => void me.refetch()} />;
  else if (!me.data) body = <SheetLoading />;
  else if (!learner) {
    body = (
      <Text style={[sheet.rowText, { color: j.soft }]}>This profile is no longer on your account.</Text>
    );
  } else body = children(learner);
  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {title}
      </Text>
      {body}
      {note && learner && (
        <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, color: j.soft }}>
          {copy.savesAsYouGo}
        </Text>
      )}
    </ScrollView>
  );
}
