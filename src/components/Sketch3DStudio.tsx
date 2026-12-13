import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Eye,
  Grid,
  MousePointer2,
  PenTool,
  Plus,
  PlusCircle,
  RotateCcw,
  Spline,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ComputedCutPiece, UnitSystem } from '../types/tracker';
import { formatAngle, formatMeasurement } from '../utils/geometry';

export interface Point2D {
  x: number;
  y: number;
}

type SketchTool = 'move' | 'curve' | 'draw' | 'add-point' | 'delete-point';
type RenderMode3D = 'shaded' | 'wireframe';

interface Sketch3DStudioProps {
  unit: UnitSystem;
  onSendToParts: (
    cuts: ComputedCutPiece[],
    assemblyName: string,
    materialName: string,
    summaryMetrics: Array<{ label: string; value: string }>,
    alsoLog: boolean
  ) => void;
}

function getPresetPoints(preset: string, unit: UnitSystem): Point2D[] {
  const s = unit === 'metric' ? 25 : 1; // 1 unit = 1 inch or 25mm
  switch (preset) {
    case 'l-shape':
      return [
        { x: -8 * s, y: -6 * s },
        { x: 0, y: -6 * s },
        { x: 0, y: 0 },
        { x: 8 * s, y: 0 },
        { x: 8 * s, y: 6 * s },
        { x: -8 * s, y: 6 * s },
      ];
    case 'ramp':
      return [
        { x: -8 * s, y: 5 * s },
        { x: 8 * s, y: 5 * s },
        { x: 8 * s, y: -5 * s },
      ];
    case 'trapezoid':
      return [
        { x: -5 * s, y: -5 * s },
        { x: 5 * s, y: -5 * s },
        { x: 8 * s, y: 5 * s },
        { x: -8 * s, y: 5 * s },
      ];
    case 'hexagon': {
      const r = 7 * s;
      return Array.from({ length: 6 }).map((_, i) => {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        return { x: Number((r * Math.cos(a)).toFixed(2)), y: Number((r * Math.sin(a)).toFixed(2)) };
      });
    }
    case 'rect':
    default:
      return [
        { x: -8 * s, y: -5 * s },
        { x: 8 * s, y: -5 * s },
        { x: 8 * s, y: 5 * s },
        { x: -8 * s, y: 5 * s },
      ];
  }
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function interiorAngleDeg(prev: Point2D, curr: Point2D, next: Point2D): number {
  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag === 0) return 0;
  const clamped = Math.max(-1, Math.min(1, dot / mag));
  return (Math.acos(clamped) * 180) / Math.PI;
}

function getEdgeNormal(a: Point2D, b: Point2D): { nx: number; ny: number; len: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { nx: 0, ny: -1, len: 0 };
  return { nx: -dy / len, ny: dx / len, len };
}

function getEdgeControlPoint(a: Point2D, b: Point2D, bulge: number): Point2D {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const { nx, ny } = getEdgeNormal(a, b);
  return {
    x: mx + nx * 2 * bulge,
    y: my + ny * 2 * bulge,
  };
}

function getEdgeMidpointOnCurve(a: Point2D, b: Point2D, bulge: number): Point2D {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const { nx, ny } = getEdgeNormal(a, b);
  return {
    x: mx + nx * bulge,
    y: my + ny * bulge,
  };
}

function sampleEdgePoints(a: Point2D, b: Point2D, bulge: number, steps = 12): Point2D[] {
  if (Math.abs(bulge) < 0.01) return [a, b];
  const ctrl = getEdgeControlPoint(a, b, bulge);
  const pts: Point2D[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const u = 1 - t;
    pts.push({
      x: u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x,
      y: u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y,
    });
  }
  return pts;
}

function curvedEdgeLength(a: Point2D, b: Point2D, bulge: number): number {
  if (Math.abs(bulge) < 0.01) return dist(a, b);
  const pts = sampleEdgePoints(a, b, bulge, 16);
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += dist(pts[i], pts[i + 1]);
  }
  return total;
}

export const Sketch3DStudio: React.FC<Sketch3DStudioProps> = ({ unit, onSendToParts }) => {
  const [points, setPoints] = useState<Point2D[]>(() => getPresetPoints('l-shape', unit));
  const [edgeCurves, setEdgeCurves] = useState<Record<number, number>>({});
  const [history, setHistory] = useState<Array<{ pts: Point2D[]; curves: Record<number, number> }>>([]);
  const [isClosed, setIsClosed] = useState(true);
  const [tool, setTool] = useState<SketchTool>('move');
  const [snapToGrid, setSnapToGrid] = useState(true);

  const [extrudeDepth, setExtrudeDepth] = useState<number>(unit === 'metric' ? 150 : 6);
  const [wallThickness, setWallThickness] = useState<number>(unit === 'metric' ? 18 : 0.75);
  const [assemblyName, setAssemblyName] = useState('Custom 3D Sketch');
  const [materialName, setMaterialName] = useState(
    unit === 'metric' ? '18mm Plywood' : '3/4" Plywood'
  );

  // Selected edge for precision length edit
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(null);
  const [edgeLengthInput, setEdgeLengthInput] = useState<string>('');

  // 2D Drag state
  const svg2dRef = useRef<SVGSVGElement | null>(null);
  const [dragState, setDragState] = useState<
    | { type: 'vertex'; index: number }
    | { type: 'edge'; index: number; startMouse: Point2D; origA: Point2D; origB: Point2D }
    | { type: 'curve'; index: number }
    | null
  >(null);

  // 3D Camera state
  const [yaw, setYaw] = useState(-35);
  const [pitch, setPitch] = useState(26);
  const [zoom3d, setZoom3d] = useState(1);
  const [renderMode, setRenderMode] = useState<RenderMode3D>('shaded');
  const drag3dRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  // Viewport scale: pixels per real-world unit
  const pxPerUnit = unit === 'metric' ? 0.6 : 15; // 15px per inch, 0.6px per mm
  const gridStep = unit === 'metric' ? 25 : 1; // 1" or 25mm
  const snapStep = unit === 'metric' ? 5 : 0.25; // 1/4" or 5mm
  const vbW = 500;
  const vbH = 340;
  const cx2d = vbW / 2;
  const cy2d = vbH / 2;

  const toSvg = (p: Point2D): Point2D => ({
    x: cx2d + p.x * pxPerUnit,
    y: cy2d + p.y * pxPerUnit,
  });

  const toWorld = (clientX: number, clientY: number): Point2D => {
    const svg = svg2dRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * vbW;
    const sy = ((clientY - rect.top) / rect.height) * vbH;
    let wx = (sx - cx2d) / pxPerUnit;
    let wy = (sy - cy2d) / pxPerUnit;
    if (snapToGrid) {
      wx = Math.round(wx / snapStep) * snapStep;
      wy = Math.round(wy / snapStep) * snapStep;
    }
    return { x: Number(wx.toFixed(3)), y: Number(wy.toFixed(3)) };
  };

  const pushHistory = (nextPts: Point2D[], nextCurves: Record<number, number> = edgeCurves) => {
    setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
    setPoints(nextPts);
    setEdgeCurves(nextCurves);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setPoints(prev.pts);
    setEdgeCurves(prev.curves);
    if (prev.pts.length >= 3) setIsClosed(true);
  };

  const handlePreset = (preset: string) => {
    setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
    setPoints(getPresetPoints(preset, unit));
    setEdgeCurves({});
    setIsClosed(true);
    setTool('move');
    setSelectedEdgeIdx(null);
  };

  const handleClearDraw = () => {
    setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
    setPoints([]);
    setEdgeCurves({});
    setIsClosed(false);
    setTool('draw');
    setSelectedEdgeIdx(null);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'draw') {
      const pt = toWorld(e.clientX, e.clientY);
      if (points.length >= 3 && !isClosed && dist(pt, points[0]) < (unit === 'metric' ? 20 : 0.8)) {
        setIsClosed(true);
        setTool('move');
        return;
      }
      pushHistory([...points, pt]);
      return;
    }
  };

  const handlePointerMove2D = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const wpt = toWorld(e.clientX, e.clientY);
    if (dragState.type === 'vertex') {
      setPoints((prev) => prev.map((p, i) => (i === dragState.index ? wpt : p)));
    } else if (dragState.type === 'edge') {
      const dx = wpt.x - dragState.startMouse.x;
      const dy = wpt.y - dragState.startMouse.y;
      const nextIdx = (dragState.index + 1) % points.length;
      setPoints((prev) =>
        prev.map((p, i) => {
          if (i === dragState.index) return { x: dragState.origA.x + dx, y: dragState.origA.y + dy };
          if (i === nextIdx) return { x: dragState.origB.x + dx, y: dragState.origB.y + dy };
          return p;
        })
      );
    } else if (dragState.type === 'curve') {
      const idx = dragState.index;
      const a = points[idx];
      const b = points[(idx + 1) % points.length];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const { nx, ny } = getEdgeNormal(a, b);
      const bulge = Number(((wpt.x - mx) * nx + (wpt.y - my) * ny).toFixed(2));
      setEdgeCurves((prev) => ({
        ...prev,
        [idx]: Math.abs(bulge) < (unit === 'metric' ? 2 : 0.1) ? 0 : bulge,
      }));
    }
  };

  const handlePointerUp2D = () => {
    if (dragState) {
      setDragState(null);
    }
  };

  const handleVertexDown = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    if (tool === 'draw' && idx === 0 && points.length >= 3 && !isClosed) {
      setIsClosed(true);
      setTool('move');
      return;
    }
    if (tool === 'delete-point' && points.length > 3) {
      pushHistory(points.filter((_, i) => i !== idx), {});
      return;
    }
    if (tool === 'move') {
      setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
      (e.target as Element).setPointerCapture?.(e.pointerId);
      setDragState({ type: 'vertex', index: idx });
    }
  };

  const handleCurveHandleDown = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    setSelectedEdgeIdx(idx);
    setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDragState({ type: 'curve', index: idx });
  };

  const handleEdgeDown = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    const nextIdx = (idx + 1) % points.length;
    if (tool === 'add-point') {
      const a = points[idx];
      const b = points[nextIdx];
      const mid = getEdgeMidpointOnCurve(a, b, edgeCurves[idx] ?? 0);
      const next = [...points];
      next.splice(idx + 1, 0, { x: Number(mid.x.toFixed(2)), y: Number(mid.y.toFixed(2)) });
      pushHistory(next, {});
      setTool('move');
      return;
    }
    if (tool === 'curve') {
      setSelectedEdgeIdx(idx);
      const len = curvedEdgeLength(points[idx], points[nextIdx], edgeCurves[idx] ?? 0);
      setEdgeLengthInput(String(Number(len.toFixed(2))));
      setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
      (e.target as Element).setPointerCapture?.(e.pointerId);
      setDragState({ type: 'curve', index: idx });
      return;
    }
    if (tool === 'move') {
      const len = curvedEdgeLength(points[idx], points[nextIdx], edgeCurves[idx] ?? 0);
      setSelectedEdgeIdx(idx);
      setEdgeLengthInput(String(Number(len.toFixed(2))));
      setHistory((prev) => [...prev.slice(-15), { pts: points, curves: edgeCurves }]);
      const startMouse = toWorld(e.clientX, e.clientY);
      setDragState({
        type: 'edge',
        index: idx,
        startMouse,
        origA: points[idx],
        origB: points[nextIdx],
      });
    }
  };

  const applyExactEdgeLength = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEdgeIdx === null || points.length < 2) return;
    const targetLen = parseFloat(edgeLengthInput);
    if (Number.isNaN(targetLen) || targetLen <= 0) return;

    const idx = selectedEdgeIdx;
    const nextIdx = (idx + 1) % points.length;
    const a = points[idx];
    const b = points[nextIdx];
    const currLen = dist(a, b);
    if (currLen === 0) return;

    const ux = (b.x - a.x) / currLen;
    const uy = (b.y - a.y) / currLen;
    const newB = {
      x: Number((a.x + ux * targetLen).toFixed(3)),
      y: Number((a.y + uy * targetLen).toFixed(3)),
    };
    pushHistory(points.map((p, i) => (i === nextIdx ? newB : p)));
  };

  // Compute profile stats & cut list from drawn edges
  const profileStats = useMemo(() => {
    if (points.length < 2) {
      return {
        boundsW: 0,
        boundsH: 0,
        perimeter: 0,
        area: 0,
        cuts: [] as ComputedCutPiece[],
        sampledLoop: [] as Array<{ pt: Point2D; edgeIdx: number }>,
      };
    }

    const edgeCount = isClosed ? points.length : points.length - 1;
    let perimeter = 0;
    const cuts: ComputedCutPiece[] = [];
    const sampledLoop: Array<{ pt: Point2D; edgeIdx: number }> = [];

    for (let i = 0; i < edgeCount; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const bulge = edgeCurves[i] ?? 0;
      const len = curvedEdgeLength(a, b, bulge);
      perimeter += len;

      const segPts = sampleEdgePoints(a, b, bulge, 12);
      for (let s = 0; s < segPts.length - 1; s++) {
        sampledLoop.push({ pt: segPts[s], edgeIdx: i });
      }
      if (!isClosed && i === edgeCount - 1) {
        sampledLoop.push({ pt: b, edgeIdx: i });
      }

      const prev = points[(i - 1 + points.length) % points.length];
      const next = points[(i + 2) % points.length];
      const angA = isClosed ? interiorAngleDeg(prev, a, b) : 90;
      const angB = isClosed ? interiorAngleDeg(a, b, next) : 90;
      const miterA = Math.abs(90 - angA / 2);
      const miterB = Math.abs(90 - angB / 2);

      const isCurved = Math.abs(bulge) >= 0.01;
      cuts.push({
        id: `sketch-edge-${i}`,
        label: isCurved ? `Curved Wall #${i + 1}` : `Wall / Edge #${i + 1}`,
        quantity: 1,
        length: len,
        width: extrudeDepth,
        thickness: wallThickness,
        miterAngle: Number(miterA.toFixed(1)),
        bevelAngle: Number(miterB.toFixed(1)),
        notes: isCurved
          ? `Curved arc (bulge ${formatMeasurement(Math.abs(bulge), unit)}); kerf-bend or flexible stock`
          : `Corner angles: ${formatAngle(angA)} → ${formatAngle(angB)} (saw miters ${formatAngle(miterA)} / ${formatAngle(miterB)})`,
      });
    }

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const item of sampledLoop) {
      if (item.pt.x < minX) minX = item.pt.x;
      if (item.pt.x > maxX) maxX = item.pt.x;
      if (item.pt.y < minY) minY = item.pt.y;
      if (item.pt.y > maxY) maxY = item.pt.y;
    }

    // Shoelace area on sampled loop
    let area = 0;
    if (isClosed && sampledLoop.length >= 3) {
      for (let i = 0; i < sampledLoop.length; i++) {
        const j = (i + 1) % sampledLoop.length;
        area += sampledLoop[i].pt.x * sampledLoop[j].pt.y - sampledLoop[j].pt.x * sampledLoop[i].pt.y;
      }
      area = Math.abs(area) / 2;
    }

    return {
      boundsW: Number.isFinite(minX) ? maxX - minX : 0,
      boundsH: Number.isFinite(minY) ? maxY - minY : 0,
      perimeter,
      area,
      cuts,
      sampledLoop,
    };
  }, [points, edgeCurves, isClosed, extrudeDepth, wallThickness, unit]);

  // 3D Projection & Painter's Algorithm Face Sorting
  const projected3D = useMemo(() => {
    const loop = profileStats.sampledLoop;
    if (points.length < 3 || loop.length < 3) return null;
    const yawRad = (yaw * Math.PI) / 180;
    const pitchRad = (pitch * Math.PI) / 180;

    // Center the 2D shape at (0,0)
    let cx = 0,
      cy = 0;
    for (const item of loop) {
      cx += item.pt.x;
      cy += item.pt.y;
    }
    cx /= loop.length;
    cy /= loop.length;

    const halfD = extrudeDepth / 2;
    const scale3d = pxPerUnit * 0.85 * zoom3d;
    const viewCx = 210;
    const viewCy = 165;

    const project = (x: number, y: number, z: number) => {
      // Rotate around Y (yaw), then X (pitch)
      const x1 = x * Math.cos(yawRad) - z * Math.sin(yawRad);
      const z1 = x * Math.sin(yawRad) + z * Math.cos(yawRad);
      const y2 = y * Math.cos(pitchRad) - z1 * Math.sin(pitchRad);
      const z2 = y * Math.sin(pitchRad) + z1 * Math.cos(pitchRad);
      return {
        sx: viewCx + x1 * scale3d,
        sy: viewCy + y2 * scale3d,
        depth: z2,
      };
    };

    const frontVerts = loop.map((item) => project(item.pt.x - cx, item.pt.y - cy, -halfD));
    const backVerts = loop.map((item) => project(item.pt.x - cx, item.pt.y - cy, halfD));

    interface Face3D {
      pts: string;
      depth: number;
      fill: string;
      stroke: string;
      isCurveSub?: boolean;
    }

    const faces: Face3D[] = [];

    // Side extruded walls (including tessellated curved segments)
    const count = isClosed ? loop.length : loop.length - 1;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % loop.length;
      const edgeIdx = loop[i].edgeIdx;
      const fA = frontVerts[i];
      const fB = frontVerts[j];
      const bB = backVerts[j];
      const bA = backVerts[i];
      const avgDepth = (fA.depth + fB.depth + bB.depth + bA.depth) / 4;

      const shade = Math.max(205, Math.min(242, Math.round(228 - (edgeIdx % 3) * 10)));
      const fill = `rgb(${shade}, ${shade - 8}, ${shade - 20})`;
      const isCurvedSeg = Math.abs(edgeCurves[edgeIdx] ?? 0) >= 0.01;

      faces.push({
        pts: `${fA.sx.toFixed(1)},${fA.sy.toFixed(1)} ${fB.sx.toFixed(1)},${fB.sy.toFixed(1)} ${bB.sx.toFixed(1)},${bB.sy.toFixed(1)} ${bA.sx.toFixed(1)},${bA.sy.toFixed(1)}`,
        depth: avgDepth,
        fill,
        stroke: selectedEdgeIdx === edgeIdx ? '#c85a32' : isCurvedSeg ? 'rgba(26,25,22,0.22)' : '#1a1916',
        isCurveSub: isCurvedSeg,
      });
    }

    if (isClosed) {
      const frontDepth = frontVerts.reduce((s, v) => s + v.depth, 0) / frontVerts.length;
      const backDepth = backVerts.reduce((s, v) => s + v.depth, 0) / backVerts.length;

      faces.push({
        pts: frontVerts.map((v) => `${v.sx.toFixed(1)},${v.sy.toFixed(1)}`).join(' '),
        depth: frontDepth,
        fill: '#f5efe3',
        stroke: '#1a1916',
      });
      faces.push({
        pts: backVerts.map((v) => `${v.sx.toFixed(1)},${v.sy.toFixed(1)}`).join(' '),
        depth: backDepth,
        fill: '#e3dac8',
        stroke: '#1a1916',
      });
    }

    faces.sort((a, b) => a.depth - b.depth);
    return { faces, frontVerts, backVerts };
  }, [points.length, profileStats.sampledLoop, edgeCurves, isClosed, extrudeDepth, yaw, pitch, zoom3d, pxPerUnit, selectedEdgeIdx]);

  const handle3dPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    drag3dRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handle3dPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag3dRef.current) return;
    const dx = e.clientX - drag3dRef.current.x;
    const dy = e.clientY - drag3dRef.current.y;
    setYaw(drag3dRef.current.yaw + dx * 0.65);
    setPitch(Math.max(-85, Math.min(85, drag3dRef.current.pitch + dy * 0.65)));
  };

  const handle3dPointerUp = () => {
    drag3dRef.current = null;
  };

  // Grid lines for 2D canvas
  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    const stepPx = gridStep * pxPerUnit;
    for (let x = cx2d % stepPx; x <= vbW; x += stepPx) {
      const major = Math.abs(Math.round((x - cx2d) / stepPx)) % 4 === 0;
      lines.push({ x1: x, y1: 0, x2: x, y2: vbH, major });
    }
    for (let y = cy2d % stepPx; y <= vbH; y += stepPx) {
      const major = Math.abs(Math.round((y - cy2d) / stepPx)) % 4 === 0;
      lines.push({ x1: 0, y1: y, x2: vbW, y2: y, major });
    }
    return lines;
  }, [gridStep, pxPerUnit, cx2d, cy2d]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Studio Controls */}
      <section className="panel" aria-label="2D Sketch and 3D Model controls">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <PenTool size={15} />
              Interactive 2D Sketch &amp; 3D Extrusion Studio
            </h2>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              Drag any corner or edge line to reshape, draw custom profiles, and orbit your extruded 3D model.
            </p>
          </div>
          <div className="tool-group">
            <button type="button" className="btn btn-sm" onClick={() => handlePreset('rect')}>
              Rect
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handlePreset('l-shape')}>
              L-Shape
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handlePreset('ramp')}>
              Ramp
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handlePreset('trapezoid')}>
              Taper
            </button>
            <button type="button" className="btn btn-sm" onClick={() => handlePreset('hexagon')}>
              Hex
            </button>
          </div>
        </div>

        <div className="panel-body">
          <div className="field-grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className="field">
              <label htmlFor="sketch-name">Model / Assembly Name</label>
              <input
                id="sketch-name"
                className="input-control"
                value={assemblyName}
                onChange={(e) => setAssemblyName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sketch-material">Material</label>
              <input
                id="sketch-material"
                className="input-control"
                value={materialName}
                onChange={(e) => setMaterialName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sketch-depth">
                3D Extrude Depth
                <span className="field-hint">{formatMeasurement(extrudeDepth, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="sketch-depth"
                  type="number"
                  step="any"
                  min={0.25}
                  className="input-control"
                  value={extrudeDepth}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setExtrudeDepth(Math.max(0.25, v));
                  }}
                />
                <span className="unit-suffix">{unit === 'metric' ? 'mm' : 'in'}</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="sketch-thickness">
                Wall Thickness
                <span className="field-hint">{formatMeasurement(wallThickness, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="sketch-thickness"
                  type="number"
                  step="any"
                  min={0.05}
                  className="input-control"
                  value={wallThickness}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setWallThickness(Math.max(0.05, v));
                  }}
                />
                <span className="unit-suffix">{unit === 'metric' ? 'mm' : 'in'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Split 2D Drawing Canvas & 3D Orbit Viewport */}
      <div className="studio-split">
        {/* Left: 2D Sketch & Line Mover */}
        <section className="panel" aria-label="2D interactive line drawing canvas">
          <div className="sketch-toolbar">
            <div className="tool-group">
              <button
                type="button"
                id="tool-move"
                className={`tool-btn ${tool === 'move' ? 'active' : ''}`}
                onClick={() => setTool('move')}
              >
                <MousePointer2 size={13} />
                Move
              </button>
              <button
                type="button"
                id="tool-curve"
                className={`tool-btn ${tool === 'curve' ? 'active' : ''}`}
                onClick={() => setTool('curve')}
                title="Drag any edge to bend it into a curve"
              >
                <Spline size={13} />
                Curve
              </button>
              <button
                type="button"
                className={`tool-btn ${tool === 'draw' ? 'active' : ''}`}
                onClick={() => setTool('draw')}
              >
                <PenTool size={13} />
                Draw
              </button>
              <button
                type="button"
                className={`tool-btn ${tool === 'add-point' ? 'active' : ''}`}
                onClick={() => setTool('add-point')}
                title="Click any edge to split and add a corner"
              >
                <Plus size={13} />
                Split
              </button>
              <button
                type="button"
                className={`tool-btn ${tool === 'delete-point' ? 'active' : ''}`}
                onClick={() => setTool('delete-point')}
              >
                <Trash2 size={13} />
                Del Pt
              </button>
            </div>
            <div className="tool-group">
              <button
                type="button"
                className={`tool-btn ${snapToGrid ? 'active' : ''}`}
                onClick={() => setSnapToGrid((s) => !s)}
                title="Snap to grid"
              >
                <Grid size={13} />
                Snap
              </button>
              <button type="button" className="tool-btn" onClick={handleUndo} disabled={history.length === 0}>
                <Undo2 size={13} />
              </button>
              <button type="button" className="tool-btn" onClick={handleClearDraw}>
                Clear
              </button>
            </div>
          </div>

          <div className="sketch-canvas-wrap">
            <svg
              ref={svg2dRef}
              viewBox={`0 0 ${vbW} ${vbH}`}
              width="100%"
              height="340"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handlePointerMove2D}
              onPointerUp={handlePointerUp2D}
              onPointerLeave={handlePointerUp2D}
              style={{ display: 'block', cursor: tool === 'draw' ? 'crosshair' : 'default' }}
            >
              {/* Grid */}
              {gridLines.map((l, idx) => (
                <line
                  key={idx}
                  x1={l.x1}
                  y1={l.y1}
                  x2={l.x2}
                  y2={l.y2}
                  stroke={l.major ? '#e2dcd0' : '#efeae0'}
                  strokeWidth={1}
                />
              ))}

              {/* Origin Crosshair */}
              <line x1={cx2d - 8} y1={cy2d} x2={cx2d + 8} y2={cy2d} stroke="#c5bdb0" strokeWidth={1} />
              <line x1={cx2d} y1={cy2d - 8} x2={cx2d} y2={cy2d + 8} stroke="#c5bdb0" strokeWidth={1} />

              {/* Filled Shape (supports curved edges) */}
              {isClosed && points.length >= 3 && (
                <path
                  d={
                    points
                      .map((p, i) => {
                        const s = toSvg(p);
                        const next = points[(i + 1) % points.length];
                        const bulge = edgeCurves[i] ?? 0;
                        const prefix = i === 0 ? `M ${s.x} ${s.y} ` : '';
                        const sn = toSvg(next);
                        if (Math.abs(bulge) >= 0.01) {
                          const sc = toSvg(getEdgeControlPoint(p, next, bulge));
                          return `${prefix}Q ${sc.x} ${sc.y} ${sn.x} ${sn.y}`;
                        }
                        return `${prefix}L ${sn.x} ${sn.y}`;
                      })
                      .join(' ') + ' Z'
                  }
                  fill="rgba(200, 90, 50, 0.09)"
                  stroke="none"
                />
              )}

              {/* Edges with live lengths (straight or quadratic Bezier curve) */}
              {points.length >= 2 &&
                Array.from({ length: isClosed ? points.length : points.length - 1 }).map((_, i) => {
                  const a = points[i];
                  const b = points[(i + 1) % points.length];
                  const bulge = edgeCurves[i] ?? 0;
                  const isCurved = Math.abs(bulge) >= 0.01;
                  const sa = toSvg(a);
                  const sb = toSvg(b);
                  const sc = toSvg(getEdgeControlPoint(a, b, bulge));
                  const midOnCurve = toSvg(getEdgeMidpointOnCurve(a, b, bulge));
                  const pathD = isCurved
                    ? `M ${sa.x} ${sa.y} Q ${sc.x} ${sc.y} ${sb.x} ${sb.y}`
                    : `M ${sa.x} ${sa.y} L ${sb.x} ${sb.y}`;
                  const len = curvedEdgeLength(a, b, bulge);
                  const isSel = selectedEdgeIdx === i;

                  return (
                    <g key={`edge-${i}`}>
                      {/* Invisible wider hit target for easy touch dragging */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={18}
                        style={{ cursor: tool === 'move' || tool === 'curve' ? 'grab' : 'pointer' }}
                        onPointerDown={(e) => handleEdgeDown(e, i)}
                      />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isSel ? '#c85a32' : '#1a1916'}
                        strokeWidth={isSel ? 3 : 2.2}
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                      <rect
                        x={midOnCurve.x - 28}
                        y={midOnCurve.y - 10}
                        width={56}
                        height={17}
                        rx={3}
                        fill="rgba(255,255,255,0.92)"
                        stroke={isSel ? '#c85a32' : '#dcd6c8'}
                        strokeWidth={1}
                        pointerEvents="none"
                      />
                      <text
                        x={midOnCurve.x}
                        y={midOnCurve.y + 2}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="600"
                        fill={isSel ? '#c85a32' : '#255785'}
                        pointerEvents="none"
                      >
                        {isCurved ? `⌒${formatMeasurement(len, unit)}` : formatMeasurement(len, unit)}
                      </text>

                      {/* Draggable Curve Handle for selected edge or in Curve mode */}
                      {(isSel || tool === 'curve') && (
                        <g>
                          <circle
                            cx={midOnCurve.x}
                            cy={midOnCurve.y + 14}
                            r={12}
                            fill="transparent"
                            style={{ cursor: 'ns-resize' }}
                            onPointerDown={(e) => handleCurveHandleDown(e, i)}
                          />
                          <circle
                            cx={midOnCurve.x}
                            cy={midOnCurve.y + 14}
                            r={5}
                            fill="#255785"
                            stroke="#ffffff"
                            strokeWidth={1.8}
                            pointerEvents="none"
                          />
                        </g>
                      )}
                    </g>
                  );
                })}

              {/* Vertices */}
              {points.map((p, i) => {
                const s = toSvg(p);
                const isStart = i === 0 && !isClosed && points.length >= 3 && tool === 'draw';
                return (
                  <g key={`pt-${i}`}>
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={13}
                      fill="transparent"
                      style={{ cursor: tool === 'move' ? 'move' : 'pointer' }}
                      onPointerDown={(e) => handleVertexDown(e, i)}
                    />
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={isStart ? 7 : 5.5}
                      fill={isStart ? '#286e5a' : '#ffffff'}
                      stroke={isStart ? '#286e5a' : '#c85a32'}
                      strokeWidth={2.2}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
            </svg>

            <div className="canvas-hud">
              <span className="hud-pill">
                {tool === 'draw'
                  ? isClosed
                    ? 'Tap Clear to draw new shape'
                    : 'Tap points; tap green start dot to close'
                  : tool === 'curve'
                  ? 'Drag any edge or blue dot to curve it'
                  : tool === 'add-point'
                  ? 'Tap any edge to split it'
                  : 'Drag corners, edges, or blue curve dot'}
              </span>
              {!isClosed && points.length >= 3 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ pointerEvents: 'auto' }}
                  onClick={() => {
                    setIsClosed(true);
                    setTool('move');
                  }}
                >
                  <Check size={13} />
                  Close Loop
                </button>
              )}
            </div>
          </div>

          {/* Exact Edge Length & Curve Bulge Editor Bar */}
          {selectedEdgeIdx !== null && selectedEdgeIdx < points.length && (
            <form
              onSubmit={applyExactEdgeLength}
              style={{
                padding: '10px 14px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                background: 'var(--bg-surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  Edge #{selectedEdgeIdx + 1} ({unit === 'metric' ? 'mm' : 'in'}):
                </span>
                <input
                  type="number"
                  step="any"
                  min={0.1}
                  className="input-control mono"
                  style={{ width: 78, padding: '4px 8px' }}
                  value={edgeLengthInput}
                  onChange={(e) => setEdgeLengthInput(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Set
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 180 }}>
                <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                  Curve:
                </span>
                <input
                  id="edge-curve-slider"
                  type="range"
                  min={unit === 'metric' ? -200 : -8}
                  max={unit === 'metric' ? 200 : 8}
                  step={unit === 'metric' ? 5 : 0.25}
                  value={edgeCurves[selectedEdgeIdx] ?? 0}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setEdgeCurves((prev) => ({ ...prev, [selectedEdgeIdx]: val }));
                  }}
                  style={{ flex: 1, accentColor: 'var(--blueprint)' }}
                />
                <span className="mono" style={{ fontSize: 11, minWidth: 46 }}>
                  {formatMeasurement(edgeCurves[selectedEdgeIdx] ?? 0, unit)}
                </span>
                {Math.abs(edgeCurves[selectedEdgeIdx] ?? 0) >= 0.01 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setEdgeCurves((prev) => ({ ...prev, [selectedEdgeIdx]: 0 }))
                    }
                  >
                    Straighten
                  </button>
                )}
              </div>
            </form>
          )}
        </section>

        {/* Right: Live 3D Extrusion Viewport */}
        <section className="panel" aria-label="Interactive 3D extruded model preview">
          <div className="sketch-toolbar">
            <div className="tool-group">
              <span style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Box size={14} />
                3D Model
              </span>
              <button
                type="button"
                className={`tool-btn ${renderMode === 'shaded' ? 'active' : ''}`}
                onClick={() => setRenderMode('shaded')}
              >
                <Eye size={13} />
                Shaded
              </button>
              <button
                type="button"
                className={`tool-btn ${renderMode === 'wireframe' ? 'active' : ''}`}
                onClick={() => setRenderMode('wireframe')}
              >
                Wireframe
              </button>
            </div>
            <div className="tool-group">
              <button
                type="button"
                className="tool-btn"
                onClick={() => setZoom3d((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
              >
                -
              </button>
              <button
                type="button"
                className="tool-btn"
                onClick={() => setZoom3d((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              >
                +
              </button>
              <button
                type="button"
                className="tool-btn"
                onClick={() => {
                  setYaw(-35);
                  setPitch(26);
                  setZoom3d(1);
                }}
                title="Reset 3D camera"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div
            className="view-3d-wrap"
            onPointerDown={handle3dPointerDown}
            onPointerMove={handle3dPointerMove}
            onPointerUp={handle3dPointerUp}
            onPointerLeave={handle3dPointerUp}
          >
            <svg viewBox="0 0 420 330" width="100%" height="340" style={{ display: 'block' }}>
              {projected3D ? (
                projected3D.faces.map((f, idx) => (
                  <polygon
                    key={idx}
                    points={f.pts}
                    fill={renderMode === 'wireframe' ? 'rgba(255,255,255,0.08)' : f.fill}
                    stroke={f.stroke}
                    strokeWidth={renderMode === 'wireframe' ? 1.5 : 1.3}
                    strokeLinejoin="round"
                  />
                ))
              ) : (
                <text
                  x="210"
                  y="165"
                  textAnchor="middle"
                  fontSize="12"
                  fill="#706a5e"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Draw at least 3 points on the 2D canvas to generate 3D model
                </text>
              )}
            </svg>
            <div className="canvas-hud">
              <span className="hud-pill">Drag to orbit 3D</span>
              <span className="hud-pill">
                {formatMeasurement(profileStats.boundsW, unit)} ×{' '}
                {formatMeasurement(profileStats.boundsH, unit)} × {formatMeasurement(extrudeDepth, unit)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Computed Cut List from 3D Model */}
      {profileStats.cuts.length > 0 && (
        <section className="panel" aria-label="3D model cut list">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">3D Model Wall &amp; Panel Cut List</h3>
              <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                Perimeter: <strong className="mono">{formatMeasurement(profileStats.perimeter, unit)}</strong> ·
                Footprint Area:{' '}
                <strong className="mono">
                  {profileStats.area.toFixed(1)} {unit === 'metric' ? 'mm²' : 'in²'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              id="send-3d-cuts-btn"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onSendToParts(
                  profileStats.cuts,
                  assemblyName || 'Custom 3D Sketch',
                  materialName || 'Stock',
                  [
                    {
                      label: '3D Bounding Box',
                      value: `${formatMeasurement(profileStats.boundsW, unit)} × ${formatMeasurement(
                        profileStats.boundsH,
                        unit
                      )} × ${formatMeasurement(extrudeDepth, unit)}`,
                    },
                    { label: 'Perimeter', value: formatMeasurement(profileStats.perimeter, unit) },
                  ],
                  true
                )
              }
            >
              <PlusCircle size={14} />
              Add 3D Cuts to Parts &amp; Log
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Wall / Segment</th>
                  <th>Length</th>
                  <th>Extrude Depth</th>
                  <th>Thickness</th>
                  <th>Miter Ends</th>
                  <th>Corner Notes</th>
                </tr>
              </thead>
              <tbody>
                {profileStats.cuts.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.label}</td>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--blueprint)' }}>
                      {formatMeasurement(c.length, unit)}
                    </td>
                    <td className="mono">{formatMeasurement(c.width, unit)}</td>
                    <td className="mono">{formatMeasurement(c.thickness, unit)}</td>
                    <td className="mono">
                      {formatAngle(c.miterAngle)} / {formatAngle(c.bevelAngle)}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{c.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
