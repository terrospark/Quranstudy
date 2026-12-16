import { router } from '../../navigation/router';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';

/** Memorized ayat that are due again. Drawn only when there are some. */
export function ReviewCard({ due }: { due: number }) {
  if (due <= 0) return null;
  const count = copy.dueCount(due);
  return (
    <TodayRow
      testID="review-card"
      icon="target"
      tone="gold"
      subtitle={copy.reviewStrengthen}
      title={count}
      label={`${copy.reviewStrengthen}, ${count}`}
      onPress={() => {
        void haptics.select();
        router.push('/review');
      }}
    />
  );
}
