import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { parseMarkdown } from './markdown';

/** Plain rendering of the bundled legal text. Everything wraps under large Dynamic Type. */
export function Markdown({ source }: { source: string }) {
  const j = useJariya();
  return (
    <View style={styles.wrap}>
      {parseMarkdown(source).map((b, i) => {
        if (b.kind === 'h1')
          return (
            <Text key={i} accessibilityRole="header" style={[styles.h1, { color: j.ink }]}>
              {b.text}
            </Text>
          );
        if (b.kind === 'h2')
          return (
            <Text key={i} accessibilityRole="header" style={[styles.h2, { color: j.ink }]}>
              {b.text}
            </Text>
          );
        if (b.kind === 'li')
          return (
            <View key={i} style={styles.li}>
              <Text style={[styles.body, { color: j.soft }]}>{'•'}</Text>
              <Text style={[styles.body, styles.liText, { color: j.soft }]}>{b.text}</Text>
            </View>
          );
        return (
          <Text key={i} style={[styles.body, { color: j.soft }]}>
            {b.text}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  h1: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 30 },
  h2: { fontFamily: 'Fraunces-SemiBold', fontSize: 18, lineHeight: 25, marginTop: 12 },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  li: { flexDirection: 'row', gap: 8, paddingLeft: 8 },
  liText: { flex: 1 },
});
