import { I18nManager } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export const ICON_NAMES = [
  'play', 'pause', 'bookmark', 'settings', 'layout', 'close', 'check', 'sound',
  'palette', 'mode', 'glass', 'profiles', 'download', 'shield', 'lock', 'info', 'trash', 'chevron', 'list',
  'target', 'sparkle', 'book', 'bell', 'language', 'sun', 'people', 'mail', 'star', 'share', 'file',
  'heart', 'person', 'search', 'mic', 'dumbbell', 'gear',
  'back', 'more', 'map', 'tafsir', 'journey', 'stop', 'sliders', 'repeat', 'speed', 'eye', 'eyeOff', 'moon',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/** Line icons shared by the reader chrome, the mini player and sheets. */
/**
 * 'chevron' points onward and 'back' points back, so the two trade places in a right-to-left
 * interface. Pass `mirror={false}` where the chevron is turned to point up or down.
 */
export function Icon({ name: asked, color, size = 22, mirror = true }: { name: IconName; color: string; size?: number; mirror?: boolean }) {
  const swap = mirror && I18nManager.isRTL;
  const name: IconName = swap && asked === 'chevron' ? 'back' : swap && asked === 'back' ? 'chevron' : asked;
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'eye' && (
        <>
          <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" {...p} />
          <Circle cx="12" cy="12" r="3" {...p} />
        </>
      )}
      {name === 'eyeOff' && (
        <>
          <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" {...p} />
          <Circle cx="12" cy="12" r="3" {...p} />
          <Path d="M4.5 4.5l15 15" {...p} />
        </>
      )}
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
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === 'more' && (
        <>
          <Circle cx="5" cy="12" r="1.7" fill={color} />
          <Circle cx="12" cy="12" r="1.7" fill={color} />
          <Circle cx="19" cy="12" r="1.7" fill={color} />
        </>
      )}
      {name === 'map' && <Path d="M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zM9 4v14M15 6v14" {...p} />}
      {name === 'tafsir' && <Path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13M6.5 9c1.3-.1 2.5.1 3.5.6M6.5 12c1.3-.1 2.5.1 3.5.6M14 9.6c1-.5 2.2-.7 3.5-.6M14 12.6c1-.5 2.2-.7 3.5-.6" {...p} />}
      {name === 'list' && <Path d="M4 7h16M4 12h10M4 17h13" {...p} />}
      {name === 'chevron' && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === 'target' && (
        <>
          <Circle cx="12" cy="12" r="8.5" {...p} />
          <Circle cx="12" cy="12" r="4.5" {...p} />
          <Path d="M12 12v.01" {...p} strokeWidth={2.4} />
        </>
      )}
      {name === 'sparkle' && <Path d="M11 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5zM18 15.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z" {...p} />}
      {name === 'book' && <Path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13" {...p} />}
      {name === 'bell' && <Path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15L6 16.5zM10 20.5h4" {...p} />}
      {name === 'language' && (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z" {...p} />
        </>
      )}
      {name === 'sun' && (
        <>
          <Circle cx="12" cy="12" r="4" {...p} />
          <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" {...p} />
        </>
      )}
      {name === 'moon' && <Path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" {...p} />}
      {name === 'people' && (
        <>
          <Circle cx="9" cy="8.5" r="3.2" {...p} />
          <Path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5M16 5.6a3.2 3.2 0 010 5.8M18 14.4c1.5.6 2.5 2.2 2.8 4.6" {...p} />
        </>
      )}
      {name === 'mail' && <Path d="M4 6h16v12H4zM4 7l8 6 8-6" {...p} />}
      {name === 'star' && <Path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.8L12 3.5z" {...p} />}
      {name === 'share' && <Path d="M12 15V4M8 8l4-4 4 4M6 12v7h12v-7" {...p} />}
      {name === 'file' && <Path d="M6 3.5h8l4 4v13H6v-17zM14 3.5v4h4M9 12h6M9 16h6" {...p} />}
      {name === 'heart' && <Path d="M12 20s-7.5-4.5-7.5-10A4.2 4.2 0 0112 7.5 4.2 4.2 0 0119.5 10c0 5.5-7.5 10-7.5 10z" {...p} />}
      {name === 'person' && (
        <>
          <Circle cx="12" cy="8" r="3.5" {...p} />
          <Path d="M5 20c.7-3.8 3.5-6 7-6s6.3 2.2 7 6" {...p} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="6.5" {...p} />
          <Path d="M16 16l4.5 4.5" {...p} />
        </>
      )}
      {name === 'mic' && <Path d="M9.5 4.5a2.5 2.5 0 015 0V11a2.5 2.5 0 01-5 0V4.5zM6 11a6 6 0 0012 0M12 17v3.5M9 20.5h6" {...p} />}
      {name === 'dumbbell' && <Path d="M3.5 10v4M6.5 7.5v9M17.5 7.5v9M20.5 10v4M6.5 12h11" {...p} />}
      {name === 'gear' && (
        <>
          <Circle cx="12" cy="12" r="3" {...p} />
          <Path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M6 18l1.8-1.8M16.2 7.8L18 6" {...p} />
          <Circle cx="12" cy="12" r="6.5" {...p} />
        </>
      )}
      {name === 'journey' && (
        <>
          <Path d="M3.5 17.5c3-4 5.5-5.5 8.5-5.5s5.5 1.5 8.5 5.5" {...p} />
          <Path d="M5 7.5l2 2 2.5-3 2.5 3.5 2.5-3 2.5 2.5" {...p} />
          <Circle cx="12" cy="17.5" r="1.6" fill={color} stroke={color} strokeWidth={1.2} />
        </>
      )}
      {name === 'repeat' && <Path d="M17 3l3 3-3 3M4 11V9.5A3.5 3.5 0 017.5 6H20M7 21l-3-3 3-3M20 13v1.5a3.5 3.5 0 01-3.5 3.5H4" {...p} />}
      {name === 'speed' && <Path d="M5.6 18.4a9 9 0 1112.8 0M12 13l4-4.5" {...p} />}
      {name === 'stop' && <Path d="M7.5 6h9A1.5 1.5 0 0118 7.5v9a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 016 16.5v-9A1.5 1.5 0 017.5 6z" fill={color} stroke={color} strokeWidth={1.2} />}
      {name === 'sliders' && (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...p} />
          <Circle cx={15} cy={7} r={2} {...p} />
          <Circle cx={9} cy={17} r={2} {...p} />
        </>
      )}
    </Svg>
  );
}
