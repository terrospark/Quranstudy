import { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { JUZ_PAGE_RANGES } from '../reader/qcfFont';
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';

interface KhatmGridProps {
  memorizedPages: Set<number>;
  readPages: Set<number>;
  onSelectPage: (page: number) => void;
}

export const KhatmGrid = memo(function KhatmGrid({
  memorizedPages,
  readPages,
  onSelectPage,
}: KhatmGridProps) {
  const j = useJariya();

  const totalRead = readPages.size;
  const totalMemorized = memorizedPages.size;

  return (
    <View testID="khatm-grid" style={styles.root}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: j.ink }]}>Khatm progress</Text>
        <Text style={[styles.subtitle, { color: j.soft }]}>
          {`${totalRead} of 604 read · ${totalMemorized} memorized`}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.columnsContainer}>
          {JUZ_PAGE_RANGES.map((range) => {
            const pages: number[] = [];
            for (let p = range.startPage; p <= range.endPage; p++) {
              pages.push(p);
            }
            return (
              <View key={`juz-${range.juz}`} style={styles.column}>
                <Text style={[styles.juzLabel, { color: j.soft }]}>{range.juz}</Text>
                <View style={styles.columnCells}>
                  {pages.map((p) => {
                    const isMemorized = memorizedPages.has(p);
                    const isRead = readPages.has(p);
                    const bg = isMemorized
                      ? j.madinah
                      : isRead
                        ? j.soft
                        : 'transparent';
                    const border = isMemorized || isRead ? 'transparent' : j.hairline;

                    return (
                      <Pressable
                        key={`p-${p}`}
                        testID={`khatm-cell-${p}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Page ${p}, Juz ${range.juz}, ${
                          isMemorized ? 'Memorized' : isRead ? 'Read' : 'Unread'
                        }`}
                        hitSlop={4}
                        onPress={() => onSelectPage(p)}
                        style={[
                          styles.cell,
                          {
                            backgroundColor: bg,
                            borderColor: border,
                            borderWidth: isMemorized || isRead ? 0 : 1,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: j.madinah }]} />
          <Text style={[styles.legendText, { color: j.soft }]}>Memorized</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: j.soft }]} />
          <Text style={[styles.legendText, { color: j.soft }]}>Read</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { borderColor: j.hairline, borderWidth: 1 }]} />
          <Text style={[styles.legendText, { color: j.soft }]}>Unread</Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingVertical: 12,
    gap: 12,
  },
  header: {
    gap: 4,
  },
  title: {
    fontFamily: type.display,
    fontSize: 20,
    lineHeight: 26,
  },
  subtitle: {
    fontFamily: type.ui,
    fontSize: 14,
    lineHeight: 18,
  },
  scrollContent: {
    paddingVertical: 4,
  },
  columnsContainer: {
    flexDirection: 'row',
    gap: 6,
  },
  column: {
    alignItems: 'center',
    gap: 4,
  },
  juzLabel: {
    fontFamily: type.ui,
    fontSize: 10,
    minHeight: 14,
  },
  columnCells: {
    flexDirection: 'column',
    gap: 2.5,
  },
  cell: {
    width: 9,
    height: 9,
    borderRadius: 2,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: type.ui,
    fontSize: 12,
  },
});
