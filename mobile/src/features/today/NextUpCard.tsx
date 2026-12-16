import { router } from '../../navigation/router';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';
import type { NextUp } from './useNextUp';

/** Where reading carries on once today's portion is read; tapping it opens the reader there. */
export function NextUpCard({ next }: { next: NextUp }) {
  return (
    <TodayRow
      testID="next-up-card"
      icon="book"
      tone="tint"
      subtitle={next.subtitle}
      title={next.title}
      label={`${next.subtitle}, ${next.title}`}
      onPress={() => {
        void haptics.select();
        router.push(next.path as never);
      }}
    />
  );
}
