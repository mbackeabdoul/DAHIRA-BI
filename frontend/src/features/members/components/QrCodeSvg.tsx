import { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  payload: string;
  size?: number;
  margin?: number;
  label?: string;
  className?: string;
}

interface QrRun {
  x: number;
  y: number;
  width: number;
}

export function QrCodeSvg({
  payload,
  size = 128,
  margin = 4,
  label = 'QR code carte de membre',
  className = '',
}: QrCodeSvgProps) {
  const matrix = useMemo(() => {
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const runs: QrRun[] = [];

    for (let row = 0; row < count; row += 1) {
      let runStart = -1;
      for (let col = 0; col <= count; col += 1) {
        const isDark = col < count && Boolean(qr.modules.get(row, col));
        if (isDark && runStart === -1) {
          runStart = col;
        } else if (!isDark && runStart !== -1) {
          runs.push({ x: runStart + margin, y: row + margin, width: col - runStart });
          runStart = -1;
        }
      }
    }

    return {
      viewBoxSize: count + margin * 2,
      runs,
    };
  }, [payload, margin]);

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${matrix.viewBoxSize} ${matrix.viewBoxSize}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect x={0} y={0} width={matrix.viewBoxSize} height={matrix.viewBoxSize} fill="#FFFFFF" />
      {matrix.runs.map((run) => (
        <rect
          key={`${run.y}-${run.x}`}
          x={run.x}
          y={run.y}
          width={run.width}
          height={1}
          fill="#181D16"
        />
      ))}
    </svg>
  );
}
