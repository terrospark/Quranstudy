import { Platform } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';
import { Icon, type IconName } from '../icons';

/** The SF Symbol drawn for each app icon on iOS. */
export const SF: Partial<Record<IconName, SFSymbol>> = {
  sun: 'sun.max',
  moon: 'moon.stars',
  book: 'book',
  journey: 'chart.line.uptrend.xyaxis',
  dumbbell: 'dumbbell',
  gear: 'gearshape',
  search: 'magnifyingglass',
  play: 'play.fill',
  pause: 'pause.fill',
  stop: 'stop.fill',
  sliders: 'slider.horizontal.3',
  repeat: 'repeat',
  speed: 'speedometer',
  eye: 'eye',
  eyeOff: 'eye.slash',
  close: 'xmark',
  check: 'checkmark',
  bookmark: 'bookmark',
  settings: 'slider.horizontal.3',
  // forward/backward follow the interface direction; right/left never mirror.
  chevron: 'chevron.forward',
  share: 'square.and.arrow.up',
  trash: 'trash',
  person: 'person',
  people: 'person.2',
  profiles: 'person.crop.circle',
  star: 'star.fill',
  sparkle: 'sparkles',
  heart: 'heart',
  info: 'info.circle',
  mic: 'mic',
  palette: 'paintpalette',
  mode: 'circle.lefthalf.filled',
  glass: 'drop',
  bell: 'bell',
  download: 'arrow.down.circle',
  file: 'doc',
  language: 'globe',
  list: 'list.bullet',
  lock: 'lock',
  mail: 'envelope',
  shield: 'checkmark.shield',
  target: 'scope',
  layout: 'rectangle.grid.1x2',
  sound: 'speaker.wave.2',
  back: 'chevron.backward',
  more: 'ellipsis',
  map: 'map',
  tafsir: 'text.book.closed',
};

type Props = {
  name: IconName;
  size?: number;
  color: string;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
};

/** An SF Symbol on iOS; the SVG line icon everywhere else. */
export function SfSymbol({ name, size = 22, color, weight = 'regular' }: Props) {
  const sf = SF[name];
  const icon = <Icon name={name} size={size} color={color} />;
  if (Platform.OS !== 'ios' || !sf) return icon;
  return <SymbolView name={sf} size={size} tintColor={color} weight={weight} fallback={icon} />;
}
