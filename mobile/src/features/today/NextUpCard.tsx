import { haptics } from '../../haptics';
import { openReadPortion } from '../portion/openReadPortion';
import { TodayRow } from './TodayRow';
import type { NextUp } from './useNextUp';

/** Where reading carries on once today's portion is read; tapping it opens the reader there. */
export function NextUpCard({ next }: { next: NextUp }) {
  return (
    <TodayRow
      testID="next-up-card"
      icon="book"
      subtitle={next.subtitle}
      title={next.title}
      label={`${next.subtitle}, ${next.title}`}
      onPress={() => {
        void haptics.select();
        openReadPortion(next.path);
      }}
    />
  );
}
