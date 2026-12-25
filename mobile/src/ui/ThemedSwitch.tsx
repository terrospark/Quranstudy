import { Platform, Switch, type SwitchProps } from 'react-native';
import { contrast } from '../theme/contrast';
import { mix } from '../theme/lacquer';
import { useJariya } from '../theme/theme';

/**
 * The one on/off switch, in the Learner's colour. Android and the web give the knob a teal of their own unless
 * told otherwise; the iPhone knob is white by the system's design and is left alone.
 */
export function ThemedSwitch(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const j = useJariya();
  // The knob overhangs the track, so it has to stand off the card behind it too.
  const on = j.dark ? j.ink : j.card;
  const knob = props.value ? on : j.muted;
  // At night the knob is light, and so is the accent: the track deepens until the knob shows on it.
  let track = j.accent;
  for (let deep = 0.05; deep < 1 && contrast(on, track) < 3; deep += 0.05) track = mix(j.accent, '#000000', deep);
  // react-native-web takes the "on" knob separately, and misplaces it in a right-to-left page.
  const web = Platform.OS === 'web' ? { activeThumbColor: knob, dir: 'ltr' } : null;
  return <Switch {...props} {...web} trackColor={{ true: track, false: j.ringTrack }} thumbColor={Platform.OS === 'ios' ? undefined : knob} />;
}
