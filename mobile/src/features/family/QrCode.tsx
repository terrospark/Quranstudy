import { childDeviceText } from './familyText';
import QRCode from 'qrcode';
import { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';

/** Draws a QR code as one SVG path-free grid of squares. Always dark on white so it scans. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const { count, dark } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const cells: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(x, y)) cells.push([x, y]);
    return { count: n, dark: cells };
  }, [value]);
  const quiet = 2;
  const total = count + quiet * 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`} accessibilityLabel={childDeviceText('qrCode')}>
      <Rect x={0} y={0} width={total} height={total} fill="#fff" />
      {dark.map(([x, y]) => (
        <Rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} fill="#000" />
      ))}
    </Svg>
  );
}
