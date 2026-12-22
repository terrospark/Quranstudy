import { Circle, Ellipse, Path } from 'react-native-svg';
import type { Drawing, Inks } from './ink';
import { person } from './people';

/** The water jar that is moved about: x is its middle, y its foot. */
export function jar(c: Inks, x: number, y: number, h: number, fill = c.gold) {
  const s = h / 40;
  const p = (dx: number, dy: number) => `${x + dx * s} ${y + dy * s}`;
  return (
    <>
      <Path d={`M${p(-8, 0)}Q${p(-22, -14)} ${p(-6, -29)}L${p(-6, -34)}L${p(6, -34)}L${p(6, -29)}Q${p(22, -14)} ${p(8, 0)}z`} fill={fill} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
      <Path d={`M${p(-9, -37)}L${p(9, -37)}`} stroke={c.line} strokeWidth={6 * s + 1.6} strokeLinecap="round" />
    </>
  );
}

/** One table for every place word; only the jar moves. */
const back = (c: Inks) => <Path d="M31 46v28M85 46v28" stroke={c.line} strokeWidth={5} strokeLinecap="round" />;
const front = (c: Inks) => (
  <>
    <Path d="M18 58v32M72 58v32" stroke={c.line} strokeWidth={6} strokeLinecap="round" />
    <Path d="M12 54L28 40h64L77 54z" fill={c.tealWash} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
    <Path d="M12 54h65v6H12zM77 54L92 40v6L77 60z" fill={c.teal} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
  </>
);

const HOME = 'M56 88V50l3-7 5 6h20l5-6 3 7v38z';
const home = (c: Inks) => (
  <>
    <Path d={HOME} fill={c.goldWash} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
    <Path d="M67 88V72a7 7 0 0114 0v16z" fill={c.teal} stroke={c.line} strokeWidth={2.4} strokeLinejoin="round" />
  </>
);
const ground = (c: Inks) => <Path d="M6 90h88" stroke={c.line} strokeWidth={3} strokeLinecap="round" />;

export const PLACES = {
  on: (c) => (
    <>
      {back(c)}
      {front(c)}
      {jar(c, 52, 49, 38)}
    </>
  ),
  under: (c) => (
    <>
      {back(c)}
      {jar(c, 46, 90, 23)}
      {front(c)}
    </>
  ),
  behind: (c) => (
    <>
      {jar(c, 58, 72, 58)}
      {back(c)}
      {front(c)}
    </>
  ),
  inFront: (c) => (
    <>
      {back(c)}
      {front(c)}
      {jar(c, 45, 97, 50)}
    </>
  ),
  inside: (c) => (
    <>
      <Ellipse cx={50} cy={50} rx={36} ry={9} fill={c.dark} stroke={c.line} strokeWidth={2.4} />
      {jar(c, 50, 74, 52)}
      <Path d="M14 50Q16 92 34 92h32Q84 92 86 50Q72 60 50 60T14 50z" fill={c.tealWash} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
      <Path d="M19 68Q50 80 81 68M24 82Q50 92 76 82" fill="none" stroke={c.teal} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  near: (c) => (
    <>
      {ground(c)}
      {person(c, { kind: 'man', x: 28, y: 90, h: 78, arm: 'reach' })}
      {jar(c, 70, 90, 44)}
    </>
  ),
  far: (c) => (
    <>
      <Path d="M44 90Q62 34 82 34Q92 34 97 48V90z" fill={c.goldWash} stroke={c.line} strokeWidth={2.6} strokeLinejoin="round" />
      {ground(c)}
      {person(c, { kind: 'man', x: 20, y: 90, h: 78, arm: 'point' })}
      {jar(c, 82, 35, 20)}
      <Path d="M58 38l2-1.6M65 32l2-1.6" stroke={c.gold} strokeWidth={4.5} strokeLinecap="round" />
    </>
  ),
  goingTo: (c) => (
    <>
      {ground(c)}
      {home(c)}
      {person(c, { kind: 'man', x: 20, y: 90, h: 58, walking: true })}
      <Path d="M14 14h48M52 5l11 9-11 9" fill="none" stroke={c.gold} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  comingFrom: (c) => (
    <>
      {ground(c)}
      {home(c)}
      {person(c, { kind: 'man', x: 24, y: 90, h: 58, walking: true, left: true })}
      <Circle cx={74} cy={14} r={5} fill={c.gold} />
      <Path d="M74 14H20M31 5L20 14l11 9" fill="none" stroke={c.gold} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  goingOut: (c) => (
    <>
      <Path d="M40 90V18l5-8 6 7h28l6-7 5 8v72z" fill={c.goldWash} stroke={c.line} strokeWidth={2.8} strokeLinejoin="round" />
      <Path d="M52 90V46a13 13 0 0126 0v44z" fill={c.dark} stroke={c.line} strokeWidth={2.4} />
      {ground(c)}
      {person(c, { kind: 'man', x: 46, y: 90, h: 56, walking: true, left: true })}
      <Path d="M26 62H8M15 54l-8 8 8 8" fill="none" stroke={c.gold} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
} satisfies Record<string, Drawing>;
