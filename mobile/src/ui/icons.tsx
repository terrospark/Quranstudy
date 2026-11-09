import Svg, { Circle, Path } from 'react-native-svg';

export type IconName = 'play' | 'pause' | 'bookmark' | 'settings' | 'layout' | 'close' | 'check' | 'sound'
  | 'palette' | 'mode' | 'glass' | 'profiles' | 'download' | 'shield' | 'lock' | 'info' | 'trash' | 'chevron' | 'list';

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
      {name === 'palette' && (
        <>
          <Path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.8 0-1.3-1-1.5-1-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 004-4c0-4.4-4-8-9-8z" {...p} />
          <Circle cx="8" cy="11" r="1" {...p} />
          <Circle cx="12" cy="7.5" r="1" {...p} />
          <Circle cx="16" cy="11" r="1" {...p} />
        </>
      )}
      {name === 'mode' && <Path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" {...p} />}
      {name === 'glass' && <Path d="M5 5h14v14H5zM9 9l6 6M9 13l2 2" {...p} />}
      {name === 'profiles' && (
        <>
          <Circle cx="9" cy="8.5" r="3.2" {...p} />
          <Path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5M16 5.6a3.2 3.2 0 010 5.8M18 14.4c1.5.6 2.5 2.2 2.8 4.6" {...p} />
        </>
      )}
      {name === 'download' && <Path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" {...p} />}
      {name === 'shield' && <Path d="M12 3l7 3v5.5c0 4.2-2.9 7.6-7 9.5-4.1-1.9-7-5.3-7-9.5V6l7-3z" {...p} />}
      {name === 'lock' && (
        <>
          <Path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" {...p} />
        </>
      )}
      {name === 'info' && (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M12 11v5.5M12 7.8v.2" {...p} />
        </>
      )}
      {name === 'trash' && <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6" {...p} />}
      {name === 'list' && <Path d="M4 7h16M4 12h10M4 17h13" {...p} />}
      {name === 'chevron' && <Path d="M9 5l7 7-7 7" {...p} />}
    </Svg>
  );
}
