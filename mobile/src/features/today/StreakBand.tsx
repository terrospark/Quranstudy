import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { graceLink, mix } from '../../theme/lacquer';
import { useJariya } from '../../theme/theme';
import type { BandLink } from './streakBand';

export const BAND_HEIGHT = 32;
const GAP = 2.4;

/**
 * The streak as a woven gold band, a link a day. Drawing only: the number and its words are beside it.
 * A grace day differs by its lozenge and today by its outline, so nothing rests on colour alone.
 */
export const StreakBand = memo(function StreakBand({ links, width, rtl }: { links: BandLink[]; width: number; rtl: boolean }) {
  const j = useJariya();
  const h = BAND_HEIGHT;
  const slant = h * 0.3;
  const step = (width - slant) / links.length;
  const m = h / 2;
  const forgiven = graceLink(j);
  const upper = j.dark ? mix(j.gold, '#FFFFFF', 0.66) : mix(j.gold, '#FFFFFF', 0.12);
  const lower = j.dark ? mix(j.gold, '#000000', 0.25) : mix(j.goldText, j.gold, 0.18);
  return (
    <Svg
      testID="streak-band"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      width={width}
      height={h + 2}
      viewBox={`-1 -1 ${width + 2} ${h + 2}`}
      style={rtl ? styles.mirrored : undefined}
    >
      {links.map((link, i) => {
        const x = i * step;
        const e = x + step - GAP;
        const top = `M${x} 0H${e}L${e + slant} ${m}H${x + slant}Z`;
        const foot = `M${x + slant} ${m}H${e + slant}L${e} ${h}H${x}Z`;
        const whole = `M${x} 0H${e}L${e + slant} ${m}L${e} ${h}H${x}L${x + slant} ${m}Z`;
        if (link === 'ahead') return <Path key={i} testID="streak-ahead" d={whole} fill={j.gold} fillOpacity={j.dark ? 0.16 : 0.22} />;
        if (link === 'open') {
          return <Path key={i} testID="streak-open" d={whole} fill={j.gold} fillOpacity={0.16} stroke={j.goldText} strokeWidth={1.6} strokeLinejoin="round" />;
        }
        const grace = link === 'grace';
        const cx = (x + e) / 2 + slant * 0.95;
        return (
          <G key={i} testID={`streak-${link}`}>
            <Path d={top} fill={grace ? forgiven.upper : upper} />
            <Path d={foot} fill={grace ? forgiven.lower : lower} />
            {grace ? <Path d={`M${cx - 2.6} ${m}L${cx} ${m - 4}L${cx + 2.6} ${m}L${cx} ${m + 4}Z`} fill={forgiven.mark} /> : null}
          </G>
        );
      })}
    </Svg>
  );
});

const styles = StyleSheet.create({ mirrored: { transform: [{ scaleX: -1 }] } });
