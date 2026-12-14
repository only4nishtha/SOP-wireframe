import { activityService } from '../services/activityService';
import { scenarioService } from '../services/scenarioService';
import { activityRepository } from '../repositories/activityRepository';
import { scenarioRepository } from '../repositories/scenarioRepository';
import { User } from '../types';

const DEFAULT_PLANNER: User = {
  id: 'usr_dp_1',
  name: 'Nishtha Agarwal',
  role: 'demand_planner',
  roleTitle: 'Demand Planner',
};

let seeded = false;

export async function seedDefaultData(): Promise<void> {
  if (seeded) return;
  seeded = true;

  if (activityRepository.getAllSync().length > 0 || scenarioRepository.listAllSync().length > 0) {
    return;
  }

  const festive = await activityService.createActivity(DEFAULT_PLANNER, {
    kind: 'activity',
    name: 'Festive promo uplift',
    driverIds: ['promotion_discount'],
    notes: 'Diwali & year-end promotional uplift across Dove Modern Trade.',
    scope: {
      productLevel: 3,
      nodeIds: ['br_dove'],
      apgs: ['Modern Trade'],
      timeGrain: 'month',
      monthRange: { from: 'Nov 26', to: 'Dec 26' },
    },
    inputLevel: 3,
    uplift: {
      mode: 'abs',
      byPeriod: { 'Nov 26': 12000, 'Dec 26': 12000 },
      byRow: {
        'br_dove__Modern Trade': {
          nodeId: 'br_dove',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 12000,
          byPeriod: { 'Nov 26': 12000, 'Dec 26': 12000 },
        },
      },
    },
    overrides: [],
    measure: 'units',
    note: 'Initial festive promo plan',
  });

  const priceQ2 = await activityService.createActivity(DEFAULT_PLANNER, {
    kind: 'activity',
    name: 'Price increase Q1 27',
    driverIds: ['price_change'],
    notes: 'Q1 27 pack-price architecture revision on Sunsilk General Trade.',
    scope: {
      productLevel: 3,
      nodeIds: ['br_sunsilk'],
      apgs: ['General Trade'],
      timeGrain: 'month',
      monthRange: { from: 'Jan 27', to: 'Mar 27' },
    },
    inputLevel: 3,
    uplift: {
      mode: 'abs',
      byPeriod: { 'Jan 27': 6500, 'Feb 27': 6500, 'Mar 27': 6500 },
      byRow: {
        'br_sunsilk__General Trade': {
          nodeId: 'br_sunsilk',
          apg: 'General Trade',
          sameInAllPeriods: true,
          uniformValue: 6500,
          byPeriod: { 'Jan 27': 6500, 'Feb 27': 6500, 'Mar 27': 6500 },
        },
      },
    },
    overrides: [],
    measure: 'units',
    note: 'Q1 27 price elasticity assumption',
  });

  const rawMaterialRisk = await activityService.createActivity(DEFAULT_PLANNER, {
    kind: 'adjustment',
    name: 'Raw material delay risk',
    driverIds: ['other'],
    notes: 'Potential supplier lead-time slippage impacting Pond’s General Trade.',
    scope: {
      productLevel: 3,
      nodeIds: ['br_ponds'],
      apgs: ['General Trade'],
      timeGrain: 'month',
      monthRange: { from: 'Nov 26', to: 'Jan 27' },
    },
    inputLevel: 3,
    uplift: {
      mode: 'abs',
      byPeriod: { 'Nov 26': -8000, 'Dec 26': -8000, 'Jan 27': -8000 },
      byRow: {
        'br_ponds__General Trade': {
          nodeId: 'br_ponds',
          apg: 'General Trade',
          sameInAllPeriods: true,
          uniformValue: -8000,
          byPeriod: { 'Nov 26': -8000, 'Dec 26': -8000, 'Jan 27': -8000 },
        },
      },
    },
    overrides: [],
    measure: 'units',
    note: 'Supply risk buffer',
  });

  const modernTradeUpside = await activityService.createActivity(DEFAULT_PLANNER, {
    kind: 'adjustment',
    name: 'Modern trade upside',
    driverIds: ['launch_distribution'],
    notes: 'Expanded Vaseline Modern Trade shelf distribution.',
    scope: {
      productLevel: 3,
      nodeIds: ['br_vas'],
      apgs: ['Modern Trade'],
      timeGrain: 'month',
      monthRange: { from: 'Dec 26', to: 'Feb 27' },
    },
    inputLevel: 3,
    uplift: {
      mode: 'abs',
      byPeriod: { 'Dec 26': 9000, 'Jan 27': 9000, 'Feb 27': 9000 },
      byRow: {
        'br_vas__Modern Trade': {
          nodeId: 'br_vas',
          apg: 'Modern Trade',
          sameInAllPeriods: true,
          uniformValue: 9000,
          byPeriod: { 'Dec 26': 9000, 'Jan 27': 9000, 'Feb 27': 9000 },
        },
      },
    },
    overrides: [],
    measure: 'units',
    note: 'Distribution gain upside',
  });

  await scenarioService.createScenario(DEFAULT_PLANNER, {
    name: 'Upside case',
    items: [
      { activityId: festive.id, version: festive.version },
      { activityId: priceQ2.id, version: priceQ2.version },
      { activityId: rawMaterialRisk.id, version: rawMaterialRisk.version },
      { activityId: modernTradeUpside.id, version: modernTradeUpside.version },
    ],
    commit: false,
  });

  await scenarioService.createScenario(DEFAULT_PLANNER, {
    name: 'Q1 Committed Plan',
    items: [
      { activityId: festive.id, version: festive.version },
      { activityId: rawMaterialRisk.id, version: rawMaterialRisk.version },
    ],
    commit: true,
  });
}
