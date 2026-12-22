import { Circle, Ellipse, G, Path } from 'react-native-svg';
import type { Drawing, Inks } from './ink';

type Kind = 'man' | 'woman' | 'boy' | 'girl';
interface Stand {
  kind: Kind;
  /** Where the feet are. */
  x: number;
  y: number;
  /** Height on the square. */
  h: number;
  cloth?: 'gold' | 'teal' | 'plain';
  arm?: 'down' | 'point' | 'reach' | 'mouth';
  /** Turned to the left. */
  left?: boolean;
  walking?: boolean;
}

const ARM = { point: 'M7 -44L30 -47', reach: 'M7 -44L24 -34', mouth: 'M8 -42L19 -49L11 -58' } as const;
const HAND = { point: [31, -47], reach: [25, -33], mouth: [11, -59] } as const;

/** One person, never with a face. Drawn 80 tall with the feet at 0, then set to its height and place. */
export function person(c: Inks, { kind, x, y, h, cloth = 'plain', arm = 'down', left = false, walking = false }: Stand) {
  const s = h / 80;
  const w = 2.6 / s;
  const fill = { gold: c.goldWash, teal: c.tealWash, plain: c.paper }[cloth];
  const line = { stroke: c.line, strokeWidth: w, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  const veil = cloth === 'teal' ? c.gold : c.teal;
  return (
    <G key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(${left ? -s : s} ${s})`}>
      {walking ? <Path d="M-4 -12L-13 0h-5M5 -12L13 0h6" fill="none" {...line} strokeWidth={w * 1.7} /> : null}
      {kind === 'man' ? (
        <>
          <Path d={walking ? 'M-14 -9L-11 -46Q-10 -54 0 -54Q10 -54 11 -46L14 -9z' : 'M-17 0L-11 -46Q-10 -54 0 -54Q10 -54 11 -46L17 0z'} fill={fill} {...line} />
          <Path d="M-11 -46Q-10 -54 -3 -54L-3 -24L-13.8 -24zM11 -46Q10 -54 3 -54L3 -24L13.8 -24z" fill={c.teal} />
          <Circle cx={0} cy={-64} r={10} fill={c.skin} {...line} />
          <Path d="M-10.5 -66L-9 -79Q0 -82 9 -79L10.5 -66Q0 -69 -10.5 -66z" fill={c.gold} {...line} />
        </>
      ) : null}
      {kind === 'woman' || kind === 'girl' ? (
        <>
          <Path d={kind === 'woman' ? 'M-19 0L-11 -44h22L19 0z' : 'M-9 -14v13M9 -14v13M-20 -12L-9 -42h18L20 -12z'} fill={fill} {...line} />
          <Path d={kind === 'woman' ? 'M-15 -30Q-13 -44 -12 -62Q-11 -80 0 -80Q11 -80 12 -62Q13 -44 15 -30Q0 -22 -15 -30z' : 'M-13 -38Q-13 -80 0 -80Q13 -80 13 -38Q0 -31 -13 -38z'} fill={veil} {...line} />
          <Ellipse cx={0} cy={-62} rx={7.5} ry={9} fill={c.skin} />
        </>
      ) : null}
      {kind === 'boy' ? (
        <>
          <Path d={walking ? 'M-10 -26h20L6 -10h-12z' : 'M-10 -28h20L12 0H3L0 -16L-3 0h-9z'} fill={c.teal} {...line} />
          <Path d="M-14 -20L-11 -44Q-9 -51 0 -51Q9 -51 11 -44L14 -20z" fill={fill} {...line} />
          <Circle cx={0} cy={-64} r={12} fill={c.skin} {...line} />
          <Path d="M-12.5 -64Q-13 -78 0 -78Q13 -78 12.5 -64Q8 -71 0 -71Q-8 -71 -12.5 -64z" fill={c.dark} {...line} />
        </>
      ) : null}
      {arm !== 'down' ? (
        <>
          <Path d={ARM[arm]} fill="none" stroke={c.line} strokeWidth={8 + 2 * w} strokeLinecap="round" strokeLinejoin="round" />
          <Path d={ARM[arm]} fill="none" stroke={fill} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={HAND[arm][0]} cy={HAND[arm][1]} r={5} fill={c.skin} {...line} />
        </>
      ) : null}
    </G>
  );
}

/** The spot of light under whoever is meant. */
const spot = (c: Inks, x: number, w: number) => <Ellipse cx={x} cy={90} rx={w} ry={6} fill={c.gold} stroke={c.line} strokeWidth={2} />;
/** Two people talking, small, of whom one points to the person they speak about. */
const talkers = (c: Inks) => (
  <>
    {person(c, { kind: 'man', x: 10, y: 90, h: 42, cloth: 'teal' })}
    {person(c, { kind: 'man', x: 28, y: 90, h: 42, cloth: 'gold', arm: 'point' })}
  </>
);
const book = (c: Inks, x: number, y: number) => <Path d={`M${x} ${y}h14v18h-14zM${x + 4} ${y}v18`} fill={c.gold} stroke={c.line} strokeWidth={2.4} strokeLinejoin="round" />;
const board = (c: Inks) => <Path d="M8 16h54v40H8z" fill={c.tealWash} stroke={c.line} strokeWidth={3} strokeLinejoin="round" />;
const chalk = (c: Inks) => <Path d="M16 28h30M16 38h22M16 48h26" stroke={c.teal} strokeWidth={3} strokeLinecap="round" />;

export const PEOPLE = {
  man: (c) => person(c, { kind: 'man', x: 50, y: 94, h: 88 }),
  woman: (c) => person(c, { kind: 'woman', x: 50, y: 94, h: 86, cloth: 'gold' }),
  boy: (c) => person(c, { kind: 'boy', x: 50, y: 92, h: 76, cloth: 'gold' }),
  girl: (c) => person(c, { kind: 'girl', x: 50, y: 92, h: 76, cloth: 'gold' }),
  girlAndBoy: (c) => (
    <>
      {person(c, { kind: 'boy', x: 26, y: 92, h: 76, cloth: 'gold' })}
      {person(c, { kind: 'girl', x: 73, y: 92, h: 76, cloth: 'gold' })}
    </>
  ),
  student: (c) => (
    <>
      {person(c, { kind: 'boy', x: 42, y: 92, h: 78, cloth: 'teal', arm: 'reach' })}
      {book(c, 62, 46)}
    </>
  ),
  studentGirl: (c) => (
    <>
      {person(c, { kind: 'girl', x: 42, y: 92, h: 78, cloth: 'teal', arm: 'reach' })}
      {book(c, 62, 46)}
    </>
  ),
  teacher: (c) => (
    <>
      {board(c)}
      {chalk(c)}
      {person(c, { kind: 'man', x: 76, y: 94, h: 80, arm: 'point', left: true })}
    </>
  ),
  teacherWoman: (c) => (
    <>
      {board(c)}
      {chalk(c)}
      {person(c, { kind: 'woman', x: 76, y: 94, h: 80, cloth: 'gold', arm: 'point', left: true })}
    </>
  ),
  father: (c) => (
    <>
      {spot(c, 36, 24)}
      {person(c, { kind: 'man', x: 36, y: 90, h: 82, arm: 'reach' })}
      {person(c, { kind: 'boy', x: 73, y: 90, h: 46, cloth: 'gold' })}
    </>
  ),
  mother: (c) => (
    <>
      {spot(c, 36, 24)}
      {person(c, { kind: 'woman', x: 36, y: 90, h: 82, cloth: 'gold', arm: 'reach' })}
      {person(c, { kind: 'girl', x: 73, y: 90, h: 46, cloth: 'teal' })}
    </>
  ),
  he: (c) => (
    <>
      {spot(c, 78, 20)}
      {talkers(c)}
      {person(c, { kind: 'man', x: 78, y: 90, h: 80 })}
    </>
  ),
  she: (c) => (
    <>
      {spot(c, 78, 20)}
      {talkers(c)}
      {person(c, { kind: 'woman', x: 78, y: 90, h: 80, cloth: 'gold' })}
    </>
  ),
  they: (c) => (
    <>
      {spot(c, 73, 25)}
      {talkers(c)}
      {person(c, { kind: 'man', x: 73, y: 82, h: 58 })}
      {person(c, { kind: 'man', x: 62, y: 90, h: 58, cloth: 'gold' })}
      {person(c, { kind: 'man', x: 84, y: 90, h: 58, cloth: 'teal' })}
    </>
  ),
  theyWomen: (c) => (
    <>
      {spot(c, 73, 25)}
      {talkers(c)}
      {person(c, { kind: 'woman', x: 73, y: 82, h: 58 })}
      {person(c, { kind: 'woman', x: 61, y: 90, h: 58, cloth: 'gold' })}
      {person(c, { kind: 'woman', x: 85, y: 90, h: 58, cloth: 'teal' })}
    </>
  ),
  calling: (c) => (
    <>
      {person(c, { kind: 'man', x: 34, y: 94, h: 86, arm: 'mouth' })}
      <Path d="M62 22q6 8 0 16M72 15q11 15 0 30M82 8q16 22 0 44" fill="none" stroke={c.gold} strokeWidth={4.5} strokeLinecap="round" />
    </>
  ),
  sitting: (c) => (
    <>
      <Ellipse cx={50} cy={86} rx={42} ry={8} fill={c.tealWash} stroke={c.line} strokeWidth={2.6} />
      <Path d="M20 82Q22 68 40 68h20Q78 68 80 82Q64 90 50 82Q36 90 20 82z" fill={c.teal} stroke={c.line} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d="M35 74L38 46Q40 38 50 38Q60 38 62 46L65 74z" fill={c.goldWash} stroke={c.line} strokeWidth={2.6} strokeLinejoin="round" />
      <Circle cx={50} cy={25} r={12} fill={c.skin} stroke={c.line} strokeWidth={2.6} />
      <Path d="M37.5 25Q37 11 50 11Q63 11 62.5 25Q58 18 50 18Q42 18 37.5 25z" fill={c.dark} stroke={c.line} strokeWidth={2} />
    </>
  ),
  praying: (c) => (
    <>
      <Path d="M8 84h84l-6 9H14z" fill={c.tealWash} stroke={c.line} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d="M24 84Q14 70 26 58Q40 46 58 62L74 78L66 84L50 76L46 84z" fill={c.goldWash} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
      <Path d="M62 70L82 84" stroke={c.line} strokeWidth={8} strokeLinecap="round" />
      <Path d="M62 70L82 84" stroke={c.goldWash} strokeWidth={3.4} strokeLinecap="round" />
      <Circle cx={74} cy={75} r={8.5} fill={c.skin} stroke={c.line} strokeWidth={2.6} />
      <Path d="M69 68Q75 61 82 68L83 76Q77 68 69 68z" fill={c.gold} stroke={c.line} strokeWidth={2} strokeLinejoin="round" />
    </>
  ),
  walking: (c) => (
    <>
      {person(c, { kind: 'man', x: 56, y: 90, h: 82, walking: true })}
      <Path d="M8 92h84" stroke={c.line} strokeWidth={3} strokeLinecap="round" />
      <Path d="M8 80h20M14 62h16M10 44h18" stroke={c.gold} strokeWidth={4.5} strokeLinecap="round" />
    </>
  ),
  tall: (c) => (
    <>
      {spot(c, 34, 23)}
      {person(c, { kind: 'man', x: 34, y: 90, h: 86, cloth: 'gold' })}
      {person(c, { kind: 'man', x: 76, y: 90, h: 46 })}
    </>
  ),
  short: (c) => (
    <>
      {spot(c, 74, 18)}
      {person(c, { kind: 'man', x: 30, y: 90, h: 86 })}
      {person(c, { kind: 'man', x: 74, y: 90, h: 46, cloth: 'gold' })}
    </>
  ),
} satisfies Record<string, Drawing>;
