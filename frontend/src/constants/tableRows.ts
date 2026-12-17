export type RowDefId =
  | 'opportunity'
  | 'selected'
  | 'risk'
  | 'totalAhead'
  | 'af'
  | 'actualsPY2'
  | 'actualsPY1'
  | 'growthCur';

export type RowDefGroup = 'forecast' | 'actuals';

export interface RowDef {
  id: RowDefId;
  defaultLabel: string;
  group: RowDefGroup;
  editable: boolean;
  bold: boolean;
  format: 'signed' | 'number' | 'percent';
  forecastOnly?: boolean;
  indented?: boolean;
}

export const ROW_DEFS: readonly RowDef[] = [
  { id: 'opportunity', defaultLabel: 'Opportunity', group: 'forecast', editable: true, bold: false, format: 'signed', forecastOnly: true },
  { id: 'selected', defaultLabel: 'Selected forecast', group: 'forecast', editable: true, bold: false, format: 'number', forecastOnly: true },
  { id: 'risk', defaultLabel: 'Risk', group: 'forecast', editable: true, bold: false, format: 'signed', forecastOnly: true },
  { id: 'totalAhead', defaultLabel: 'Total header forecast', group: 'forecast', editable: false, bold: false, format: 'number', forecastOnly: true },
  { id: 'af', defaultLabel: 'Actuals + forecast', group: 'actuals', editable: false, bold: true, format: 'number' },
  { id: 'actualsPY2', defaultLabel: 'Actuals, 2 years prior', group: 'actuals', editable: false, bold: false, format: 'number', indented: true },
  { id: 'actualsPY1', defaultLabel: 'Actuals, prior year', group: 'actuals', editable: false, bold: false, format: 'number', indented: true },
  { id: 'growthCur', defaultLabel: 'A+F growth vs prior year', group: 'actuals', editable: false, bold: false, format: 'percent', indented: true },
];
