import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { lessonLine } from '../today/NextLessonCard';
import type { TodayLesson } from '../today/useTodayCards';
import { doneText } from './doneText';

/** A root to follow: its letters, and how often it appears once that is known. */
export type FurtherRoot = { letters: string; count: number | null };

/** Isolates the letters, so Android and iOS also take the line's direction from its own words. */
const FSI = '\u2068';
const PDI = '\u2069';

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
  // The root line opens with Arabic letters, which would turn an English sentence right to left.
  const sentence = { writingDirection: isRtl(useLanguageCode()) ? ('rtl' as const) : ('ltr' as const) };
  const row = (key: string, title: string, line: string | null, onPress: () => void, arabicLine = false, shown?: string) => (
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
          <Text {...(arabicLine ? arabicA11y : null)} style={[styles.line, arabicLine ? null : sentence, { color: j.soft }]}>
            {shown ?? line}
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
        ? row('lesson', copy.fatihahSit, lessonLine(lesson), onLesson)
        : null}
      {row('recite', doneText.recite, doneText.reciteLine, onRecite)}
      {root
        ? root.count
          ? row('root', doneText.root, doneText.rootLine(letters, root.count), onRoot, false, doneText.rootLine(`${FSI}${letters}${PDI}`, root.count))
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
