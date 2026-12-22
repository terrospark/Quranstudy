import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Drawing, Inks } from './ink';
import { jar } from './places';

const edge = (c: Inks, w = 3) => ({ stroke: c.line, strokeWidth: w, strokeLinejoin: 'round', strokeLinecap: 'round' }) as const;

const sun = (c: Inks, x: number, y: number, r: number) => {
  const ray = (i: number) => {
    const [cos, sin] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    return `M${(x + cos * r * 1.4).toFixed(1)} ${(y + sin * r * 1.4).toFixed(1)}L${(x + cos * r * 1.85).toFixed(1)} ${(y + sin * r * 1.85).toFixed(1)}`;
  };
  return (
    <>
      <Path d={Array.from({ length: 8 }, (_, i) => ray(i)).join('')} stroke={c.gold} strokeWidth={r * 0.28} strokeLinecap="round" />
      <Circle cx={x} cy={y} r={r} fill={c.gold} {...edge(c)} />
    </>
  );
};
const star = (c: Inks, x: number, y: number, r: number, w = 3) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const [a, d] = [(i * Math.PI) / 5 - Math.PI / 2, i % 2 ? r * 0.45 : r];
    return `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`;
  });
  return <Path d={`M${points.join('L')}z`} fill={c.gold} {...edge(c, w)} />;
};
/** A mud wall with the rounded pinnacles of the Sahel. */
const wall = (c: Inks, fill: string, d: string) => <Path d={d} fill={fill} {...edge(c)} />;
const glass = (c: Inks) => (
  <>
    <Path d="M25 14h50l-7 74H32z" fill={c.paper} {...edge(c, 3.4)} />
    <Path d="M29 38q10-6 21 0t21 0l-4.6 47H33.500z" fill={c.tealWash} />
    <Path d="M28.5 38q10.5-6 21.5 0t21.5 0" fill="none" stroke={c.teal} strokeWidth={3.6} strokeLinecap="round" />
  </>
);
const car = (c: Inks) => (
  <>
    <Path d="M8 70V56q0-6 8-7l10-2 10-15q2-3 6-3h22q4 0 6 3l10 15 6 1q8 2 8 9v13z" fill={c.goldWash} {...edge(c)} />
    <Path d="M34 47l7-11h9v11zM56 47V36h8l7 11z" fill={c.tealWash} {...edge(c, 2.4)} />
    <Circle cx={28} cy={71} r={10} fill={c.teal} {...edge(c)} />
    <Circle cx={74} cy={71} r={10} fill={c.teal} {...edge(c)} />
    <Path d="M6 83h88" stroke={c.line} strokeWidth={3} strokeLinecap="round" />
  </>
);
const desk = (c: Inks) => (
  <>
    <Path d="M14 58h72v32H70V72H30v18H14z" fill={c.tealWash} {...edge(c)} />
    <Path d="M8 48h84v10H8z" fill={c.teal} {...edge(c)} />
    <Path d="M46 65h8" stroke={c.gold} strokeWidth={4} strokeLinecap="round" />
  </>
);
const pot = (c: Inks, x: number, y: number, h: number, on: boolean) => jar(c, x, y, h, on ? c.gold : c.paper);

export const THINGS = {
  house: (c) => (
    <>
      {wall(c, c.goldWash, 'M14 88V36l5-12 7 10h15l9-12 9 12h15l7-10 5 12v52z')}
      <Path d="M40 88V64a10 10 0 0120 0v24z" fill={c.teal} {...edge(c)} />
      <Path d="M22 50h11v11H22zM67 50h11v11H67z" fill={c.gold} {...edge(c, 2.4)} />
      <Path d="M6 88h88" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  door: (c) => (
    <>
      <Path d="M22 90V38a28 28 0 0156 0v52z" fill={c.goldWash} {...edge(c)} />
      <Path d="M31 90V40a19 19 0 0138 0v50z" fill={c.teal} {...edge(c)} />
      <Path d="M50 22v68M31 56h38" stroke={c.line} strokeWidth={2.6} />
      <Circle cx={57} cy={64} r={3.6} fill={c.gold} {...edge(c, 1.6)} />
      <Path d="M12 90h76" stroke={c.line} strokeWidth={3.6} strokeLinecap="round" />
    </>
  ),
  book: (c) => (
    <>
      <Path d="M8 28v54q22-6 42 4 20-10 42-4V28z" fill={c.teal} {...edge(c)} />
      <Path d="M50 32Q34 18 14 22v52q20-3 36 7 16-10 36-7V22Q66 18 50 32z" fill={c.paper} {...edge(c)} />
      <Path d="M50 32v49" stroke={c.line} strokeWidth={3} />
      <Path d="M22 34q11-1 20 5M22 46q11-1 20 5M22 58q11-1 20 5M78 34q-11-1-20 5M78 46q-11-1-20 5M78 58q-11-1-20 5" fill="none" stroke={c.gold} strokeWidth={3.2} strokeLinecap="round" />
    </>
  ),
  pen: (c) => (
    <>
      <Path d="M70 10l20 20-50 50-26 8 7-27z" fill={c.teal} {...edge(c)} />
      <Path d="M21 61l19 19-26 8z" fill={c.goldWash} {...edge(c)} />
      <Path d="M14 88l3.5-13 9.5 9z" fill={c.line} />
      <Path d="M60 20l20 20" stroke={c.gold} strokeWidth={5} />
      <Path d="M50 92h38" stroke={c.gold} strokeWidth={4.5} strokeLinecap="round" />
    </>
  ),
  mountain: (c) => (
    <>
      {sun(c, 78, 22, 8)}
      <Path d="M40 86L66 44l28 42z" fill={c.tealWash} {...edge(c)} />
      <Path d="M5 86L38 18l34 68z" fill={c.goldWash} {...edge(c)} />
      <Path d="M38 18L25 45l8 6 6-7 7 6 6-4z" fill={c.teal} {...edge(c, 2.4)} />
    </>
  ),
  star: (c) => star(c, 50, 53, 42),
  moon: (c) => (
    <>
      <Path d="M62 10A41 41 0 1090 66 34 34 0 0162 10z" fill={c.gold} {...edge(c)} />
      {star(c, 78, 28, 9, 2)}
    </>
  ),
  sun: (c) => sun(c, 50, 50, 23),
  sea: (c) => (
    <>
      <Path d="M4 50h92v38a6 6 0 01-6 6H10a6 6 0 01-6-6z" fill={c.tealWash} {...edge(c)} />
      <Path d="M12 64q8-7 16 0t16 0 16 0 16 0 14 0M12 80q8-7 16 0t16 0 16 0 16 0 14 0" fill="none" stroke={c.teal} strokeWidth={4} strokeLinecap="round" />
      <Path d="M46 38V8l22 30z" fill={c.goldWash} {...edge(c)} />
      <Path d="M26 42h48l-9 14H35z" fill={c.gold} {...edge(c)} />
    </>
  ),
  water: glass,
  cold: (c) => (
    <>
      {glass(c)}
      <Path d="M37 32l13-4 4 13-13 4zM52 44l12 3-3 12-12-3z" fill={c.paper} {...edge(c, 2.4)} />
      <Path d="M88 34v24M77.6 40l20.8 12M98.4 40L77.6 52M12 54v20M3.3 59l17.4 10M20.7 59L3.3 69" stroke={c.teal} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  mosque: (c) => (
    <>
      {wall(c, c.goldWash, 'M76 88V26l7-15 7 15v62z')}
      {wall(c, c.goldWash, 'M10 88V54h62v34z')}
      <Path d="M20 54q0-24 21-30 21 6 21 30z" fill={c.teal} {...edge(c)} />
      <Path d="M41 24v-5" stroke={c.line} strokeWidth={3} strokeLinecap="round" />
      <Path d="M44.5 7a6 6 0 10.5 10.5 7.5 7.5 0 01-.5-10.500z" fill={c.gold} stroke={c.line} strokeWidth={1.6} />
      <Path d="M33 88V72a8 8 0 0116 0v16z" fill={c.dark} />
      <Path d="M19 64v10M63 64v10M83 36v10" stroke={c.gold} strokeWidth={5} strokeLinecap="round" />
      <Path d="M4 88h92" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  desk,
  bookOnDesk: (c) => (
    <>
      {desk(c)}
      <Path d="M50 26Q40 18 26 21v24q14-3 24 3 10-6 24-3V21q-14-3-24 5zM50 26v22" fill={c.goldWash} {...edge(c, 2.8)} />
    </>
  ),
  city: (c) => (
    <>
      {wall(c, c.tealWash, 'M30 88V30l5-10 5 8h12l5-8 5 10v58z')}
      {wall(c, c.goldWash, 'M6 88V54l4-9 5 7h16l5-7 4 9v34z')}
      {wall(c, c.goldWash, 'M56 88V46l4-9 5 7h20l5-7 4 9v42z')}
      <Path d="M18 88V74a5 5 0 0110 0v14zM70 88V72a5.5 5.5 0 0111 0v16z" fill={c.teal} {...edge(c, 2.2)} />
      <Path d="M46 40v7M64 56v5M86 56v5M75 56v5M12 62v5M34 62v5" stroke={c.gold} strokeWidth={4.5} strokeLinecap="round" />
      <Path d="M3 88h94" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  key: (c) => (
    <G transform="rotate(-45 50 50)">
      <Path d="M44 45h50v10h-8v11h-9V55h-7v8h-9v-8H44z" fill={c.gold} {...edge(c)} />
      <Path d="M4 50a21 21 0 1042 0 21 21 0 10-42 0zm12 0a9 9 0 1118 0 9 9 0 11-18 0z" fill={c.gold} fillRule="evenodd" {...edge(c)} />
    </G>
  ),
  car,
  tree: (c) => (
    <>
      <Path d="M43 90q4-20 1-36h12q-3 16 1 36z" fill={c.gold} {...edge(c)} />
      <Path d="M22 58q-16-2-14-17 2-12 15-12 4-17 22-19 20-2 27 14 18-1 20 15 1 16-17 19-12 5-24 0-14 6-29 0z" fill={c.leaf} {...edge(c)} />
      <Path d="M28 42q6-6 12 0M54 30q6-6 12 0M60 48q6-6 12 0" fill="none" stroke={c.paper} strokeWidth={3} strokeLinecap="round" />
      <Path d="M22 90h56" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  school: (c) => (
    <>
      {wall(c, c.goldWash, 'M6 88V46h88v42z')}
      <Path d="M30 46L50 28l20 18v42H30z" fill={c.tealWash} {...edge(c)} />
      <Path d="M50 28V8h18l-5 6 5 6H50" fill={c.gold} {...edge(c, 2.6)} />
      <Path d="M43 88V70h14v18z" fill={c.dark} />
      <Path d="M12 58h11v11H12zM77 58h11v11H77z" fill={c.teal} {...edge(c, 2.2)} />
      <Path d="M50 48q-5-4-11-2.500v11q6-1.5 11 2 5-3.5 11-2v-11Q55 44 50 48zv10.5" fill={c.paper} {...edge(c, 2)} />
      <Path d="M3 88h94" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" />
    </>
  ),
  bed: (c) => (
    <>
      <Path d="M10 88V28M90 88V50" stroke={c.line} strokeWidth={6} strokeLinecap="round" />
      <Path d="M10 58h80v18H10z" fill={c.goldWash} {...edge(c)} />
      <Path d="M42 58q2-12 14-12h26q8 0 8 12v8H42z" fill={c.teal} {...edge(c)} />
      <Rect x={14} y={44} width={25} height={14} rx={6} fill={c.gold} {...edge(c)} />
    </>
  ),
  room: (c) => (
    <>
      <Path d="M8 10h84v80H8z" fill={c.paper} {...edge(c)} />
      <Path d="M24 12h52v50H24z" fill={c.goldWash} {...edge(c, 2.4)} />
      <Path d="M8 90l16-28h52l16 28z" fill={c.tealWash} {...edge(c, 2.4)} />
      <Path d="M8 10l16 2M92 10l-16 2" {...edge(c, 2.4)} />
      <Path d="M32 24h16v17H32zM40 24v17M32 32.500h16" fill={c.teal} {...edge(c, 2.2)} />
      <Path d="M56 62V38a7 7 0 0114 0v24z" fill={c.gold} {...edge(c, 2.4)} />
      <Path d="M30 82l6-12h28l6 12z" fill={c.teal} {...edge(c, 2.2)} />
    </>
  ),
  big: (c) => (
    <>
      {pot(c, 36, 92, 84, true)}
      {pot(c, 82, 92, 30, false)}
    </>
  ),
  small: (c) => (
    <>
      {pot(c, 36, 92, 84, false)}
      {pot(c, 82, 92, 30, true)}
    </>
  ),
  newJar: (c) => (
    <>
      {jar(c, 50, 92, 66)}
      <Path d="M34 72q-3-11 5-19" fill="none" stroke={c.paper} strokeWidth={4.5} strokeLinecap="round" />
      {star(c, 17, 30, 10, 2)}
      {star(c, 85, 24, 12, 2)}
      {star(c, 88, 60, 7, 2)}
    </>
  ),
  oldJar: (c) => (
    <>
      {jar(c, 50, 90, 66, c.goldWash)}
      <Path d="M40 24l7 8 5-5 8-2-4-7H42z" fill={c.paper} />
      <Path d="M39 25l8 8 5-6 9-1" fill="none" {...edge(c, 2.4)} />
      <Path d="M62 48l-9 9 7 7-9 10 5 6M31 62l7 5-2 8" fill="none" {...edge(c, 2.8)} />
      <Path d="M14 91l7-7 5 7zM78 91l5-10 9 10z" fill={c.goldWash} {...edge(c, 2.4)} />
    </>
  ),
  dawn: (c) => (
    <>
      <Path d="M6 12h88v76H6z" fill={c.tealWash} {...edge(c)} />
      <Path d="M7.5 66V56Q50 34 92.5 56V66z" fill={c.goldWash} />
      <Path d="M7.5 66V63Q50 50 92.5 63V66z" fill={c.gold} />
      <Path d="M6 66h88v22H6z" fill={c.teal} {...edge(c)} />
      {star(c, 22, 28, 6, 1.6)}
      {star(c, 76, 24, 5, 1.6)}
      {star(c, 50, 22, 4, 1.4)}
    </>
  ),
  makkah: (c) => (
    <>
      <Path d="M18 28l32-10 32 10v50L50 90 18 78z" fill={c.dark} {...edge(c)} />
      <Path d="M18 28l32 9 32-9" fill="none" stroke={c.gold} strokeWidth={1.6} />
      <Path d="M50 37v53" stroke={c.gold} strokeWidth={1.6} />
      <Path d="M18 40l32 9.5 32-9.500v8L50 57.5 18 48z" fill={c.gold} />
      <Path d="M60 85V66l11-3.500v18z" fill={c.gold} />
      <Ellipse cx={50} cy={94} rx={40} ry={2} fill={c.gold} />
    </>
  ),
} satisfies Record<string, Drawing>;
