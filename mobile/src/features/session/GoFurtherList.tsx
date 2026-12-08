import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import type { TodayLesson } from '../today/useTodayCards';
import { doneText } from './doneText';

/** A root to follow: its letters, and how often it appears once that is known. */
export type FurtherRoot = { letters: string; count: number | null };

type Props = {
  lesson: TodayLesson | null;
  root: FurtherRoot | null;
  onLesson: () => void;
  onRecite: () => void;
  onRoot: () => void;
};

/** What else is on offer after the portion: the next lesson, reciting from memory, and a root to follow. */
export function GoFurtherList({ lesson, root, onLesson, onRecite, onRoot }: Props) {
  const j = useJariya();
  const row = (key: string, title: string, line: string | null, onPress: () => void, arabicLine = false) => (
    <Pressable
      key={key}
      testID={`go-further-${key}`}
      accessibilityRole="button"
      accessibilityLabel={line ? `${title}, ${line}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: j.surface, borderColor: j.outline }, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text style={[styles.title, { color: j.ink }]}>{title}</Text>
        {line ? (
          <Text {...(arabicLine ? arabicA11y : null)} style={[styles.line, { color: j.soft }]}>
            {line}
          </Text>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Icon name="chevron" color={j.soft} size={20} />
      </View>
    </Pressable>
  );
  const letters = root ? root.letters.split('').join(' ') : '';
  return (
    <View testID="go-further" style={styles.list}>
      <Text accessibilityRole="header" style={[styles.heading, { color: j.ink }]}>
        {copy.goFurther}
      </Text>
      {lesson
        ? row('lesson', lesson.first ? doneText.firstLesson : doneText.nextLesson, doneText.lessonLine(lesson.title, lesson.minutes), onLesson)
        : null}
      {row('recite', doneText.recite, doneText.reciteLine, onRecite)}
      {root
        ? root.count
          ? row('root', doneText.root, doneText.rootLine(letters, root.count), onRoot)
          : row('root', doneText.root, letters, onRoot, true)
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { alignSelf: 'stretch', gap: 10 },
  heading: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, lineHeight: 22 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  pressed: { opacity: 0.7 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 21 },
  line: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
});
