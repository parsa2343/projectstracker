import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Box,
  Circle,
  Download,
  Hexagon,
  Layers,
  PlusCircle,
  Triangle,
} from 'lucide-react';
import type {
  ComputedCutPiece,
  ConstructionMethod,
  ShapeBuilderParams,
  ShapeType,
  UnitSystem,
} from '../types/tracker';
import {
  computeShapeGeometry,
  CONSTRUCTION_METHOD_LABELS,
  formatAngle,
  formatMeasurement,
} from '../utils/geometry';
import { downloadTextFile } from '../utils/storage';
import { BlueprintPreview } from './BlueprintPreview';

interface ShapeBuilderProps {
  params: ShapeBuilderParams;
  unit: UnitSystem;
  onChange: (next: ShapeBuilderParams) => void;
  onSendToParts: (
    cuts: ComputedCutPiece[],
    assemblyName: string,
    materialName: string,
    summaryMetrics: Array<{ label: string; value: string }>,
    alsoLog: boolean
  ) => void;
}

const SHAPE_OPTIONS: Array<{ id: ShapeType; label: string; icon: React.ReactNode }> = [
  { id: 'box', label: 'Box / Cab', icon: <Box size={16} /> },
  { id: 'polygon-frame', label: 'Frame / Poly', icon: <Hexagon size={16} /> },
  { id: 'wedge', label: 'Ramp / Angle', icon: <Triangle size={16} /> },
  { id: 'trapezoid', label: 'Taper / Trap', icon: <Layers size={16} /> },
  { id: 'ring', label: 'Ring / Seg', icon: <Circle size={16} /> },
];

export const ShapeBuilder: React.FC<ShapeBuilderProps> = ({
  params,
  unit,
  onChange,
  onSendToParts,
}) => {
  const unitLabel = unit === 'metric' ? 'mm' : 'in';

  const result = useMemo(() => computeShapeGeometry(params, unit), [params, unit]);

  const updateField = <K extends keyof ShapeBuilderParams>(
    key: K,
    value: ShapeBuilderParams[K]
  ) => {
    onChange({ ...params, [key]: value });
  };

  const handleNumber = (key: keyof ShapeBuilderParams, raw: string, min = 0) => {
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      updateField(key, Math.max(min, parsed) as ShapeBuilderParams[typeof key]);
    }
  };

  const handleExportCutCsv = () => {
    const headers = ['Piece', 'Qty', 'Length', 'Width', 'Thickness', 'Miter', 'Bevel', 'Notes'];
    const rows = result.cuts.map((c) => [
      c.label,
      c.quantity,
      formatMeasurement(c.length, unit, true),
      formatMeasurement(c.width, unit, true),
      formatMeasurement(c.thickness, unit, true),
      formatAngle(c.miterAngle),
      formatAngle(c.bevelAngle),
      `"${c.notes.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadTextFile(`${params.assemblyName.toLowerCase().replace(/\s+/g, '-')}-cutlist.csv`, csv, 'text/csv');
  };

  return (
    <div className="builder-layout">
      {/* Left Controls Panel */}
      <section className="panel" aria-label="Shape and construction controls">
        <div className="panel-header">
          <h2 className="panel-title">Shape &amp; Construction</h2>
          <span className="meta-chip mono">{unit === 'metric' ? 'Metric (mm)' : 'Imperial (in)'}</span>
        </div>
        <div className="panel-body form-section">
          {/* Shape Selector */}
          <div className="field">
            <label>1. Shape Type</label>
            <div className="shape-picker">
              {SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  id={`shape-btn-${opt.id}`}
                  className={`shape-btn ${params.shapeType === opt.id ? 'active' : ''}`}
                  onClick={() => updateField('shapeType', opt.id)}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Assembly & Material */}
          <div className="field-grid-2">
            <div className="field">
              <label htmlFor="assembly-name">Assembly Name</label>
              <input
                id="assembly-name"
                className="input-control"
                value={params.assemblyName}
                onChange={(e) => updateField('assemblyName', e.target.value)}
                placeholder="e.g. Tool Cabinet"
              />
            </div>
            <div className="field">
              <label htmlFor="material-name">Material</label>
              <input
                id="material-name"
                className="input-control"
                value={params.materialName}
                onChange={(e) => updateField('materialName', e.target.value)}
                placeholder="e.g. 3/4 Birch Ply"
              />
            </div>
          </div>

          {/* Construction Method (for Box & Frame) */}
          {(params.shapeType === 'box' || params.shapeType === 'polygon-frame') && (
            <div className="field">
              <label htmlFor="construction-method">2. Construction / Joint Method</label>
              <select
                id="construction-method"
                className="select-control"
                value={params.constructionMethod}
                onChange={(e) =>
                  updateField('constructionMethod', e.target.value as ConstructionMethod)
                }
              >
                {Object.entries(CONSTRUCTION_METHOD_LABELS).map(([key, info]) => (
                  <option key={key} value={key}>
                    {info.label}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {CONSTRUCTION_METHOD_LABELS[params.constructionMethod].description}
              </span>
            </div>
          )}

          <div className="form-divider" />

          {/* Shape-specific dimensions */}
          {params.shapeType === 'box' && (
            <>
              <div className="field-grid-3">
                <div className="field">
                  <label htmlFor="box-width">
                    Width
                    <span className="field-hint">{formatMeasurement(params.width, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="box-width"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.width}
                      onChange={(e) => handleNumber('width', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="box-height">
                    Height
                    <span className="field-hint">{formatMeasurement(params.height, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="box-height"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.height}
                      onChange={(e) => handleNumber('height', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="box-depth">
                    Depth
                    <span className="field-hint">{formatMeasurement(params.depth, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="box-depth"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.depth}
                      onChange={(e) => handleNumber('depth', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
              </div>

              <div className="field-grid-3">
                <div className="field">
                  <label htmlFor="shelves-count">Shelves</label>
                  <input
                    id="shelves-count"
                    type="number"
                    min={0}
                    max={10}
                    className="input-control mono"
                    value={params.shelves}
                    onChange={(e) => handleNumber('shelves', e.target.value, 0)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="dividers-count">Dividers</label>
                  <input
                    id="dividers-count"
                    type="number"
                    min={0}
                    max={10}
                    className="input-control mono"
                    value={params.dividers}
                    onChange={(e) => handleNumber('dividers', e.target.value, 0)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="include-back">Back Panel</label>
                  <select
                    id="include-back"
                    className="select-control"
                    value={params.includeBack ? 'yes' : 'no'}
                    onChange={(e) => updateField('includeBack', e.target.value === 'yes')}
                  >
                    <option value="yes">Include</option>
                    <option value="no">Open Back</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {params.shapeType === 'polygon-frame' && (
            <>
              <div className="field">
                <label htmlFor="poly-sides">
                  Sides (3–12)
                  <span className="field-hint">{params.sides} sides</span>
                </label>
                <div className="range-row">
                  <input
                    id="poly-sides"
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={params.sides}
                    onChange={(e) => handleNumber('sides', e.target.value, 3)}
                  />
                  <span className="mono" style={{ minWidth: 28, textAlign: 'right' }}>
                    {params.sides}
                  </span>
                </div>
              </div>

              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="frame-width">
                    {params.sides === 4 ? 'Width' : 'Outer Span'}
                    <span className="field-hint">{formatMeasurement(params.width, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="frame-width"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.width}
                      onChange={(e) => handleNumber('width', e.target.value, 1)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                {params.sides === 4 ? (
                  <div className="field">
                    <label htmlFor="frame-height">
                      Height
                      <span className="field-hint">{formatMeasurement(params.height, unit)}</span>
                    </label>
                    <div className="input-with-unit">
                      <input
                        id="frame-height"
                        type="number"
                        step="any"
                        className="input-control"
                        value={params.height}
                        onChange={(e) => handleNumber('height', e.target.value, 1)}
                      />
                      <span className="unit-suffix">{unitLabel}</span>
                    </div>
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="rail-width">
                      Rail Width
                      <span className="field-hint">{formatMeasurement(params.railWidth, unit)}</span>
                    </label>
                    <div className="input-with-unit">
                      <input
                        id="rail-width"
                        type="number"
                        step="any"
                        className="input-control"
                        value={params.railWidth}
                        onChange={(e) => handleNumber('railWidth', e.target.value, 0.25)}
                      />
                      <span className="unit-suffix">{unitLabel}</span>
                    </div>
                  </div>
                )}
              </div>

              {params.sides === 4 && (
                <div className="field-grid-2">
                  <div className="field">
                    <label htmlFor="rail-width-rect">
                      Rail Width
                      <span className="field-hint">{formatMeasurement(params.railWidth, unit)}</span>
                    </label>
                    <div className="input-with-unit">
                      <input
                        id="rail-width-rect"
                        type="number"
                        step="any"
                        className="input-control"
                        value={params.railWidth}
                        onChange={(e) => handleNumber('railWidth', e.target.value, 0.25)}
                      />
                      <span className="unit-suffix">{unitLabel}</span>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="size-ref">Dimension Mode</label>
                    <select
                      id="size-ref"
                      className="select-control"
                      value={params.sizeReference}
                      onChange={(e) =>
                        updateField('sizeReference', e.target.value as 'outer' | 'inner')
                      }
                    >
                      <option value="outer">Outer Frame Size</option>
                      <option value="inner">Inner Opening Size</option>
                    </select>
                  </div>
                </div>
              )}
            </>
          )}

          {params.shapeType === 'wedge' && (
            <>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="wedge-run">
                    Base Run
                    <span className="field-hint">{formatMeasurement(params.width, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="wedge-run"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.width}
                      onChange={(e) => handleNumber('width', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="wedge-depth">
                    Width / Depth
                    <span className="field-hint">{formatMeasurement(params.depth, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="wedge-depth"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.depth}
                      onChange={(e) => handleNumber('depth', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
              </div>
              <div className="field">
                <label htmlFor="wedge-angle">
                  Slope Angle
                  <span className="field-hint">{formatAngle(params.angleDeg)}</span>
                </label>
                <div className="range-row">
                  <input
                    id="wedge-angle"
                    type="range"
                    min={2}
                    max={80}
                    step={0.5}
                    value={params.angleDeg}
                    onChange={(e) => handleNumber('angleDeg', e.target.value, 1)}
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={85}
                    className="input-control mono"
                    style={{ width: 68 }}
                    value={params.angleDeg}
                    onChange={(e) => handleNumber('angleDeg', e.target.value, 1)}
                  />
                </div>
              </div>
            </>
          )}

          {params.shapeType === 'trapezoid' && (
            <>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="trap-bottom">
                    Bottom Width
                    <span className="field-hint">{formatMeasurement(params.width, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="trap-bottom"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.width}
                      onChange={(e) => handleNumber('width', e.target.value, 1)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="trap-height">
                    Height
                    <span className="field-hint">{formatMeasurement(params.height, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="trap-height"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.height}
                      onChange={(e) => handleNumber('height', e.target.value, 0.5)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="trap-left-angle">
                    Left Base Angle
                    <span className="field-hint">{formatAngle(params.leftAngleDeg)}</span>
                  </label>
                  <input
                    id="trap-left-angle"
                    type="number"
                    min={15}
                    max={90}
                    step={1}
                    className="input-control mono"
                    value={params.leftAngleDeg}
                    onChange={(e) => handleNumber('leftAngleDeg', e.target.value, 15)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="trap-right-angle">
                    Right Base Angle
                    <span className="field-hint">{formatAngle(params.rightAngleDeg)}</span>
                  </label>
                  <input
                    id="trap-right-angle"
                    type="number"
                    min={15}
                    max={90}
                    step={1}
                    className="input-control mono"
                    value={params.rightAngleDeg}
                    onChange={(e) => handleNumber('rightAngleDeg', e.target.value, 15)}
                  />
                </div>
              </div>
            </>
          )}

          {params.shapeType === 'ring' && (
            <>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="ring-diameter">
                    Outer Diameter
                    <span className="field-hint">{formatMeasurement(params.diameter, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="ring-diameter"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.diameter}
                      onChange={(e) => handleNumber('diameter', e.target.value, 1)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="ring-rail">
                    Rim / Wall Width
                    <span className="field-hint">{formatMeasurement(params.railWidth, unit)}</span>
                  </label>
                  <div className="input-with-unit">
                    <input
                      id="ring-rail"
                      type="number"
                      step="any"
                      className="input-control"
                      value={params.railWidth}
                      onChange={(e) => handleNumber('railWidth', e.target.value, 0.25)}
                    />
                    <span className="unit-suffix">{unitLabel}</span>
                  </div>
                </div>
              </div>
              <div className="field">
                <label htmlFor="ring-segments">
                  Segmented Staves (4–36)
                  <span className="field-hint">{params.segments} pcs</span>
                </label>
                <div className="range-row">
                  <input
                    id="ring-segments"
                    type="range"
                    min={4}
                    max={36}
                    step={1}
                    value={params.segments}
                    onChange={(e) => handleNumber('segments', e.target.value, 4)}
                  />
                  <span className="mono" style={{ minWidth: 28, textAlign: 'right' }}>
                    {params.segments}
                  </span>
                </div>
              </div>
            </>
          )}

          <div className="form-divider" />

          {/* Stock & Tolerance Specs */}
          <div className="field-grid-3">
            <div className="field">
              <label htmlFor="mat-thickness">
                Thickness
                <span className="field-hint">{formatMeasurement(params.materialThickness, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="mat-thickness"
                  type="number"
                  step="any"
                  className="input-control"
                  value={params.materialThickness}
                  onChange={(e) => handleNumber('materialThickness', e.target.value, 0.01)}
                />
                <span className="unit-suffix">{unitLabel}</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="saw-kerf">
                Saw Kerf
                <span className="field-hint">{formatMeasurement(params.kerf, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="saw-kerf"
                  type="number"
                  step="any"
                  className="input-control"
                  value={params.kerf}
                  onChange={(e) => handleNumber('kerf', e.target.value, 0)}
                />
                <span className="unit-suffix">{unitLabel}</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="fit-clearance">
                Clearance
                <span className="field-hint">{formatMeasurement(params.clearance, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="fit-clearance"
                  type="number"
                  step="any"
                  className="input-control"
                  value={params.clearance}
                  onChange={(e) => handleNumber('clearance', e.target.value, 0)}
                />
                <span className="unit-suffix">{unitLabel}</span>
              </div>
            </div>
          </div>

          {params.shapeType === 'box' && params.constructionMethod === 'rabbet-dado' && (
            <div className="field">
              <label htmlFor="dado-depth">
                Dado / Rabbet Depth
                <span className="field-hint">{formatMeasurement(params.dadoDepth, unit)}</span>
              </label>
              <div className="input-with-unit">
                <input
                  id="dado-depth"
                  type="number"
                  step="any"
                  className="input-control"
                  value={params.dadoDepth}
                  onChange={(e) => handleNumber('dadoDepth', e.target.value, 0)}
                />
                <span className="unit-suffix">{unitLabel}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right Blueprint & Cut List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <BlueprintPreview params={params} unit={unit} result={result} />

        {result.warnings.map((w, idx) => (
          <div key={idx} className="warning-banner">
            <AlertTriangle size={16} />
            <span>{w}</span>
          </div>
        ))}

        <section className="panel" aria-label="Generated cut list">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Computed Cut List &amp; Angles</h2>
              <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                Total linear stock (incl. kerf):{' '}
                <strong className="mono">{formatMeasurement(result.totalLinearLength, unit)}</strong>
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={handleExportCutCsv}>
                <Download size={14} />
                Cut List CSV
              </button>
              <button
                type="button"
                id="send-cuts-to-parts"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  onSendToParts(
                    result.cuts,
                    params.assemblyName || 'Custom Assembly',
                    params.materialName || 'Stock',
                    result.summaryMetrics.map((m) => ({ label: m.label, value: m.value })),
                    true
                  )
                }
              >
                <PlusCircle size={14} />
                Add Cuts to Parts &amp; Log
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Part / Piece</th>
                  <th>Qty</th>
                  <th>Length</th>
                  <th>Width</th>
                  <th>Thickness</th>
                  <th>Angles (Miter / Bevel)</th>
                  <th>Shop Notes</th>
                </tr>
              </thead>
              <tbody>
                {result.cuts.map((cut) => (
                  <tr key={cut.id}>
                    <td style={{ fontWeight: 600 }}>{cut.label}</td>
                    <td className="mono">{cut.quantity}</td>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--blueprint)' }}>
                      {formatMeasurement(cut.length, unit)}
                    </td>
                    <td className="mono">{formatMeasurement(cut.width, unit)}</td>
                    <td className="mono">{formatMeasurement(cut.thickness, unit)}</td>
                    <td className="mono">
                      {cut.miterAngle === 0 && cut.bevelAngle === 0
                        ? '90° Square'
                        : `${formatAngle(cut.miterAngle)} M / ${formatAngle(cut.bevelAngle)} B`}
                    </td>
                    <td style={{ color: 'var(--ink-secondary)', fontSize: 12 }}>{cut.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
