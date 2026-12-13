import React from 'react';
import type { ShapeBuilderParams, ShapeComputationResult, UnitSystem } from '../types/tracker';
import { formatAngle, formatMeasurement } from '../utils/geometry';

interface BlueprintPreviewProps {
  params: ShapeBuilderParams;
  unit: UnitSystem;
  result: ShapeComputationResult;
}

export const BlueprintPreview: React.FC<BlueprintPreviewProps> = ({
  params,
  unit,
  result,
}) => {
  const vbW = 540;
  const vbH = 310;
  const cx = vbW / 2;
  const cy = vbH / 2;

  const renderBox = () => {
    const isShell = params.constructionMethod === 'shell-wrap';
    const t = Math.max(0.01, params.materialThickness);
    const clr = Math.max(0, params.clearance);
    const outerW = isShell ? params.width + 2 * t + 2 * clr : params.width;
    const outerH = isShell ? params.height + 2 * t + 2 * clr : params.height;

    const maxDrawW = 300;
    const maxDrawH = 190;
    const scale = Math.min(maxDrawW / Math.max(1, outerW), maxDrawH / Math.max(1, outerH));

    const dw = outerW * scale;
    const dh = outerH * scale;
    const dt = Math.min(Math.max(4, t * scale), Math.min(dw, dh) * 0.25);

    const x = cx - dw / 2;
    const y = cy - dh / 2;

    const isMiter = params.constructionMethod === 'miter-45';
    const isTopOver = params.constructionMethod === 'butt-top-over';

    const shelfCount = Math.max(0, Math.min(8, Math.round(params.shelves)));
    const divCount = Math.max(0, Math.min(6, Math.round(params.dividers)));

    return (
      <g>
        {/* Outer carcase */}
        <rect
          x={x}
          y={y}
          width={dw}
          height={dh}
          fill="#f2eadc"
          stroke="#1a1916"
          strokeWidth={1.8}
        />
        {/* Inner cavity */}
        <rect
          x={x + dt}
          y={y + dt}
          width={Math.max(0, dw - 2 * dt)}
          height={Math.max(0, dh - 2 * dt)}
          fill="#ffffff"
          stroke="#1a1916"
          strokeWidth={1.2}
        />

        {/* Joinery seam lines */}
        {isMiter ? (
          <g stroke="#c85a32" strokeWidth={1.4} strokeDasharray="3,2">
            <line x1={x} y1={y} x2={x + dt} y2={y + dt} />
            <line x1={x + dw} y1={y} x2={x + dw - dt} y2={y + dt} />
            <line x1={x} y1={y + dh} x2={x + dt} y2={y + dh - dt} />
            <line x1={x + dw} y1={y + dh} x2={x + dw - dt} y2={y + dh - dt} />
          </g>
        ) : isTopOver ? (
          <g stroke="#c85a32" strokeWidth={1.4}>
            <line x1={x + dt} y1={y + dt} x2={x + dt} y2={y + dt} />
            <line x1={x} y1={y + dt} x2={x + dt} y2={y + dt} />
            <line x1={x + dw - dt} y1={y + dt} x2={x + dw} y2={y + dt} />
            <line x1={x} y1={y + dh - dt} x2={x + dt} y2={y + dh - dt} />
            <line x1={x + dw - dt} y1={y + dh - dt} x2={x + dw} y2={y + dh - dt} />
          </g>
        ) : (
          <g stroke="#c85a32" strokeWidth={1.4}>
            <line x1={x + dt} y1={y} x2={x + dt} y2={y + dt} />
            <line x1={x + dw - dt} y1={y} x2={x + dw - dt} y2={y + dt} />
            <line x1={x + dt} y1={y + dh - dt} x2={x + dt} y2={y + dh} />
            <line x1={x + dw - dt} y1={y + dh - dt} x2={x + dw - dt} y2={y + dh} />
          </g>
        )}

        {/* Shelves */}
        {Array.from({ length: shelfCount }).map((_, idx) => {
          const sy = y + dt + ((dh - 2 * dt) * (idx + 1)) / (shelfCount + 1) - dt / 2;
          return (
            <rect
              key={`shelf-${idx}`}
              x={x + dt}
              y={sy}
              width={Math.max(0, dw - 2 * dt)}
              height={Math.max(3, dt * 0.85)}
              fill="#e9dfd0"
              stroke="#5c574d"
              strokeWidth={1}
            />
          );
        })}

        {/* Dividers */}
        {Array.from({ length: divCount }).map((_, idx) => {
          const dx = x + dt + ((dw - 2 * dt) * (idx + 1)) / (divCount + 1) - dt / 2;
          return (
            <rect
              key={`div-${idx}`}
              x={dx}
              y={y + dt}
              width={Math.max(3, dt * 0.85)}
              height={Math.max(0, dh - 2 * dt)}
              fill="#e9dfd0"
              stroke="#5c574d"
              strokeWidth={1}
            />
          );
        })}

        {/* Width Dimension Line */}
        <g stroke="#255785" strokeWidth={1.2} fill="#255785">
          <line x1={x} y1={y - 22} x2={x + dw} y2={y - 22} />
          <line x1={x} y1={y - 27} x2={x} y2={y - 4} />
          <line x1={x + dw} y1={y - 27} x2={x + dw} y2={y - 4} />
          <rect x={cx - 48} y={y - 33} width={96} height={18} rx={3} fill="#faf8f4" stroke="none" />
          <text
            x={cx}
            y={y - 20}
            textAnchor="middle"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            W: {formatMeasurement(outerW, unit)}
          </text>
        </g>

        {/* Height Dimension Line */}
        <g stroke="#255785" strokeWidth={1.2} fill="#255785">
          <line x1={x - 24} y1={y} x2={x - 24} y2={y + dh} />
          <line x1={x - 29} y1={y} x2={x - 4} y2={y} />
          <line x1={x - 29} y1={y + dh} x2={x - 4} y2={y + dh} />
          <rect x={x - 74} y={cy - 10} width={96} height={18} rx={3} fill="#faf8f4" stroke="none" />
          <text
            x={x - 26}
            y={cy + 3}
            textAnchor="middle"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            H: {formatMeasurement(outerH, unit)}
          </text>
        </g>

        {/* Depth & Thickness Label */}
        <text
          x={cx}
          y={y + dh + 24}
          textAnchor="middle"
          fontSize="11"
          fill="#5c574d"
          fontFamily="JetBrains Mono, monospace"
        >
          Depth: {formatMeasurement(params.depth, unit)} · Stock Thickness: {formatMeasurement(t, unit)}
        </text>
      </g>
    );
  };

  const renderPolygonFrame = () => {
    const n = Math.max(3, Math.min(12, Math.round(params.sides)));
    if (n === 4) {
      const rw = Math.max(0.1, params.railWidth);
      const outerW = params.sizeReference === 'outer' ? params.width : params.width + 2 * rw;
      const outerH = params.sizeReference === 'outer' ? params.height : params.height + 2 * rw;
      const scale = Math.min(280 / Math.max(1, outerW), 190 / Math.max(1, outerH));
      const dw = outerW * scale;
      const dh = outerH * scale;
      const drw = Math.min(Math.max(8, rw * scale), Math.min(dw, dh) * 0.35);
      const x = cx - dw / 2;
      const y = cy - dh / 2;

      return (
        <g>
          <rect x={x} y={y} width={dw} height={dh} fill="#f2eadc" stroke="#1a1916" strokeWidth={1.8} />
          <rect
            x={x + drw}
            y={y + drw}
            width={Math.max(0, dw - 2 * drw)}
            height={Math.max(0, dh - 2 * drw)}
            fill="#ffffff"
            stroke="#1a1916"
            strokeWidth={1.3}
          />
          <g stroke="#c85a32" strokeWidth={1.3} strokeDasharray="3,2">
            <line x1={x} y1={y} x2={x + drw} y2={y + drw} />
            <line x1={x + dw} y1={y} x2={x + dw - drw} y2={y + drw} />
            <line x1={x} y1={y + dh} x2={x + drw} y2={y + dh - drw} />
            <line x1={x + dw} y1={y + dh} x2={x + dw - drw} y2={y + dh - drw} />
          </g>
          <text
            x={cx}
            y={y - 14}
            textAnchor="middle"
            fontSize="11"
            fill="#255785"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            Outer: {formatMeasurement(outerW, unit)} × {formatMeasurement(outerH, unit)}
          </text>
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            fontSize="11"
            fill="#5c574d"
            fontFamily="JetBrains Mono, monospace"
          >
            Opening: {formatMeasurement(Math.max(0, outerW - 2 * rw), unit)} ×{' '}
            {formatMeasurement(Math.max(0, outerH - 2 * rw), unit)}
          </text>
        </g>
      );
    }

    const outerR = 105;
    const innerR = Math.max(25, outerR * (1 - Math.min(0.6, params.railWidth / Math.max(1, params.width / 2))));
    const outerPts: string[] = [];
    const innerPts: string[] = [];
    const miterLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n - Math.PI / 2;
      const ox = cx + outerR * Math.cos(a);
      const oy = cy + outerR * Math.sin(a);
      const ix = cx + innerR * Math.cos(a);
      const iy = cy + innerR * Math.sin(a);
      outerPts.push(`${ox.toFixed(1)},${oy.toFixed(1)}`);
      innerPts.push(`${ix.toFixed(1)},${iy.toFixed(1)}`);
      miterLines.push({ x1: ox, y1: oy, x2: ix, y2: iy });
    }

    return (
      <g>
        <polygon points={outerPts.join(' ')} fill="#f2eadc" stroke="#1a1916" strokeWidth={1.8} />
        <polygon points={innerPts.join(' ')} fill="#ffffff" stroke="#1a1916" strokeWidth={1.3} />
        {miterLines.map((l, idx) => (
          <line
            key={idx}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke="#c85a32"
            strokeWidth={1.2}
            strokeDasharray="3,2"
          />
        ))}
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#1a1916"
          fontFamily="JetBrains Mono, monospace"
        >
          {n}-SIDED
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fontSize="11"
          fill="#c85a32"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Miter: {formatAngle(180 / n)}
        </text>
      </g>
    );
  };

  const renderWedge = () => {
    const run = Math.max(0.1, params.width);
    const angle = Math.max(1, Math.min(85, params.angleDeg));
    const rise = run * Math.tan((angle * Math.PI) / 180);
    const hyp = run / Math.cos((angle * Math.PI) / 180);

    const scale = Math.min(310 / run, 185 / Math.max(0.1, rise));
    const dw = run * scale;
    const dh = rise * scale;

    const x0 = cx - dw / 2;
    const y0 = cy + dh / 2;
    const x1 = x0 + dw;
    const y1 = y0;
    const x2 = x1;
    const y2 = y0 - dh;

    return (
      <g>
        <polygon
          points={`${x0},${y0} ${x1},${y1} ${x2},${y2}`}
          fill="#f2eadc"
          stroke="#1a1916"
          strokeWidth={2}
        />
        {/* 90 deg corner */}
        <polyline
          points={`${x1 - 14},${y1} ${x1 - 14},${y1 - 14} ${x1},${y1 - 14}`}
          fill="none"
          stroke="#5c574d"
          strokeWidth={1.2}
        />
        {/* Angle arc */}
        <path
          d={`M ${x0 + 34} ${y0} A 34 34 0 0 0 ${x0 + 34 * Math.cos((angle * Math.PI) / 180)} ${
            y0 - 34 * Math.sin((angle * Math.PI) / 180)
          }`}
          fill="none"
          stroke="#c85a32"
          strokeWidth={2}
        />
        <text
          x={x0 + 44}
          y={y0 - 8}
          fontSize="11"
          fontWeight="700"
          fill="#c85a32"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatAngle(angle)}
        </text>
        <text
          x={(x0 + x1) / 2}
          y={y0 + 20}
          textAnchor="middle"
          fontSize="11"
          fill="#255785"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Run: {formatMeasurement(run, unit)}
        </text>
        <text
          x={x1 + 12}
          y={(y1 + y2) / 2}
          fontSize="11"
          fill="#255785"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Rise: {formatMeasurement(rise, unit)}
        </text>
        <text
          x={(x0 + x2) / 2 - 12}
          y={(y0 + y2) / 2 - 10}
          textAnchor="end"
          fontSize="11"
          fill="#1a1916"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Slope: {formatMeasurement(hyp, unit)}
        </text>
      </g>
    );
  };

  const renderTrapezoid = () => {
    const bottomW = Math.max(0.1, params.width);
    const h = Math.max(0.1, params.height);
    const leftDeg = Math.max(15, Math.min(90, params.leftAngleDeg));
    const rightDeg = Math.max(15, Math.min(90, params.rightAngleDeg));
    const leftOff = h / Math.tan((leftDeg * Math.PI) / 180);
    const rightOff = h / Math.tan((rightDeg * Math.PI) / 180);
    const topW = Math.max(0, bottomW - leftOff - rightOff);

    const scale = Math.min(310 / bottomW, 185 / h);
    const dw = bottomW * scale;
    const dh = h * scale;
    const dl = leftOff * scale;
    const dr = rightOff * scale;

    const x0 = cx - dw / 2;
    const y0 = cy + dh / 2;
    const x1 = x0 + dw;
    const y1 = y0;
    const x2 = x1 - dr;
    const y2 = y0 - dh;
    const x3 = x0 + dl;
    const y3 = y0 - dh;

    return (
      <g>
        <polygon
          points={`${x0},${y0} ${x1},${y1} ${x2},${y2} ${x3},${y3}`}
          fill="#f2eadc"
          stroke="#1a1916"
          strokeWidth={2}
        />
        <text
          x={cx}
          y={y3 - 12}
          textAnchor="middle"
          fontSize="11"
          fill="#255785"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Top: {formatMeasurement(topW, unit)}
        </text>
        <text
          x={cx}
          y={y0 + 20}
          textAnchor="middle"
          fontSize="11"
          fill="#255785"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          Bottom: {formatMeasurement(bottomW, unit)} · H: {formatMeasurement(h, unit)}
        </text>
        <text
          x={x0 + 18}
          y={y0 - 8}
          fontSize="10"
          fill="#c85a32"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {formatAngle(leftDeg)}
        </text>
        <text
          x={x1 - 42}
          y={y1 - 8}
          fontSize="10"
          fill="#c85a32"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {formatAngle(rightDeg)}
        </text>
      </g>
    );
  };

  const renderRing = () => {
    const outerD = Math.max(1, params.diameter);
    const rw = Math.min(Math.max(0.1, params.railWidth), outerD / 2 - 0.1);
    const innerD = outerD - 2 * rw;
    const segs = Math.max(4, Math.min(36, Math.round(params.segments)));

    const outerR = 108;
    const innerR = Math.max(22, outerR * (innerD / outerD));

    return (
      <g>
        <circle cx={cx} cy={cy} r={outerR} fill="#f2eadc" stroke="#1a1916" strokeWidth={1.8} />
        <circle cx={cx} cy={cy} r={innerR} fill="#ffffff" stroke="#1a1916" strokeWidth={1.4} />
        {Array.from({ length: segs }).map((_, idx) => {
          const a = (idx * 2 * Math.PI) / segs;
          return (
            <line
              key={idx}
              x1={cx + innerR * Math.cos(a)}
              y1={cy + innerR * Math.sin(a)}
              x2={cx + outerR * Math.cos(a)}
              y2={cy + outerR * Math.sin(a)}
              stroke="#c85a32"
              strokeWidth={1.1}
              strokeDasharray="3,2"
            />
          );
        })}
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#1a1916"
          fontFamily="JetBrains Mono, monospace"
        >
          Ø {formatMeasurement(outerD, unit)}
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fontSize="10"
          fill="#c85a32"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          {segs} staves · {formatAngle(180 / segs)}
        </text>
      </g>
    );
  };

  return (
    <div className="blueprint-stage">
      <div className="blueprint-svg-wrap">
        <svg viewBox={`0 0 ${vbW} ${vbH}`} width="100%" height="300" role="img" aria-label="Shape blueprint preview">
          {params.shapeType === 'box' && renderBox()}
          {params.shapeType === 'polygon-frame' && renderPolygonFrame()}
          {params.shapeType === 'wedge' && renderWedge()}
          {params.shapeType === 'trapezoid' && renderTrapezoid()}
          {params.shapeType === 'ring' && renderRing()}
        </svg>
      </div>

      <div className="metrics-strip">
        {result.summaryMetrics.map((m) => (
          <div key={m.label} className="metric-box">
            <div className="metric-label">{m.label}</div>
            <div className="metric-value">{m.value}</div>
            {m.hint && <div className="metric-hint">{m.hint}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
