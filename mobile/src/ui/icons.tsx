import Svg, { Circle, Path } from 'react-native-svg';

export type IconName = 'play' | 'pause' | 'bookmark' | 'settings' | 'layout' | 'close' | 'check' | 'sound';

/** Line icons shared by the reader chrome, the mini player and sheets. */
export function Icon({ name, color, size = 22 }: { name: IconName; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'play' && <Path d="M8 5.5v13l10.5-6.5L8 5.5z" fill={color} stroke={color} strokeWidth={1.4} strokeLinejoin="round" />}
      {name === 'pause' && <Path d="M8 5v14M16 5v14" {...p} strokeWidth={3} />}
      {name === 'bookmark' && <Path d="M6.5 4h11v16l-5.5-4-5.5 4V4z" {...p} />}
      {name === 'settings' && (
        <>
          <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" {...p} />
          <Circle cx="16" cy="7" r="2" {...p} />
          <Circle cx="10" cy="17" r="2" {...p} />
        </>
      )}
      {name === 'layout' && <Path d="M4 6h16M4 10h16M4 15h10M4 19h7" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'check' && (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M8 12.5l2.8 2.8L16.5 9.5" {...p} />
        </>
      )}
      {name === 'sound' && <Path d="M4 9.5v5h4l5 4v-13l-5 4H4zM16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11" {...p} />}
    </Svg>
  );
}
