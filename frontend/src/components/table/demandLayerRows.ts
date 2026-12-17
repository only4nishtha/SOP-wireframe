import { DEMAND_LAYER_TREE, DemandLayerId, DemandLayerNode } from '@shared/demandLayers';
import { labels } from '../../constants/labels';
import { PlanningTableRow } from '../../types';

export interface ExpandedDemandLayerItem {
  kind: 'layer';
  node: DemandLayerNode;
  key: string;
  label: string;
  hasChildren: boolean;
  isExpanded: boolean;
  indentLevel: 1 | 2 | 3;
  isSigned: boolean;
}

const NODE_BY_ID = new Map<DemandLayerId, DemandLayerNode>(
  DEMAND_LAYER_TREE.map((n) => [n.id, n])
);

export function totalAheadExpandKey(rowId: string): string {
  return `${rowId}::totalAhead`;
}

export function layerExpandKey(rowId: string, layerId: DemandLayerId): string {
  return `${rowId}::${layerId}`;
}

export function isSignedDemandLayer(node: DemandLayerNode): boolean {
  return (
    node.id === 'post_processing' ||
    node.id === 'planner_overrides' ||
    node.id === 'sop_adjustment' ||
    node.parentId === 'sop_adjustment'
  );
}

/**
 * Build visible L1 > L2 > L3 demand layer rows for a given PlanningTableRow
 * when its "Total header forecast" row is expanded.
 */
export function getVisibleDemandLayerRows(
  rowId: string,
  expandedKeys: Set<string>
): ExpandedDemandLayerItem[] {
  if (!expandedKeys.has(totalAheadExpandKey(rowId))) return [];

  const result: ExpandedDemandLayerItem[] = [];
  for (const node of DEMAND_LAYER_TREE) {
    let visible = false;
    if (node.level === 1) {
      visible = true;
    } else if (node.level === 2 && node.parentId) {
      visible = expandedKeys.has(layerExpandKey(rowId, node.parentId));
    } else if (node.level === 3 && node.parentId) {
      const l2 = NODE_BY_ID.get(node.parentId);
      visible = Boolean(
        l2?.parentId &&
          expandedKeys.has(layerExpandKey(rowId, l2.parentId)) &&
          expandedKeys.has(layerExpandKey(rowId, l2.id))
      );
    }
    if (!visible) continue;

    const key = layerExpandKey(rowId, node.id);
    result.push({
      kind: 'layer',
      node,
      key,
      label: labels.demandLayers.layers[node.id],
      hasChildren: Boolean(node.children && node.children.length > 0),
      isExpanded: expandedKeys.has(key),
      indentLevel: node.level,
      isSigned: isSignedDemandLayer(node),
    });
  }
  return result;
}

/**
 * Read a demand layer value for a row & period, applying any unsaved forecast delta
 * to ml_baseline so L1 rows continue to sum to Total header forecast.
 */
export function getDemandLayerCellValue(
  layersMap: Record<string, Record<string, number>> | undefined,
  layerId: DemandLayerId,
  periodLabel: string,
  fcstDeltaMeasure = 0
): number | null {
  const val = layersMap?.[layerId]?.[periodLabel];
  if (val === undefined || val === null) return null;
  return layerId === 'ml_baseline' ? val + fcstDeltaMeasure : val;
}

export function getRowDemandLayerValue(
  row: PlanningTableRow,
  layerId: DemandLayerId,
  periodLabel: string,
  fcstDeltaMeasure = 0
): number | null {
  return getDemandLayerCellValue(row.demandLayers, layerId, periodLabel, fcstDeltaMeasure);
}
