import { useMemo } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { ApiError } from '../../api/client';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { size, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { LargeTitle } from '../../ui/LargeTitle';
import { Card } from '../../ui/primitives/Card';
import { qiblaText } from '../prayer/qiblaText';
import { compassPoint, directionsUrl, distanceKm, mapsSearchUrl, type Point } from './geo';
import { directionsTo, distancesFromCity, mosquesText, whereText } from './mosquesText';
import { useMosques, type Mosque } from './useMosques';
import { usePlace } from './usePlace';

const at = (m: Mosque): Point => ({ latitude: m.lat, longitude: m.lon });

/** Mosques near the Learner, nearest first, with the way there. */
export function MosquesScreen() {
  const j = useJariya();
  const { place, ask, locateMe } = usePlace();
  const mosques = useMosques(place?.point ?? null);

  // The server sorted from the rough area; the phone knows the real place, so it sorts again.
  const near = useMemo(
    () => (place && mosques.data ? mosques.data.mosques.map((m) => ({ m, km: distanceKm(place.point, at(m)) })).sort((a, b) => a.km - b.km) : []),
    [mosques.data, place],
  );

  const locate = () => {
    void haptics.select();
    if (ask === 'settings') void Linking.openSettings();
    else void locateMe();
  };

  const button = (label: string, onPress: () => void, filled = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, filled ? { backgroundColor: j.buttonFill } : { borderColor: j.cardBorder, borderWidth: 1 }, pressed && styles.pressed]}
    >
      <Text style={[styles.buttonText, { color: filled ? j.buttonInk : j.ink }]}>{label}</Text>
    </Pressable>
  );

  /** Nothing to list: why, and the two ways on. */
  const instead = (why: string) => (
    <Card style={styles.card}>
      <Text accessibilityRole="alert" style={[styles.body, { color: j.ink }]}>{why}</Text>
      {button(copy.retry, () => void mosques.refetch(), true)}
      {button(mosquesText.searchMaps, () => void Linking.openURL(mapsSearchUrl(mosquesText.searchTerm)))}
    </Card>
  );

  const waiting = !place || mosques.isFetching;

  return (
    <LargeTitle
      title={mosquesText.title}
      top={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={qiblaText.qiblaBack}
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          <Icon name="back" color={j.ink} size={20} />
        </Pressable>
      }
    >
      <View style={styles.page}>
        {place ? <Text style={[styles.note, { color: j.muted }]}>{place.city === null ? mosquesText.fromYou : distancesFromCity(place.city)}</Text> : null}
        {place && ask !== 'none' ? button(ask === 'settings' ? copy.reminderOpenSettings : mosquesText.useLocation, locate, true) : null}

        {waiting && !near.length ? (
          <View accessible accessibilityLiveRegion="polite" style={styles.waiting}>
            <ActivityIndicator color={j.muted} />
            <Text style={[styles.body, { color: j.muted }]}>{place ? mosquesText.loading : mosquesText.finding}</Text>
          </View>
        ) : null}
        {!waiting && mosques.error && !near.length
          ? instead(mosques.error instanceof ApiError && mosques.error.status === 0 ? mosquesText.offline : mosquesText.unavailable)
          : null}
        {!waiting && mosques.data && !near.length ? instead(mosquesText.none) : null}

        {place
          ? near.map(({ m, km }) => {
              const name = m.name ?? mosquesText.unnamed;
              const where = whereText(km, compassPoint(place.point, at(m)));
              return (
                <Card key={m.id} style={styles.card}>
                  <View accessible style={styles.words}>
                    <Text style={[styles.name, { color: j.ink }]}>{name}</Text>
                    <Text style={[styles.where, { color: j.ink }]}>{where}</Text>
                    {m.address ? <Text style={[styles.note, { color: j.muted }]}>{m.address}</Text> : null}
                  </View>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={directionsTo(name)}
                    onPress={() => {
                      void haptics.select();
                      void Linking.openURL(directionsUrl(at(m)));
                    }}
                    style={({ pressed }) => [styles.button, { borderColor: j.cardBorder, borderWidth: 1 }, pressed && styles.pressed]}
                  >
                    <Text style={[styles.buttonText, { color: j.ink }]}>{mosquesText.directions}</Text>
                  </Pressable>
                </Card>
              );
            })
          : null}

        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} style={({ pressed }) => [styles.credit, pressed && styles.pressed]}>
          <Text style={[styles.note, { color: j.muted }]}>{mosquesText.credit}</Text>
        </Pressable>
        {mosques.data?.credit === 'geoapify' ? (
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.geoapify.com/')} style={({ pressed }) => [styles.credit, pressed && styles.pressed]}>
            <Text style={[styles.note, { color: j.muted }]}>{mosquesText.geoapify}</Text>
          </Pressable>
        ) : null}
        <Text style={[styles.note, { color: j.muted }]}>{mosquesText.privacy}</Text>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, gap: space.md, paddingBottom: space.xl },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  card: { padding: 16, gap: 12 },
  words: { gap: 2 },
  name: { fontFamily: 'Inter-SemiBold', fontSize: size.body, lineHeight: 23 },
  where: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  body: { fontFamily: 'Inter-Regular', fontSize: size.body, lineHeight: 23 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: space.xl, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: size.body, textAlign: 'center' },
  waiting: { paddingVertical: space.xl, alignItems: 'center', gap: 12 },
  credit: { minHeight: 44, justifyContent: 'center' },
});
