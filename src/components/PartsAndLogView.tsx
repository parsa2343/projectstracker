import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  BuildLogEntry,
  BuildLogType,
  PartCategory,
  PartItem,
  PartStatus,
  Project,
} from '../types/tracker';
import { exportPartsToCsv, downloadTextFile } from '../utils/storage';

interface PartsAndLogViewProps {
  project: Project;
  parts: PartItem[];
  logs: BuildLogEntry[];
  searchQuery: string;
  onAddPart: (part: Omit<PartItem, 'id' | 'updatedAt'>) => void;
  onUpdatePart: (part: PartItem) => void;
  onDeletePart: (id: string) => void;
  onAddLog: (entry: Omit<BuildLogEntry, 'id' | 'timestamp'>) => void;
  onDeleteLog: (id: string) => void;
}

const PART_CATEGORIES: PartCategory[] = [
  'Lumber & Sheet',
  'Hardware & Fasteners',
  'Electronics & Gear',
  'Finish & Consumables',
  'Custom Cut',
];

const PART_STATUSES: PartStatus[] = ['In Stock', 'Low', 'Order', 'Cut', 'Installed'];
const LOG_TYPES: BuildLogType[] = ['Progress', 'Mod', 'Measurement', 'Issue', 'Note'];

function statusClass(status: string): string {
  return `status-pill status-${status.toLowerCase().replace(/\s+/g, '-')}`;
}

export const PartsAndLogView: React.FC<PartsAndLogViewProps> = ({
  project,
  parts,
  logs,
  searchQuery,
  onAddPart,
  onUpdatePart,
  onDeletePart,
  onAddLog,
  onDeleteLog,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [logFilter, setLogFilter] = useState<string>('All');
  const [showPartModal, setShowPartModal] = useState(false);
  const [editingPart, setEditingPart] = useState<PartItem | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);

  // Part Form State
  const [partForm, setPartForm] = useState({
    name: '',
    skuOrSpec: '',
    category: 'Hardware & Fasteners' as PartCategory,
    dimensions: '',
    material: '',
    quantityNeeded: 1,
    quantityOnHand: 0,
    unit: 'pcs',
    unitCost: 0,
    version: project.version,
    modNotes: '',
    status: 'In Stock' as PartStatus,
  });

  // Log Form State
  const [logForm, setLogForm] = useState({
    entryType: 'Progress' as BuildLogType,
    version: project.version,
    title: '',
    details: '',
    tagsRaw: '',
  });

  const q = searchQuery.trim().toLowerCase();

  const filteredParts = useMemo(() => {
    return parts.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.skuOrSpec.toLowerCase().includes(q) ||
        p.material.toLowerCase().includes(q) ||
        p.dimensions.toLowerCase().includes(q) ||
        p.modNotes.toLowerCase().includes(q) ||
        p.version.toLowerCase().includes(q)
      );
    });
  }, [parts, statusFilter, q]);

  const filteredLogs = useMemo(() => {
    return logs
      .filter((l) => {
        if (logFilter !== 'All' && l.entryType !== logFilter) return false;
        if (!q) return true;
        return (
          l.title.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q) ||
          l.version.toLowerCase().includes(q) ||
          l.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [logs, logFilter, q]);

  const stats = useMemo(() => {
    const totalNeeded = parts.reduce((acc, p) => acc + p.quantityNeeded, 0);
    const readyCount = parts.filter(
      (p) => p.status === 'In Stock' || p.status === 'Cut' || p.status === 'Installed'
    ).length;
    const toOrder = parts.filter((p) => p.status === 'Order' || p.status === 'Low').length;
    const totalCost = parts.reduce((acc, p) => acc + p.quantityNeeded * p.unitCost, 0);
    return { totalNeeded, readyCount, toOrder, totalCost };
  }, [parts]);

  const openNewPartModal = () => {
    setEditingPart(null);
    setPartForm({
      name: '',
      skuOrSpec: '',
      category: 'Hardware & Fasteners',
      dimensions: '',
      material: '',
      quantityNeeded: 1,
      quantityOnHand: 1,
      unit: 'pcs',
      unitCost: 0,
      version: project.version,
      modNotes: '',
      status: 'In Stock',
    });
    setShowPartModal(true);
  };

  const openEditPartModal = (part: PartItem) => {
    setEditingPart(part);
    setPartForm({
      name: part.name,
      skuOrSpec: part.skuOrSpec,
      category: part.category,
      dimensions: part.dimensions,
      material: part.material,
      quantityNeeded: part.quantityNeeded,
      quantityOnHand: part.quantityOnHand,
      unit: part.unit,
      unitCost: part.unitCost,
      version: part.version,
      modNotes: part.modNotes,
      status: part.status,
    });
    setShowPartModal(true);
  };

  const handleSavePart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partForm.name.trim()) return;
    if (editingPart) {
      onUpdatePart({
        ...editingPart,
        ...partForm,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onAddPart({
        projectId: project.id,
        ...partForm,
      });
    }
    setShowPartModal(false);
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logForm.title.trim()) return;
    const tags = logForm.tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    onAddLog({
      projectId: project.id,
      version: logForm.version || project.version,
      entryType: logForm.entryType,
      title: logForm.title.trim(),
      details: logForm.details.trim(),
      tags,
    });
    setLogForm({
      entryType: 'Progress',
      version: project.version,
      title: '',
      details: '',
      tagsRaw: '',
    });
    setShowLogModal(false);
  };

  const handleStepQty = (part: PartItem, delta: number) => {
    const nextQty = Math.max(0, part.quantityOnHand + delta);
    let nextStatus = part.status;
    if (nextQty === 0 && part.status !== 'Order') nextStatus = 'Order';
    else if (nextQty < part.quantityNeeded && nextQty > 0 && part.status === 'In Stock')
      nextStatus = 'Low';
    else if (nextQty >= part.quantityNeeded && (part.status === 'Low' || part.status === 'Order'))
      nextStatus = 'In Stock';

    onUpdatePart({
      ...part,
      quantityOnHand: nextQty,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div>
      {/* Summary Strip */}
      <div className="summary-row">
        <div className="metric-box">
          <div className="metric-label">Line Items</div>
          <div className="metric-value">
            {parts.length} <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>({stats.totalNeeded} pcs)</span>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Ready / Cut / Installed</div>
          <div className="metric-value" style={{ color: 'var(--success)' }}>
            {stats.readyCount} / {parts.length}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Low or To Order</div>
          <div
            className="metric-value"
            style={{ color: stats.toOrder > 0 ? 'var(--warning)' : 'var(--ink)' }}
          >
            {stats.toOrder}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Est. BOM Cost</div>
          <div className="metric-value">${stats.totalCost.toFixed(2)}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Build Log Entries</div>
          <div className="metric-value">{logs.length}</div>
        </div>
      </div>

      <div className="tracker-grid">
        {/* Left: Parts & Inventory */}
        <section className="panel" aria-label="Parts and inventory">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="panel-title">Parts &amp; Inventory</h2>
              <select
                aria-label="Filter parts by status"
                className="select-control"
                style={{ padding: '4px 8px', fontSize: 12 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                {PART_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  downloadTextFile(
                    `${project.name.toLowerCase().replace(/\s+/g, '-')}-parts.csv`,
                    exportPartsToCsv(filteredParts, project.name),
                    'text/csv'
                  )
                }
              >
                <Download size={14} />
                CSV
              </button>
              <button
                type="button"
                id="add-part-btn"
                className="btn btn-primary btn-sm"
                onClick={openNewPartModal}
              >
                <Plus size={14} />
                Add Part
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Component / Spec</th>
                  <th>Dimensions</th>
                  <th>On Hand / Need</th>
                  <th>Ver</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredParts.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                      No parts match your current filter. Add a part or send a cut list from the Shape Builder.
                    </td>
                  </tr>
                ) : (
                  filteredParts.map((part) => (
                    <tr key={part.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{part.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {part.category}
                          {part.skuOrSpec ? ` · ${part.skuOrSpec}` : ''}
                        </div>
                        {part.modNotes && (
                          <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 2 }}>
                            Mod: {part.modNotes}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="mono" style={{ fontSize: 12 }}>
                          {part.dimensions || '—'}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{part.material}</div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div className="qty-stepper">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => handleStepQty(part, -1)}
                            >
                              -
                            </button>
                            <span>{part.quantityOnHand}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => handleStepQty(part, 1)}
                            >
                              +
                            </button>
                          </div>
                          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            / {part.quantityNeeded} {part.unit}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="tag-chip">{part.version}</span>
                      </td>
                      <td>
                        <select
                          aria-label={`Status for ${part.name}`}
                          className={statusClass(part.status)}
                          style={{ border: 'none', cursor: 'pointer' }}
                          value={part.status}
                          onChange={(e) =>
                            onUpdatePart({
                              ...part,
                              status: e.target.value as PartStatus,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                        >
                          {PART_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Edit part"
                            onClick={() => openEditPartModal(part)}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Delete part"
                            onClick={() => onDeletePart(part.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Build Log & Mods */}
        <section className="panel" aria-label="Build log and modifications">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="panel-title">
                <Wrench size={15} />
                Build Log &amp; Mods
              </h2>
              <select
                aria-label="Filter build log"
                className="select-control"
                style={{ padding: '4px 8px', fontSize: 12 }}
                value={logFilter}
                onChange={(e) => setLogFilter(e.target.value)}
              >
                <option value="All">All Entries</option>
                {LOG_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              id="add-log-btn"
              className="btn btn-primary btn-sm"
              onClick={() => setShowLogModal(true)}
            >
              <Plus size={14} />
              Log Entry
            </button>
          </div>
          <div className="panel-body">
            {filteredLogs.length === 0 ? (
              <p style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 20 }}>
                No build log entries yet. Record a mod, measurement, or progress note!
              </p>
            ) : (
              <div className="log-list">
                {filteredLogs.map((entry) => (
                  <article key={entry.id} className="log-card">
                    <div className="log-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={statusClass(entry.entryType)}>{entry.entryType}</span>
                        <span className="tag-chip">{entry.version}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {new Date(entry.timestamp).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="Delete entry"
                          onClick={() => onDeleteLog(entry.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="log-title">{entry.title}</div>
                    {entry.details && <div className="log-details">{entry.details}</div>}
                    {entry.measurementsSnapshot && entry.measurementsSnapshot.length > 0 && (
                      <div className="tag-row">
                        {entry.measurementsSnapshot.map((m, idx) => (
                          <span
                            key={idx}
                            className="tag-chip"
                            style={{ background: 'var(--blueprint-soft)', color: 'var(--blueprint)' }}
                          >
                            {m.label}: {m.value}
                          </span>
                        ))}
                      </div>
                    )}
                    {entry.tags.length > 0 && (
                      <div className="tag-row">
                        {entry.tags.map((tag) => (
                          <span key={tag} className="tag-chip">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Add/Edit Part Modal */}
      {showPartModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Part details">
          <form className="modal-card" onSubmit={handleSavePart}>
            <div className="modal-header">
              <h3 className="panel-title">{editingPart ? 'Edit Part' : 'Add Part to Inventory'}</h3>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowPartModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label htmlFor="part-name">Component / Part Name *</label>
                <input
                  id="part-name"
                  required
                  className="input-control"
                  value={partForm.name}
                  onChange={(e) => setPartForm({ ...partForm, name: e.target.value })}
                  placeholder="e.g. M5×12mm Socket Cap Screws"
                />
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="part-category">Category</label>
                  <select
                    id="part-category"
                    className="select-control"
                    value={partForm.category}
                    onChange={(e) =>
                      setPartForm({ ...partForm, category: e.target.value as PartCategory })
                    }
                  >
                    {PART_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="part-sku">SKU / Spec</label>
                  <input
                    id="part-sku"
                    className="input-control"
                    value={partForm.skuOrSpec}
                    onChange={(e) => setPartForm({ ...partForm, skuOrSpec: e.target.value })}
                    placeholder="e.g. McMaster #91292A115"
                  />
                </div>
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="part-dims">Dimensions</label>
                  <input
                    id="part-dims"
                    className="input-control mono"
                    value={partForm.dimensions}
                    onChange={(e) => setPartForm({ ...partForm, dimensions: e.target.value })}
                    placeholder='e.g. 24" × 12" × 3/4"'
                  />
                </div>
                <div className="field">
                  <label htmlFor="part-material">Material</label>
                  <input
                    id="part-material"
                    className="input-control"
                    value={partForm.material}
                    onChange={(e) => setPartForm({ ...partForm, material: e.target.value })}
                    placeholder="e.g. 304 Stainless"
                  />
                </div>
              </div>
              <div className="field-grid-3">
                <div className="field">
                  <label htmlFor="part-needed">Qty Needed</label>
                  <input
                    id="part-needed"
                    type="number"
                    min={0}
                    className="input-control mono"
                    value={partForm.quantityNeeded}
                    onChange={(e) =>
                      setPartForm({ ...partForm, quantityNeeded: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="part-onhand">Qty On Hand</label>
                  <input
                    id="part-onhand"
                    type="number"
                    min={0}
                    className="input-control mono"
                    value={partForm.quantityOnHand}
                    onChange={(e) =>
                      setPartForm({ ...partForm, quantityOnHand: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="part-cost">Unit Cost ($)</label>
                  <input
                    id="part-cost"
                    type="number"
                    step="0.01"
                    min={0}
                    className="input-control mono"
                    value={partForm.unitCost}
                    onChange={(e) =>
                      setPartForm({ ...partForm, unitCost: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="part-version">Version</label>
                  <input
                    id="part-version"
                    className="input-control mono"
                    value={partForm.version}
                    onChange={(e) => setPartForm({ ...partForm, version: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="part-status">Status</label>
                  <select
                    id="part-status"
                    className="select-control"
                    value={partForm.status}
                    onChange={(e) =>
                      setPartForm({ ...partForm, status: e.target.value as PartStatus })
                    }
                  >
                    {PART_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="part-mods">Mod / Build Notes</label>
                <textarea
                  id="part-mods"
                  rows={2}
                  className="textarea-control"
                  value={partForm.modNotes}
                  onChange={(e) => setPartForm({ ...partForm, modNotes: e.target.value })}
                  placeholder="Optional tolerances, mods, or supplier notes"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowPartModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <Check size={14} />
                {editingPart ? 'Save Changes' : 'Add Part'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Build Log Modal */}
      {showLogModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="New build log entry">
          <form className="modal-card" onSubmit={handleSaveLog}>
            <div className="modal-header">
              <h3 className="panel-title">New Build Log Entry</h3>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowLogModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="log-type">Entry Type</label>
                  <select
                    id="log-type"
                    className="select-control"
                    value={logForm.entryType}
                    onChange={(e) =>
                      setLogForm({ ...logForm, entryType: e.target.value as BuildLogType })
                    }
                  >
                    {LOG_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="log-version">Version</label>
                  <input
                    id="log-version"
                    className="input-control mono"
                    value={logForm.version}
                    onChange={(e) => setLogForm({ ...logForm, version: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="log-title">Title *</label>
                <input
                  id="log-title"
                  required
                  className="input-control"
                  value={logForm.title}
                  onChange={(e) => setLogForm({ ...logForm, title: e.target.value })}
                  placeholder="e.g. Adjusted miter angle to 45.2° for tight corner"
                />
              </div>
              <div className="field">
                <label htmlFor="log-details">Notes &amp; Observations</label>
                <textarea
                  id="log-details"
                  rows={3}
                  className="textarea-control"
                  value={logForm.details}
                  onChange={(e) => setLogForm({ ...logForm, details: e.target.value })}
                  placeholder="Document changes, fitment, glue-up notes, or next steps..."
                />
              </div>
              <div className="field">
                <label htmlFor="log-tags">Tags (comma-separated)</label>
                <input
                  id="log-tags"
                  className="input-control"
                  value={logForm.tagsRaw}
                  onChange={(e) => setLogForm({ ...logForm, tagsRaw: e.target.value })}
                  placeholder="e.g. joinery, miter, dry-fit"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowLogModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <Check size={14} />
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
