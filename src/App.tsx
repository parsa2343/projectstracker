import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Compass,
  Download,
  FolderPlus,
  MonitorDown,
  PenTool,
  Ruler,
  Search,
  X,
} from 'lucide-react';
import { PartsAndLogView } from './components/PartsAndLogView';
import { ShapeBuilder } from './components/ShapeBuilder';
import { Sketch3DStudio } from './components/Sketch3DStudio';
import type {
  BuildLogEntry,
  ComputedCutPiece,
  PartItem,
  Project,
  ProjectCategory,
  ProjectStatus,
  ShapeBuilderParams,
  UnitSystem,
} from './types/tracker';
import {
  convertUnit,
  formatAngle,
  formatMeasurement,
  getDefaultParams,
} from './utils/geometry';
import {
  downloadTextFile,
  loadTrackerState,
  saveTrackerState,
  type TrackerState,
} from './utils/storage';

type WorkspaceTab = 'builder' | 'sketch3d' | 'tracker';

export function App() {
  const [state, setState] = useState<TrackerState>(() => loadTrackerState());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('builder');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<
    (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null
  >(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      );
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      showToast('CraftBench installed as an app!');
    }
    setInstallPrompt(null);
  };

  const activeProject = useMemo(
    () => state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0],
    [state.projects, state.activeProjectId]
  );

  const [shapeParams, setShapeParams] = useState<ShapeBuilderParams>(() =>
    getDefaultParams(activeProject.unitSystem)
  );

  const [newProjectForm, setNewProjectForm] = useState({
    name: '',
    category: 'Woodworking' as ProjectCategory,
    status: 'Planning' as ProjectStatus,
    version: 'v1.0',
    unitSystem: 'imperial' as UnitSystem,
    overallDimensions: '',
    description: '',
  });

  useEffect(() => {
    saveTrackerState(state);
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const projectParts = useMemo(
    () => state.parts.filter((p) => p.projectId === activeProject.id),
    [state.parts, activeProject.id]
  );

  const projectLogs = useMemo(
    () => state.logs.filter((l) => l.projectId === activeProject.id),
    [state.logs, activeProject.id]
  );

  const handleSelectProject = (projectId: string) => {
    const target = state.projects.find((p) => p.id === projectId);
    if (!target) return;
    setState((prev) => ({ ...prev, activeProjectId: projectId }));
    if (target.unitSystem !== activeProject.unitSystem) {
      handleConvertBuilderUnit(activeProject.unitSystem, target.unitSystem);
    }
  };

  const handleConvertBuilderUnit = (from: UnitSystem, to: UnitSystem) => {
    if (from === to) return;
    setShapeParams((prev) => ({
      ...prev,
      width: convertUnit(prev.width, from, to),
      height: convertUnit(prev.height, from, to),
      depth: convertUnit(prev.depth, from, to),
      materialThickness: convertUnit(prev.materialThickness, from, to),
      backThickness: convertUnit(prev.backThickness, from, to),
      dadoDepth: convertUnit(prev.dadoDepth, from, to),
      kerf: convertUnit(prev.kerf, from, to),
      clearance: convertUnit(prev.clearance, from, to),
      railWidth: convertUnit(prev.railWidth, from, to),
      topWidth: convertUnit(prev.topWidth, from, to),
      diameter: convertUnit(prev.diameter, from, to),
    }));
  };

  const handleToggleUnit = (nextUnit: UnitSystem) => {
    if (nextUnit === activeProject.unitSystem) return;
    handleConvertBuilderUnit(activeProject.unitSystem, nextUnit);
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id ? { ...p, unitSystem: nextUnit, updatedAt: new Date().toISOString() } : p
      ),
    }));
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectForm.name.trim()) return;
    const now = new Date().toISOString();
    const created: Project = {
      id: `proj-${Date.now()}`,
      name: newProjectForm.name.trim(),
      category: newProjectForm.category,
      status: newProjectForm.status,
      version: newProjectForm.version || 'v1.0',
      unitSystem: newProjectForm.unitSystem,
      overallDimensions: newProjectForm.overallDimensions.trim() || 'Custom',
      description: newProjectForm.description.trim(),
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      projects: [created, ...prev.projects],
      activeProjectId: created.id,
    }));
    if (created.unitSystem !== activeProject.unitSystem) {
      handleConvertBuilderUnit(activeProject.unitSystem, created.unitSystem);
    }
    setNewProjectForm({
      name: '',
      category: 'Woodworking',
      status: 'Planning',
      version: 'v1.0',
      unitSystem: 'imperial',
      overallDimensions: '',
      description: '',
    });
    setShowNewProjectModal(false);
    showToast(`Created project "${created.name}"`);
  };

  const handleSendCutsToParts = (
    cuts: ComputedCutPiece[],
    assemblyName: string,
    materialName: string,
    summaryMetrics: Array<{ label: string; value: string }>,
    alsoLog: boolean
  ) => {
    const unit = activeProject.unitSystem;
    const now = new Date().toISOString();

    const newParts: PartItem[] = cuts.map((cut, idx) => {
      const partMaterial =
        cut.id === 'back-panel' && cut.thickness !== shapeParams.materialThickness
          ? `${formatMeasurement(cut.thickness, unit)} Back Panel Stock`
          : materialName;
      return {
        id: `part-${Date.now()}-${idx}`,
        projectId: activeProject.id,
        name: `${assemblyName}: ${cut.label}`,
        skuOrSpec:
          cut.miterAngle === 0 && cut.bevelAngle === 0
            ? '90° Square Cut'
            : `${formatAngle(cut.miterAngle)} Miter / ${formatAngle(cut.bevelAngle)} Bevel`,
        category: 'Custom Cut',
        dimensions: `${formatMeasurement(cut.length, unit)} × ${formatMeasurement(
          cut.width,
          unit
        )} × ${formatMeasurement(cut.thickness, unit)}`,
        material: partMaterial,
        quantityNeeded: cut.quantity,
        quantityOnHand: 0,
        unit: 'pcs',
        unitCost: 0,
        version: activeProject.version,
        modNotes: cut.notes,
        status: 'Order',
        sourceShapeName: assemblyName,
        updatedAt: now,
      };
    });

    const newLog: BuildLogEntry | null = alsoLog
      ? {
          id: `log-${Date.now()}`,
          projectId: activeProject.id,
          timestamp: now,
          version: activeProject.version,
          entryType: 'Measurement',
          title: `Generated cut list for ${assemblyName}`,
          details: `Added ${newParts.length} cut line items (${materialName}) from Shape & Measurement Builder.`,
          tags: ['cut-list', 'measurements', shapeParams.shapeType],
          measurementsSnapshot: summaryMetrics.slice(0, 3),
        }
      : null;

    setState((prev) => ({
      ...prev,
      parts: [...newParts, ...prev.parts],
      logs: newLog ? [newLog, ...prev.logs] : prev.logs,
    }));

    showToast(`Added ${newParts.length} cut pieces to "${activeProject.name}"`);
    setActiveTab('tracker');
  };

  const handleAddPart = (part: Omit<PartItem, 'id' | 'updatedAt'>) => {
    const created: PartItem = {
      ...part,
      id: `part-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, parts: [created, ...prev.parts] }));
    showToast(`Added "${created.name}"`);
  };

  const handleUpdatePart = (updated: PartItem) => {
    setState((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => (p.id === updated.id ? updated : p)),
    }));
  };

  const handleDeletePart = (id: string) => {
    setState((prev) => ({
      ...prev,
      parts: prev.parts.filter((p) => p.id !== id),
    }));
  };

  const handleAddLog = (entry: Omit<BuildLogEntry, 'id' | 'timestamp'>) => {
    const created: BuildLogEntry = {
      ...entry,
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, logs: [created, ...prev.logs] }));
    showToast('Build log entry saved');
  };

  const handleDeleteLog = (id: string) => {
    setState((prev) => ({
      ...prev,
      logs: prev.logs.filter((l) => l.id !== id),
    }));
  };

  const handleExportJson = () => {
    downloadTextFile(
      `craftbench-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
    showToast('Exported full JSON backup');
  };

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Compass size={18} />
          </div>
          <div>
            <h1 className="brand-title">CraftBench</h1>
            <p className="brand-subtitle">Parts, Inventory, Build Log &amp; Measurement Studio</p>
          </div>
        </div>

        <div className="topbar-controls">
          <div className="project-selector-group">
            <select
              id="active-project-select"
              aria-label="Select active project"
              className="select-control"
              value={activeProject.id}
              onChange={(e) => handleSelectProject(e.target.value)}
            >
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.version})
                </option>
              ))}
            </select>
            <button
              type="button"
              id="new-project-btn"
              className="btn"
              onClick={() => setShowNewProjectModal(true)}
            >
              <FolderPlus size={15} />
              New Project
            </button>
          </div>

          <div className="search-box">
            <Search size={15} />
            <input
              id="global-search"
              type="text"
              className="input-control"
              placeholder="Search parts, specs, mods, tags..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && activeTab !== 'tracker') {
                  setActiveTab('tracker');
                }
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="segmented" role="group" aria-label="Measurement unit system">
            <button
              type="button"
              id="unit-imperial-btn"
              className={activeProject.unitSystem === 'imperial' ? 'active' : ''}
              onClick={() => handleToggleUnit('imperial')}
            >
              in (1/16&quot;)
            </button>
            <button
              type="button"
              id="unit-metric-btn"
              className={activeProject.unitSystem === 'metric' ? 'active' : ''}
              onClick={() => handleToggleUnit('metric')}
            >
              mm
            </button>
          </div>

          {installPrompt && (
            <button
              type="button"
              id="install-pwa-btn"
              className="btn btn-primary"
              onClick={handleInstallPwa}
              title="Install CraftBench as a standalone app"
            >
              <MonitorDown size={15} />
              Install App
            </button>
          )}

          <button type="button" className="btn" onClick={handleExportJson} title="Export JSON Backup">
            <Download size={15} />
            Backup
          </button>
        </div>
      </header>

      {/* Workspace Tabs & Active Project Meta */}
      <nav className="workspace-nav" aria-label="Workspace views">
        <div className="nav-tabs">
          <button
            type="button"
            id="tab-builder"
            className={`nav-tab ${activeTab === 'builder' ? 'active' : ''}`}
            onClick={() => setActiveTab('builder')}
          >
            <Ruler size={15} />
            Shape Builder
          </button>
          <button
            type="button"
            id="tab-sketch3d"
            className={`nav-tab ${activeTab === 'sketch3d' ? 'active' : ''}`}
            onClick={() => setActiveTab('sketch3d')}
          >
            <PenTool size={15} />
            Draw &amp; 3D Model
          </button>
          <button
            type="button"
            id="tab-tracker"
            className={`nav-tab ${activeTab === 'tracker' ? 'active' : ''}`}
            onClick={() => setActiveTab('tracker')}
          >
            <ClipboardList size={15} />
            Parts &amp; Build Log
            <span className="nav-tab-badge">
              {projectParts.length} · {projectLogs.length}
            </span>
          </button>
        </div>

        <div className="project-meta-strip">
          <span className="meta-chip">{activeProject.category}</span>
          <span className="meta-chip mono">{activeProject.version}</span>
          <span className="meta-chip">{activeProject.status}</span>
          {activeProject.overallDimensions && (
            <span className="meta-chip mono">{activeProject.overallDimensions}</span>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="main-content">
        {activeTab === 'builder' ? (
          <ShapeBuilder
            params={shapeParams}
            unit={activeProject.unitSystem}
            onChange={setShapeParams}
            onSendToParts={handleSendCutsToParts}
          />
        ) : activeTab === 'sketch3d' ? (
          <Sketch3DStudio
            unit={activeProject.unitSystem}
            onSendToParts={handleSendCutsToParts}
          />
        ) : (
          <PartsAndLogView
            project={activeProject}
            parts={projectParts}
            logs={projectLogs}
            searchQuery={searchQuery}
            onAddPart={handleAddPart}
            onUpdatePart={handleUpdatePart}
            onDeletePart={handleDeletePart}
            onAddLog={handleAddLog}
            onDeleteLog={handleDeleteLog}
          />
        )}
      </main>

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Create new project">
          <form className="modal-card" onSubmit={handleCreateProject}>
            <div className="modal-header">
              <h2 className="panel-title">Create New Project</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowNewProjectModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label htmlFor="new-proj-name">Project Name *</label>
                <input
                  id="new-proj-name"
                  required
                  className="input-control"
                  value={newProjectForm.name}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, name: e.target.value })}
                  placeholder="e.g. Router Table Fence v1"
                />
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="new-proj-cat">Category</label>
                  <select
                    id="new-proj-cat"
                    className="select-control"
                    value={newProjectForm.category}
                    onChange={(e) =>
                      setNewProjectForm({
                        ...newProjectForm,
                        category: e.target.value as ProjectCategory,
                      })
                    }
                  >
                    <option value="Woodworking">Woodworking</option>
                    <option value="General Craft">General Craft</option>
                    <option value="Gear & Hardware">Gear &amp; Hardware</option>
                    <option value="Workshop">Workshop</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="new-proj-unit">Default Units</label>
                  <select
                    id="new-proj-unit"
                    className="select-control"
                    value={newProjectForm.unitSystem}
                    onChange={(e) =>
                      setNewProjectForm({
                        ...newProjectForm,
                        unitSystem: e.target.value as UnitSystem,
                      })
                    }
                  >
                    <option value="imperial">Imperial (inches)</option>
                    <option value="metric">Metric (mm)</option>
                  </select>
                </div>
              </div>
              <div className="field-grid-2">
                <div className="field">
                  <label htmlFor="new-proj-ver">Version</label>
                  <input
                    id="new-proj-ver"
                    className="input-control mono"
                    value={newProjectForm.version}
                    onChange={(e) =>
                      setNewProjectForm({ ...newProjectForm, version: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-proj-dims">Target Overall Size</label>
                  <input
                    id="new-proj-dims"
                    className="input-control mono"
                    value={newProjectForm.overallDimensions}
                    onChange={(e) =>
                      setNewProjectForm({ ...newProjectForm, overallDimensions: e.target.value })
                    }
                    placeholder='e.g. 32" × 20" × 12"'
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="new-proj-desc">Description</label>
                <textarea
                  id="new-proj-desc"
                  rows={2}
                  className="textarea-control"
                  value={newProjectForm.description}
                  onChange={(e) =>
                    setNewProjectForm({ ...newProjectForm, description: e.target.value })
                  }
                  placeholder="Goals, materials, or key constraints..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setShowNewProjectModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Create Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={16} color="#58d6a3" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
