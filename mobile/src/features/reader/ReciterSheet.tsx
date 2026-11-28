import { Pressable, ScrollView, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';
import type { ReciterId, ReciterKind, ReciterSource } from '../../api/types';

/** The reciters, one choice. Picking another stops the recitation of the old one. */
export function ReciterSheet() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();

  const choose = (id: ReciterId, kind: ReciterKind, source: ReciterSource) => {
    if (id === reciterId && kind === reciterKind && source === reciterSource) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id, kind, source);
  };

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.reciter}
      </Text>
      <Text style={[sheet.subtitle, { color: j.soft }]}>{copy.reciterSubtitle}</Text>
      {reciters.error ? (
        <ErrorCard error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={44} />
      ) : (
        <View accessibilityRole="radiogroup">
          {reciters.data.map((r) => {
            const selected = r.id === reciterId && r.kind === reciterKind && r.source === reciterSource;
            const detail =
              r.source === 'alquranCloud'
                ? copy.alQuranCloudRecitation
                : r.kind === 'chapter'
                  ? [r.style, copy.fullSurahAudio].filter(Boolean).join(' · ')
                  : r.style;
            return (
              <Pressable
                key={`${r.source}:${r.kind}:${r.id}`}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={detail ? `${r.name}, ${detail}` : r.name}
                onPress={() => choose(r.id, r.kind, r.source)}
                style={sheet.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[sheet.rowText, { color: j.ink }]}>{r.name}</Text>
                  {detail && <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.muted }}>{detail}</Text>}
                </View>
                {selected && <Icon name="check" color={j.accent} />}
              </Pressable>
            );
          })}
          <Text style={{ paddingHorizontal: 16, paddingVertical: 12, color: j.muted, fontSize: 12 }}>
            {copy.alQuranCloudRights}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
