export type UnitSystem = 'imperial' | 'metric';

export type ProjectCategory =
  | 'Woodworking'
  | 'General Craft'
  | 'Gear & Hardware'
  | 'Workshop';

export type ProjectStatus = 'Planning' | 'In Progress' | 'Testing' | 'Completed';

export interface Project {
  id: string;
  name: string;
  category: ProjectCategory;
  status: ProjectStatus;
  version: string;
  unitSystem: UnitSystem;
  overallDimensions: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export type PartCategory =
  | 'Lumber & Sheet'
  | 'Hardware & Fasteners'
  | 'Electronics & Gear'
  | 'Finish & Consumables'
  | 'Custom Cut';

export type PartStatus = 'In Stock' | 'Low' | 'Order' | 'Cut' | 'Installed';

export interface PartItem {
  id: string;
  projectId: string;
  name: string;
  skuOrSpec: string;
  category: PartCategory;
  dimensions: string;
  material: string;
  quantityNeeded: number;
  quantityOnHand: number;
  unit: string;
  unitCost: number;
  version: string;
  modNotes: string;
  status: PartStatus;
  sourceShapeName?: string;
  updatedAt: string;
}

export type BuildLogType = 'Progress' | 'Mod' | 'Measurement' | 'Issue' | 'Note';

export interface BuildLogEntry {
  id: string;
  projectId: string;
  timestamp: string;
  version: string;
  entryType: BuildLogType;
  title: string;
  details: string;
  tags: string[];
  measurementsSnapshot?: Array<{ label: string; value: string }>;
}

export type ShapeType = 'box' | 'polygon-frame' | 'wedge' | 'trapezoid' | 'ring';

export type ConstructionMethod =
  | 'butt-sides-over'
  | 'butt-top-over'
  | 'miter-45'
  | 'rabbet-dado'
  | 'frame-inset'
  | 'shell-wrap';

export interface ShapeBuilderParams {
  shapeType: ShapeType;
  constructionMethod: ConstructionMethod;
  // Dimensions stored in current active unit (inches or mm)
  width: number;
  height: number;
  depth: number;
  materialThickness: number;
  backThickness: number;
  dadoDepth: number;
  kerf: number;
  clearance: number;
  // Box extras
  shelves: number;
  dividers: number;
  includeBack: boolean;
  // Polygon / Frame extras
  sides: number;
  railWidth: number;
  sizeReference: 'outer' | 'inner';
  // Wedge / Ramp / Angle extras
  angleDeg: number;
  // Trapezoid extras
  topWidth: number;
  leftAngleDeg: number;
  rightAngleDeg: number;
  // Ring / Cylinder extras
  diameter: number;
  segments: number;
  // Naming & material
  assemblyName: string;
  materialName: string;
}

export interface ComputedCutPiece {
  id: string;
  label: string;
  quantity: number;
  length: number;
  width: number;
  thickness: number;
  miterAngle: number;
  bevelAngle: number;
  notes: string;
}

export interface ShapeComputationResult {
  cuts: ComputedCutPiece[];
  summaryMetrics: Array<{ label: string; value: string; hint?: string }>;
  warnings: string[];
  totalLinearLength: number;
  totalAreaSqUnits: number;
}
