import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as fontType } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';

/** The reciters, one choice. Following the unified sheet pattern. */
export function ReciterSheet() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();

  const choose = (id: number) => {
    if (id === reciterId) return;
    void haptics.select();
    // The loaded ayahs belong to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id);
  };

  return (
    <View style={{ flex: 1, backgroundColor: j.page }}>
      <ScrollView contentContainerStyle={sheet.body}>
        {/* Title in Reem Kufi */}
        <View style={sheet.sheetHeader}>
          <Text accessibilityRole="header" style={[sheet.sheetTitle, { color: j.ink }]}>
            Reciters
          </Text>
        </View>

        {reciters.error ? (
          <ErrorCard error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
        ) : reciters.isLoading || !reciters.data ? (
          <ShimmerList rows={4} rowHeight={44} />
        ) : (
          <View accessibilityRole="radiogroup">
            {reciters.data.map((r) => {
              const selected = r.id === reciterId;
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => choose(r.id)}
                  style={sheet.row}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[sheet.rowText, { color: j.ink }]}>{r.name}</Text>
                    {r.style && (
                      <Text style={{ fontFamily: fontType.ui, fontSize: 13, color: j.quiet }}>
                        {r.style}
                      </Text>
                    )}
                  </View>
                  {selected && <Icon name="check" color={j.madinah} />}
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Primary Action at Bottom */}
      <View style={[sheet.primaryActionContainer, { borderTopColor: j.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Keep listening"
          onPress={() => router.back()}
          style={[sheet.primaryButton, { backgroundColor: j.madinah }]}
        >
          <Text style={[sheet.primaryButtonText, { color: j.buttonInk }]}>
            Keep listening
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

