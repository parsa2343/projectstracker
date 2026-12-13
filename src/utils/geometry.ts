import type {
  ComputedCutPiece,
  ConstructionMethod,
  ShapeBuilderParams,
  ShapeComputationResult,
  UnitSystem,
} from '../types/tracker';

const MM_PER_INCH = 25.4;

export function convertUnit(value: number, from: UnitSystem, to: UnitSystem): number {
  if (from === to) return value;
  if (from === 'imperial' && to === 'metric') {
    return Number((value * MM_PER_INCH).toFixed(2));
  }
  return Number((value / MM_PER_INCH).toFixed(3));
}

export function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Formats a decimal inch value into nearest 1/16" fraction (e.g., 18.375 -> 18 3/8").
 */
export function formatInchesFraction(value: number, precision = 16): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const whole = Math.floor(abs);
  const frac = abs - whole;
  const roundedNum = Math.round(frac * precision);

  if (roundedNum === 0) {
    return `${sign}${whole}"`;
  }
  if (roundedNum === precision) {
    return `${sign}${whole + 1}"`;
  }
  const divisor = gcd(roundedNum, precision);
  const num = roundedNum / divisor;
  const den = precision / divisor;
  if (whole === 0) {
    return `${sign}${num}/${den}"`;
  }
  return `${sign}${whole} ${num}/${den}"`;
}

export function formatMeasurement(value: number, unit: UnitSystem, includeDecimal = false): string {
  if (!Number.isFinite(value)) return '—';
  if (unit === 'metric') {
    const rounded = Number(value.toFixed(1));
    return `${rounded} mm`;
  }
  const frac = formatInchesFraction(value, 16);
  if (includeDecimal) {
    const dec = Number(value.toFixed(3));
    return `${frac} (${dec}")`;
  }
  return frac;
}

export function formatAngle(deg: number): string {
  if (!Number.isFinite(deg)) return '0°';
  return `${Number(deg.toFixed(1))}°`;
}

export function getDefaultParams(unit: UnitSystem): ShapeBuilderParams {
  if (unit === 'metric') {
    return {
      shapeType: 'box',
      constructionMethod: 'butt-sides-over',
      width: 600,
      height: 450,
      depth: 350,
      materialThickness: 18,
      backThickness: 6,
      dadoDepth: 6,
      kerf: 3.2,
      clearance: 1.5,
      shelves: 1,
      dividers: 0,
      includeBack: true,
      sides: 4,
      railWidth: 50,
      sizeReference: 'outer',
      angleDeg: 30,
      topWidth: 400,
      leftAngleDeg: 75,
      rightAngleDeg: 75,
      diameter: 500,
      segments: 8,
      assemblyName: 'Workbench Cabinet Shell',
      materialName: '18mm Baltic Birch',
    };
  }
  return {
    shapeType: 'box',
    constructionMethod: 'butt-sides-over',
    width: 24,
    height: 18,
    depth: 14,
    materialThickness: 0.75,
    backThickness: 0.25,
    dadoDepth: 0.25,
    kerf: 0.125,
    clearance: 0.0625,
    shelves: 1,
    dividers: 0,
    includeBack: true,
    sides: 4,
    railWidth: 2,
    sizeReference: 'outer',
    angleDeg: 30,
    topWidth: 16,
    leftAngleDeg: 75,
    rightAngleDeg: 75,
    diameter: 20,
    segments: 8,
    assemblyName: 'Workbench Cabinet Shell',
    materialName: '3/4" Baltic Birch',
  };
}

export const CONSTRUCTION_METHOD_LABELS: Record<
  ConstructionMethod,
  { label: string; short: string; description: string }
> = {
  'butt-sides-over': {
    label: 'Butt Joint (Sides Overlap Top/Bottom)',
    short: 'Sides Over',
    description: 'Side panels span full height; top & bottom fit between sides.',
  },
  'butt-top-over': {
    label: 'Butt Joint (Top/Bottom Overlap Sides)',
    short: 'Top/Bot Over',
    description: 'Top & bottom span full width; sides fit between them.',
  },
  'miter-45': {
    label: 'Mitered Corners (45°)',
    short: '45° Miter',
    description: 'All 4 outer panels span full outer dimensions with 45° bevel cuts.',
  },
  'rabbet-dado': {
    label: 'Rabbet / Dado Inset',
    short: 'Rabbet/Dado',
    description: 'Top & bottom seat into dadoes/rabbets cut into full-height sides.',
  },
  'frame-inset': {
    label: 'Frame + Inset Panel',
    short: 'Frame + Inset',
    description: 'Outer frame with clearance gap for an inset panel or gear face.',
  },
  'shell-wrap': {
    label: 'Outer Shell Around Inner Cavity',
    short: 'Cavity Wrap',
    description: 'Entered Width/Height/Depth define the clear interior; outer shell expands by wall thickness.',
  },
};

export function computeShapeGeometry(
  params: ShapeBuilderParams,
  unit: UnitSystem
): ShapeComputationResult {
  const warnings: string[] = [];
  const cuts: ComputedCutPiece[] = [];
  const summaryMetrics: Array<{ label: string; value: string; hint?: string }> = [];

  const t = Math.max(0.01, params.materialThickness);
  const bt = Math.max(0.01, params.backThickness);
  const dado = Math.min(Math.max(0, params.dadoDepth), t * 0.75);
  const kerf = Math.max(0, params.kerf);
  const clr = Math.max(0, params.clearance);

  if (params.shapeType === 'box') {
    const isShellWrap = params.constructionMethod === 'shell-wrap';
    const outerW = isShellWrap ? params.width + 2 * t + 2 * clr : params.width;
    const outerH = isShellWrap ? params.height + 2 * t + 2 * clr : params.height;
    const outerD = isShellWrap
      ? params.depth + (params.includeBack ? bt : 0) + clr
      : params.depth;

    const innerW = Math.max(0, outerW - 2 * t);
    const innerH = Math.max(0, outerH - 2 * t);
    const innerD = Math.max(0, outerD - (params.includeBack ? bt : 0));

    if (innerW <= 0 || innerH <= 0) {
      warnings.push('Material thickness exceeds overall box width or height.');
    }

    let sideH = outerH;
    let topBotW = innerW;
    let miter = 0;
    let bevel = 0;

    switch (params.constructionMethod) {
      case 'butt-sides-over':
      case 'shell-wrap':
        sideH = outerH;
        topBotW = innerW;
        break;
      case 'butt-top-over':
        sideH = innerH;
        topBotW = outerW;
        break;
      case 'miter-45':
        sideH = outerH;
        topBotW = outerW;
        bevel = 45;
        break;
      case 'rabbet-dado':
        sideH = outerH;
        topBotW = innerW + 2 * dado;
        break;
      case 'frame-inset':
        sideH = outerH;
        topBotW = innerW - 2 * clr;
        break;
    }

    const panelDepth = params.includeBack && params.constructionMethod === 'rabbet-dado'
      ? outerD
      : outerD;

    cuts.push({
      id: 'side-panels',
      label: 'Left & Right Sides',
      quantity: 2,
      length: Math.max(0, sideH),
      width: Math.max(0, panelDepth),
      thickness: t,
      miterAngle: miter,
      bevelAngle: bevel,
      notes:
        params.constructionMethod === 'miter-45'
          ? '45° bevel on top & bottom ends'
          : params.constructionMethod === 'rabbet-dado'
          ? `Cut ${formatMeasurement(dado, unit)} dado/rabbet for top & bottom`
          : 'Square 90° cuts',
    });

    cuts.push({
      id: 'top-bottom-panels',
      label: 'Top & Bottom Panels',
      quantity: 2,
      length: Math.max(0, topBotW),
      width: Math.max(0, panelDepth),
      thickness: t,
      miterAngle: miter,
      bevelAngle: bevel,
      notes:
        params.constructionMethod === 'miter-45'
          ? '45° bevel on both ends'
          : params.constructionMethod === 'frame-inset'
          ? `Includes ${formatMeasurement(clr, unit)} clearance per side`
          : 'Square 90° cuts',
    });

    if (params.shelves > 0) {
      const shelfW =
        params.constructionMethod === 'rabbet-dado'
          ? innerW + 2 * dado
          : innerW - clr;
      const shelfD = Math.max(0, innerD - clr);
      cuts.push({
        id: 'shelves',
        label: 'Interior Shelf',
        quantity: params.shelves,
        length: Math.max(0, shelfW),
        width: shelfD,
        thickness: t,
        miterAngle: 0,
        bevelAngle: 0,
        notes:
          params.constructionMethod === 'rabbet-dado'
            ? `Fits ${formatMeasurement(dado, unit)} dadoes`
            : `Clearance ${formatMeasurement(clr, unit)} for easy slide-in`,
      });
    }

    if (params.dividers > 0) {
      const bayHeight =
        params.shelves > 0
          ? (innerH - params.shelves * t) / (params.shelves + 1)
          : innerH;
      cuts.push({
        id: 'dividers',
        label: 'Vertical Divider',
        quantity: params.dividers,
        length: Math.max(0, innerH),
        width: Math.max(0, innerD - clr),
        thickness: t,
        miterAngle: 0,
        bevelAngle: 0,
        notes: `Full height; bay height ≈ ${formatMeasurement(bayHeight, unit)}`,
      });
    }

    if (params.includeBack) {
      const backW =
        params.constructionMethod === 'rabbet-dado'
          ? innerW + 2 * dado
          : outerW;
      const backH =
        params.constructionMethod === 'rabbet-dado'
          ? innerH + 2 * dado
          : outerH;
      cuts.push({
        id: 'back-panel',
        label: 'Back Panel',
        quantity: 1,
        length: Math.max(0, backH),
        width: Math.max(0, backW),
        thickness: bt,
        miterAngle: 0,
        bevelAngle: 0,
        notes:
          params.constructionMethod === 'rabbet-dado'
            ? 'Inset into rear rabbet'
            : 'Flush surface-mounted back',
      });
    }

    const diag = Math.hypot(outerW, outerH);
    summaryMetrics.push(
      { label: 'Outer Dimensions', value: `${formatMeasurement(outerW, unit)} × ${formatMeasurement(outerH, unit)} × ${formatMeasurement(outerD, unit)}` },
      { label: 'Clear Interior', value: `${formatMeasurement(innerW, unit)} × ${formatMeasurement(innerH, unit)} × ${formatMeasurement(innerD, unit)}` },
      { label: 'Square Check Diagonal', value: formatMeasurement(diag, unit), hint: 'Measure corner-to-corner to verify 90° square' }
    );
  } else if (params.shapeType === 'polygon-frame') {
    const n = Math.max(3, Math.min(12, Math.round(params.sides)));
    const rw = Math.max(0.1, params.railWidth);
    const miterAngle = 180 / n; // Angle off 90° square for miter saw

    if (n === 4) {
      // Rectangular frame using Width x Height
      const outerW = params.sizeReference === 'outer' ? params.width : params.width + 2 * rw;
      const outerH = params.sizeReference === 'outer' ? params.height : params.height + 2 * rw;
      const innerW = Math.max(0, outerW - 2 * rw);
      const innerH = Math.max(0, outerH - 2 * rw);

      if (innerW <= 0 || innerH <= 0) {
        warnings.push('Rail width is too wide for the specified frame size.');
      }

      const isMiter = params.constructionMethod === 'miter-45' || params.constructionMethod === 'frame-inset';
      const horizLen = isMiter ? outerW : params.constructionMethod === 'butt-sides-over' ? innerW : outerW;
      const vertLen = isMiter ? outerH : params.constructionMethod === 'butt-top-over' ? innerH : outerH;

      cuts.push({
        id: 'frame-top-bottom',
        label: 'Top & Bottom Rails',
        quantity: 2,
        length: Math.max(0, horizLen),
        width: rw,
        thickness: t,
        miterAngle: isMiter ? 45 : 0,
        bevelAngle: 0,
        notes: isMiter ? '45° miter on both ends (long-point to long-point)' : '90° square butt cut',
      });
      cuts.push({
        id: 'frame-left-right',
        label: 'Left & Right Stiles',
        quantity: 2,
        length: Math.max(0, vertLen),
        width: rw,
        thickness: t,
        miterAngle: isMiter ? 45 : 0,
        bevelAngle: 0,
        notes: isMiter ? '45° miter on both ends (long-point to long-point)' : '90° square butt cut',
      });

      summaryMetrics.push(
        { label: 'Outer Frame', value: `${formatMeasurement(outerW, unit)} × ${formatMeasurement(outerH, unit)}` },
        { label: 'Inner Opening', value: `${formatMeasurement(innerW, unit)} × ${formatMeasurement(innerH, unit)}` },
        { label: 'Miter Saw Setting', value: isMiter ? '45.0°' : '0.0° (Square)' },
        { label: 'Diagonal Check', value: formatMeasurement(Math.hypot(outerW, outerH), unit) }
      );
    } else {
      // Regular N-gon frame based on flat-to-flat / outer width
      const outerSpan = params.width;
      const outerRadius = outerSpan / 2;
      const outerSide = 2 * outerRadius * Math.sin(Math.PI / n);
      const innerApothem = Math.max(0, outerRadius * Math.cos(Math.PI / n) - rw);
      const innerRadius = innerApothem / Math.cos(Math.PI / n);
      const innerSide = Math.max(0, 2 * innerRadius * Math.sin(Math.PI / n));
      const interiorCornerAngle = ((n - 2) * 180) / n;

      if (innerApothem <= 0) {
        warnings.push('Rail width exceeds polygon radius.');
      }

      cuts.push({
        id: 'polygon-sides',
        label: `${n}-Sided Frame Segment`,
        quantity: n,
        length: outerSide,
        width: rw,
        thickness: t,
        miterAngle: miterAngle,
        bevelAngle: 0,
        notes: `Set miter saw to ${formatAngle(miterAngle)} on both ends; inner edge ≈ ${formatMeasurement(innerSide, unit)}`,
      });

      summaryMetrics.push(
        { label: 'Polygon Sides', value: `${n} sides` },
        { label: 'Miter Saw Angle', value: formatAngle(miterAngle), hint: `Interior corner = ${formatAngle(interiorCornerAngle)}` },
        { label: 'Outer Segment Length', value: formatMeasurement(outerSide, unit) },
        { label: 'Inner Segment Length', value: formatMeasurement(innerSide, unit) }
      );
    }
  } else if (params.shapeType === 'wedge') {
    const run = Math.max(0.1, params.width);
    const angle = Math.max(1, Math.min(85, params.angleDeg));
    const rad = (angle * Math.PI) / 180;
    const rise = run * Math.tan(rad);
    const hypotenuse = run / Math.cos(rad);
    const topAngle = 90 - angle;
    const area = 0.5 * run * rise;

    cuts.push({
      id: 'wedge-hypotenuse',
      label: 'Sloped Top / Brace',
      quantity: 1,
      length: hypotenuse,
      width: params.depth,
      thickness: t,
      miterAngle: angle,
      bevelAngle: 0,
      notes: `Cut ${formatAngle(angle)} at base & ${formatAngle(topAngle)} at peak`,
    });
    cuts.push({
      id: 'wedge-base',
      label: 'Base Run Member',
      quantity: 1,
      length: run,
      width: params.depth,
      thickness: t,
      miterAngle: 0,
      bevelAngle: 0,
      notes: 'Square base or dadoed seat',
    });
    cuts.push({
      id: 'wedge-rise',
      label: 'Vertical Rise Support',
      quantity: 1,
      length: rise,
      width: params.depth,
      thickness: t,
      miterAngle: 0,
      bevelAngle: 0,
      notes: '90° vertical upright',
    });

    summaryMetrics.push(
      { label: 'Base Run × Rise', value: `${formatMeasurement(run, unit)} × ${formatMeasurement(rise, unit)}` },
      { label: 'Slope (Hypotenuse)', value: formatMeasurement(hypotenuse, unit) },
      { label: 'Angles (Base / Peak)', value: `${formatAngle(angle)} / ${formatAngle(topAngle)}` },
      { label: 'Side Profile Area', value: `${area.toFixed(2)} ${unit === 'metric' ? 'mm²' : 'in²'}` }
    );
  } else if (params.shapeType === 'trapezoid') {
    const bottomW = Math.max(0.1, params.width);
    const h = Math.max(0.1, params.height);
    const leftDeg = Math.max(15, Math.min(90, params.leftAngleDeg));
    const rightDeg = Math.max(15, Math.min(90, params.rightAngleDeg));

    const leftOffset = h / Math.tan((leftDeg * Math.PI) / 180);
    const rightOffset = h / Math.tan((rightDeg * Math.PI) / 180);
    const topW = bottomW - leftOffset - rightOffset;

    if (topW <= 0) {
      warnings.push('Angles are too shallow for this height & bottom width (top edges cross).');
    }

    const leftEdge = h / Math.sin((leftDeg * Math.PI) / 180);
    const rightEdge = h / Math.sin((rightDeg * Math.PI) / 180);
    const area = 0.5 * (bottomW + Math.max(0, topW)) * h;

    cuts.push({
      id: 'trap-panel',
      label: 'Trapezoid Panel',
      quantity: 1,
      length: bottomW,
      width: h,
      thickness: t,
      miterAngle: 90 - leftDeg,
      bevelAngle: 90 - rightDeg,
      notes: `Top width: ${formatMeasurement(Math.max(0, topW), unit)}; Left cut: ${formatAngle(90 - leftDeg)}, Right cut: ${formatAngle(90 - rightDeg)}`,
    });

    summaryMetrics.push(
      { label: 'Top Width', value: formatMeasurement(Math.max(0, topW), unit) },
      { label: 'Left Angled Edge', value: formatMeasurement(leftEdge, unit), hint: `Tilt ${formatAngle(90 - leftDeg)} from vertical` },
      { label: 'Right Angled Edge', value: formatMeasurement(rightEdge, unit), hint: `Tilt ${formatAngle(90 - rightDeg)} from vertical` },
      { label: 'Panel Area', value: `${area.toFixed(2)} ${unit === 'metric' ? 'mm²' : 'in²'}` }
    );
  } else if (params.shapeType === 'ring') {
    const outerD = Math.max(1, params.diameter);
    const outerR = outerD / 2;
    const rw = Math.min(Math.max(0.1, params.railWidth), outerR - 0.1);
    const innerR = outerR - rw;
    const innerD = innerR * 2;
    const segs = Math.max(4, Math.min(36, Math.round(params.segments)));
    const segMiter = 180 / segs;

    // Chord length of circumscribed polygon so ring fits cleanly inside segments
    const segOuterLen = 2 * outerR * Math.tan(Math.PI / segs);
    const segInnerLen = 2 * innerR * Math.sin(Math.PI / segs);
    const outerCirc = Math.PI * outerD;
    const innerCirc = Math.PI * innerD;

    cuts.push({
      id: 'ring-segments',
      label: 'Segmented Ring Stave',
      quantity: segs,
      length: segOuterLen,
      width: rw,
      thickness: t,
      miterAngle: segMiter,
      bevelAngle: 0,
      notes: `Cut ${segs} staves with ${formatAngle(segMiter)} miter on each end (inner chord ≈ ${formatMeasurement(segInnerLen, unit)})`,
    });

    summaryMetrics.push(
      { label: 'Outer / Inner Ø', value: `${formatMeasurement(outerD, unit)} / ${formatMeasurement(innerD, unit)}` },
      { label: 'Circumference (Outer)', value: formatMeasurement(outerCirc, unit), hint: `Inner: ${formatMeasurement(innerCirc, unit)}` },
      { label: 'Segment Miter Angle', value: formatAngle(segMiter) },
      { label: 'Stave Outer Chord', value: formatMeasurement(segOuterLen, unit) }
    );
  }

  let totalLinearLength = 0;
  let totalAreaSqUnits = 0;
  for (const cut of cuts) {
    totalLinearLength += (cut.length + kerf) * cut.quantity;
    totalAreaSqUnits += cut.length * cut.width * cut.quantity;
  }

  return {
    cuts,
    summaryMetrics,
    warnings,
    totalLinearLength,
    totalAreaSqUnits,
  };
}
