import { ACTUALS_CUTOFF, DATA_RANGE } from '../config';
import {
  Activity,
  ActivityFlag,
  ActivityFuLine,
  ActivityLeafSeed,
  ActivityLeafSeedItem,
  ActivityLeafWeekWeight,
  ActivityOverride,
  ActivityPreviewRequest,
  ActivityPreviewResponse,
  ActivityValidationIssue,
  ActivityVersionSnapshot,
  CreateActivityDto,
  ProductLevelNum,
  UpdateActivityDto,
  User,
} from '../types';
import {
  ActivityUpliftSummary,
  applyActivityVersion,
  createVersionedActivity,
  duplicateActivity as duplicateVersionedActivity,
  getActivityVersions,
} from '../utils/activityVersioning';
import {
  aggregate,
  descendantFuIds,
  getPeriodsForGrain,
  getWeekWeightsForGrain,
  masterData,
  normalizeGrain,
  normalizeMeasure,
  normalizePeriodLabel,
} from '../utils/aggregate';
import {
  autoBalanceOverrides,
  disaggregateAndReconcile,
  DisaggItemInput,
  SHARE_HISTORY_MONTHS,
} from '../shared/activityDisaggregation';
import {
  getSnapshotById,
  isMonthActualInSnapshot,
  isMonthInHorizon,
} from '../shared/snapshots';
import {
  convertFromBaseUnits,
  convertToBaseUnits,
  normalizeCurrency,
} from '../shared/measure';
import { ActivityFuDeltaEntry, activityRepository, StoredActivity } from '../repositories/activityRepository';
import { scenarioRepository } from '../repositories/scenarioRepository';

const MO_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function parsePeriodLabelForGrain(
  raw: string,
  grain: 'year' | 'half' | 'quarter' | 'month' | 'week',
  validLabels: Set<string>
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();

  // Handle legacy YYYY-MM for month grain
  if (grain === 'month') {
    const ymMatch = s.match(/^(\d{4})-(\d{2})$/);
    if (ymMatch) {
      const yr = parseInt(ymMatch[1], 10);
      const mo = parseInt(ymMatch[2], 10);
      if (mo >= 1 && mo <= 12) {
        const lbl = `${MO_NAMES[mo - 1]} ${String(yr).slice(-2)}`;
        return validLabels.has(lbl) ? lbl : null;
      }
      return null;
    }
  }

  const norm = normalizePeriodLabel(s);
  if (validLabels.has(norm)) return norm;

  // Case-insensitive match
  const lower = norm.toLowerCase();
  for (const v of validLabels) {
    if (v.toLowerCase() === lower) return v;
  }
  return null;
}

export class ActivityService {
  private computePreviewInternal(
    req: ActivityPreviewRequest,
    userId?: string,
    editingActivityId?: string
  ): {
    preview: ActivityPreviewResponse;
    fuDeltas: ActivityFuDeltaEntry[];
    summary: ActivityUpliftSummary;
    errors: ActivityValidationIssue[];
    warnings: ActivityValidationIssue[];
    hasMismatch: boolean;
  } {
    const errors: ActivityValidationIssue[] = [];
    const warnings: ActivityValidationIssue[] = [];
    const flags: ActivityFlag[] = [];

    const scope = req.scope;
    const grain = normalizeGrain(scope?.timeGrain || 'month');
    const measure = normalizeMeasure(req.measure as string);
    const currency = normalizeCurrency((req as any).currency as string);
    const planningCycle = req.planningCycle || 'Current cycle';
    const normCycle = planningCycle.toLowerCase().trim();
    const snapshot = getSnapshotById(
      req.planningCycle && getSnapshotById(req.planningCycle) ? req.planningCycle : undefined
    );

    if (!scope || !Array.isArray(scope.nodeIds) || scope.nodeIds.length === 0 || !scope.monthRange?.from || !scope.monthRange?.to) {
      errors.push({
        code: 'EMPTY_SCOPE',
        severity: 'error',
        message: 'Scope must include at least one nodeId and a period range (from, to).',
      });
    }

    const { allPeriods: allGrainPeriods } = getPeriodsForGrain(grain);
    const validLabels = new Set(allGrainPeriods.map((p) => p.label));
    const periodIndexByLabel = new Map(allGrainPeriods.map((p, idx) => [p.label, idx]));

    const fromLabel = scope?.monthRange?.from
      ? parsePeriodLabelForGrain(scope.monthRange.from, grain, validLabels)
      : null;
    const toLabel = scope?.monthRange?.to
      ? parsePeriodLabelForGrain(scope.monthRange.to, grain, validLabels)
      : null;

    if (scope?.monthRange?.from && scope?.monthRange?.to) {
      if (!fromLabel || !toLabel) {
        errors.push({
          code: 'OUTSIDE_DATA_RANGE',
          severity: 'error',
          message: `Period range (${scope.monthRange.from} to ${scope.monthRange.to}) is invalid or outside DATA_RANGE (${DATA_RANGE.start} to ${DATA_RANGE.end}) for ${grain} grain.`,
        });
      } else if ((periodIndexByLabel.get(fromLabel) ?? 0) > (periodIndexByLabel.get(toLabel) ?? -1)) {
        errors.push({
          code: 'OUTSIDE_DATA_RANGE',
          severity: 'error',
          message: `Start period "${fromLabel}" must not be after end period "${toLabel}".`,
        });
      }
    }

    // Normalize uplift.byPeriod and uplift.byRow
    const normalizedByPeriod: Record<string, number> = {};
    if (req.uplift?.byPeriod) {
      for (const [rawP, val] of Object.entries(req.uplift.byPeriod)) {
        const lbl = parsePeriodLabelForGrain(rawP, grain, validLabels);
        if (!lbl) {
          errors.push({
            code: 'OUTSIDE_DATA_RANGE',
            severity: 'error',
            period: rawP,
            message: `Uplift period "${rawP}" is outside DATA_RANGE (${DATA_RANGE.start} to ${DATA_RANGE.end}).`,
          });
        } else {
          normalizedByPeriod[lbl] = Number(val) || 0;
        }
      }
    }

    const normalizedByRow: NonNullable<ActivityPreviewRequest['uplift']['byRow']> = {};
    if (req.uplift?.byRow) {
      for (const [rKey, rowEntry] of Object.entries(req.uplift.byRow)) {
        const nextRowPeriods: Record<string, number> = {};
        for (const [rawP, val] of Object.entries(rowEntry.byPeriod || {})) {
          const lbl = parsePeriodLabelForGrain(rawP, grain, validLabels);
          if (!lbl) {
            errors.push({
              code: 'OUTSIDE_DATA_RANGE',
              severity: 'error',
              period: rawP,
              message: `Period "${rawP}" is outside DATA_RANGE.`,
            });
          } else {
            nextRowPeriods[lbl] = Number(val) || 0;
          }
        }
        normalizedByRow[rKey] = {
          ...rowEntry,
          byPeriod: nextRowPeriods,
        };
      }
    }

    const normalizedOverrides: ActivityOverride[] = [];
    for (const ov of req.overrides || []) {
      const lbl = parsePeriodLabelForGrain(ov.period, grain, validLabels);
      if (!lbl) {
        errors.push({
          code: 'OUTSIDE_DATA_RANGE',
          severity: 'error',
          period: ov.period,
          message: `Override period "${ov.period}" is outside DATA_RANGE (${DATA_RANGE.start} to ${DATA_RANGE.end}).`,
        });
      } else {
        normalizedOverrides.push({ ...ov, period: lbl });
      }
    }

    const scopeIds = new Set((scope?.nodeIds || []).map((s) => String(s).trim()).filter(Boolean));
    const fuIds = descendantFuIds(scopeIds);
    const apgFilter = scope?.apgs && scope.apgs.length > 0 ? new Set(scope.apgs.map((a) => a.trim())) : null;

    const matchingItems = (masterData.items as any[]).filter(
      (it) => fuIds.has(it.fuId) && (!apgFilter || apgFilter.has(it.apg))
    );

    if (errors.length === 0 && matchingItems.length === 0) {
      errors.push({
        code: 'EMPTY_SCOPE',
        severity: 'error',
        message: 'No forecast units match the specified scope and APGs.',
      });
    }

    if (errors.length > 0 || !fromLabel || !toLabel) {
      return {
        preview: {
          periods: [],
          fuLines: [],
          rollupsByLevel: {},
          rowsByLevel: {},
          reconciliation: { hasMismatch: false, mismatchCount: 0, mismatchedCells: [] },
          delta: { total: 0, byPeriod: {} },
          flags,
          errors,
          warnings,
        },
        fuDeltas: [],
        summary: { totalUpliftUnits: 0, totalUpliftPct: 0 },
        errors,
        warnings,
        hasMismatch: false,
      };
    }

    const { allPeriods: allMonthPeriods } = getPeriodsForGrain('month', 'Jan 25', 'Dec 27');
    const monthWeights = getWeekWeightsForGrain('month');
    const last6ActualMonths = allMonthPeriods.filter((p) => p.isActual).slice(-SHARE_HISTORY_MONTHS);

    const { activePeriods: rawActivePeriods } = getPeriodsForGrain(grain, fromLabel, toLabel, snapshot?.id);
    const isCoarseGrain = grain === 'quarter' || grain === 'half' || grain === 'year';
    const firstForecastMonthStart = `${ACTUALS_CUTOFF.slice(0, 7)}-01`;
    const activePeriods = rawActivePeriods.filter((p) => {
      if (snapshot) {
        const pStartYm = p.start.slice(0, 7);
        const pEndYm = p.end.slice(0, 7);
        if (!isMonthInHorizon(pStartYm, snapshot) && !isMonthInHorizon(pEndYm, snapshot)) return false;
        return !isMonthActualInSnapshot(pStartYm, snapshot);
      }
      return isCoarseGrain ? !p.isActual && p.start >= firstForecastMonthStart : !p.isActual;
    });
    if (activePeriods.length === 0) {
      errors.push({
        code: 'NO_FORECAST_PERIODS',
        severity: 'error',
        message: isCoarseGrain
          ? 'Contains actualized months – switch to Month or choose a later range.'
          : 'No forecast periods remain in the selected range.',
      });
      return {
        preview: {
          periods: [],
          fuLines: [],
          rollupsByLevel: {},
          rowsByLevel: {},
          reconciliation: { hasMismatch: false, mismatchCount: 0, mismatchedCells: [] },
          delta: { total: 0, byPeriod: {} },
          flags,
          errors,
          warnings,
        },
        fuDeltas: [],
        summary: { totalUpliftUnits: 0, totalUpliftPct: 0 },
        errors,
        warnings,
        hasMismatch: false,
      };
    }
    const periodLabels = activePeriods.map((p) => p.label);
    const grainWeights = getWeekWeightsForGrain(grain);

    const convert = (baseUnits: number, it: any): number =>
      convertFromBaseUnits(baseUnits, measure, {
        unitsPerCase: it.unitsPerCase,
        kgPerUnit: it.kgPerUnit,
        price: it.price,
        currency,
      });

    const toBaseUnits = (measVal: number, it: any): number =>
      convertToBaseUnits(measVal, measure, {
        unitsPerCase: it.unitsPerCase,
        kgPerUnit: it.kgPerUnit,
        price: it.price,
        currency,
      });

    const cycleKey = normCycle.includes('mrf')
      ? 'MRF'
      : normCycle.includes('prior')
        ? 'Prior cycle snapshot'
        : 'Current cycle';
    const isActualsCycle = normCycle.includes('actual');
    const activityFactor = 1.04; // default 'Demand driver' in aggregate()

    const itemByKey = new Map<string, any>();
    const disaggItems: DisaggItemInput[] = [];

    for (const it of matchingItems) {
      const hasCycleData = Boolean(it.weeklyForecastByCycle?.[cycleKey]);
      let cycleFactor = 1.0;
      if (!hasCycleData) {
        if (normCycle.includes('prior')) {
          const str = it.fuId || it.id || 'seed';
          let h = 0;
          for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
          const noise = (((Math.abs(h) % 1000) / 1000) - 0.5) * 0.04;
          cycleFactor = 0.97 + noise;
        } else if (normCycle.includes('mrf')) {
          cycleFactor = 0.88;
        }
      }
      const factor = (snapshot ? snapshot.driftFactor : cycleFactor) * activityFactor;

      let histUnits = 0;
      for (const hp of last6ActualMonths) {
        for (const { week: w, weight } of monthWeights[hp.label] || []) {
          histUnits += (it.weeklyActuals?.[w.wLabel] ?? 0) * weight;
        }
      }
      const hist6m = convert(histUnits, it);

      const baseByPeriod: Record<string, number> = {};
      for (const p of activePeriods) {
        const pStartYm = p.start.slice(0, 7);
        let pUnits = 0;
        for (const { week: w, weight } of grainWeights[p.label] || []) {
          if (snapshot) {
            const wYm = grain === 'month' ? pStartYm : (w.thu ? w.thu.slice(0, 7) : w.start.slice(0, 7));
            if (isMonthInHorizon(wYm, snapshot)) {
              pUnits += (it.weeklyForecast?.[w.wLabel] ?? 0) * weight;
            }
          } else if (w.isActual) {
            const u = isActualsCycle
              ? (it.weeklyActuals?.[w.wLabel] ?? 0)
              : (it.weeklyActuals?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0);
            pUnits += u * weight;
          } else {
            const u = it.weeklyForecastByCycle?.[cycleKey]?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0;
            pUnits += u * weight;
          }
        }
        pUnits *= factor;
        baseByPeriod[p.label] = convert(pUnits, it);
      }

      itemByKey.set(`${it.fuId}__${it.apg}`, it);
      disaggItems.push({
        fuId: it.fuId,
        forecastUnit: it.forecastUnit,
        fgId: it.fgId,
        forecastGroup: it.forecastGroup,
        brandId: it.brandId,
        brand: it.brand,
        sopId: it.sopId,
        sop: it.sop,
        categoryId: it.categoryId,
        category: it.category,
        apg: it.apg,
        hist6m,
        baseByPeriod,
      });
    }

    const effInputLevel: ProductLevelNum = req.inputLevel || scope.productLevel || 3;
    const normUplift = {
      mode: req.uplift?.mode || 'pct',
      sameInAllPeriods: req.uplift?.sameInAllPeriods,
      byPeriod: normalizedByPeriod,
      ...(Object.keys(normalizedByRow).length > 0 ? { byRow: normalizedByRow } : {}),
    };

    let effectiveOverrides = normalizedOverrides;
    let balancedOverrides: ActivityOverride[] | undefined;
    if (req.autoBalance) {
      const target = typeof req.autoBalance === 'object' ? req.autoBalance : undefined;
      effectiveOverrides = autoBalanceOverrides({
        items: disaggItems,
        entryLevel: effInputLevel,
        periods: periodLabels,
        uplift: normUplift,
        overrides: normalizedOverrides,
        target,
      });
      balancedOverrides = effectiveOverrides;
    }

    const disagg = disaggregateAndReconcile({
      items: disaggItems,
      entryLevel: effInputLevel,
      periods: periodLabels,
      uplift: normUplift,
      overrides: effectiveOverrides,
    });

    for (const f of disagg.flags) {
      flags.push(f);
    }

    const fuLines: ActivityFuLine[] = disagg.fuLines;
    const totalBase = fuLines.reduce((sum, l) => sum + l.base, 0);
    const totalDelta = disagg.delta.total;

    if (
      (totalBase > 0 && Math.abs(totalDelta) > totalBase) ||
      (normUplift.mode === 'pct' &&
        (Object.values(normalizedByPeriod).some((v) => Math.abs(v) > 100) ||
          Object.values(normalizedByRow).some(
            (r) =>
              Math.abs(r.uniformValue || 0) > 100 ||
              Object.values(r.byPeriod || {}).some((v) => Math.abs(v) > 100)
          )))
    ) {
      warnings.push({
        code: 'UPLIFT_OVER_100_PCT',
        severity: 'warning',
        message: 'Change exceeds +/-100% of base forecast.',
      });
    }

    // Build leafSeed (lowest-level FU × APG × canonical month in base units) for the single-source-of-truth entry store
    const coveredMonths = allMonthPeriods.filter((mp) =>
      rawActivePeriods.some((ap) => mp.end >= ap.start && mp.start <= ap.end)
    );
    const isActualByMonth: Record<string, boolean> = {};
    for (const mp of coveredMonths) {
      isActualByMonth[mp.label] = snapshot
        ? isMonthActualInSnapshot(mp.start.slice(0, 7), snapshot)
        : Boolean(mp.isActual);
    }

    // Compute normalized month -> week shares so frontend can aggregate month deltas to week grain accurately
    const monthTotalWeekWeight: Record<string, number> = {};
    const weekToMonthWeight = new Map<string, { wLabel: string; isActual: boolean; weights: Map<string, number> }>();
    for (const mp of coveredMonths) {
      const mWeights = monthWeights[mp.label] || [];
      let totalW = 0;
      for (const { week: w, weight } of mWeights) {
        totalW += weight;
        let entry = weekToMonthWeight.get(w.wLabel);
        if (!entry) {
          entry = { wLabel: w.wLabel, isActual: Boolean(w.isActual), weights: new Map() };
          weekToMonthWeight.set(w.wLabel, entry);
        }
        entry.weights.set(mp.label, (entry.weights.get(mp.label) || 0) + weight);
      }
      monthTotalWeekWeight[mp.label] = totalW > 0 ? totalW : 1;
    }
    const seedWeeks: ActivityLeafWeekWeight[] = Array.from(weekToMonthWeight.values()).map((entry) => ({
      wLabel: entry.wLabel,
      isActual: entry.isActual,
      monthShares: Array.from(entry.weights.entries()).map(([month, weight]) => ({
        month,
        share: weight / (monthTotalWeekWeight[month] || 1),
      })),
    }));

    const seedBaseByItemMonth = new Map<string, Record<string, number>>();
    for (const it of matchingItems) {
      const hasCycleData = Boolean(it.weeklyForecastByCycle?.[cycleKey]);
      let cycleFactor = 1.0;
      if (!hasCycleData) {
        if (normCycle.includes('prior')) {
          const str = it.fuId || it.id || 'seed';
          let h = 0;
          for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
          const noise = (((Math.abs(h) % 1000) / 1000) - 0.5) * 0.04;
          cycleFactor = 0.97 + noise;
        } else if (normCycle.includes('mrf')) {
          cycleFactor = 0.88;
        }
      }
      const factor = (snapshot ? snapshot.driftFactor : cycleFactor) * activityFactor;
      const baseByMonth: Record<string, number> = {};
      for (const mp of coveredMonths) {
        const pStartYm = mp.start.slice(0, 7);
        let mUnits = 0;
        for (const { week: w, weight } of monthWeights[mp.label] || []) {
          if (snapshot) {
            if (isMonthInHorizon(pStartYm, snapshot)) {
              mUnits += (it.weeklyForecast?.[w.wLabel] ?? 0) * weight;
            }
          } else if (w.isActual) {
            const u = isActualsCycle
              ? (it.weeklyActuals?.[w.wLabel] ?? 0)
              : (it.weeklyActuals?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0);
            mUnits += u * weight;
          } else {
            const u = it.weeklyForecastByCycle?.[cycleKey]?.[w.wLabel] ?? it.weeklyForecast?.[w.wLabel] ?? 0;
            mUnits += u * weight;
          }
        }
        baseByMonth[mp.label] = mUnits * factor;
      }
      seedBaseByItemMonth.set(`${it.fuId}__${it.apg}`, baseByMonth);
    }

    const seedDeltaByItemMonth = new Map<string, Record<string, number>>();
    const seedRoTypeByItemMonth = new Map<string, Record<string, 'opportunity' | 'risk'>>();
    const seedLikelihoodByItemMonth = new Map<string, Record<string, number>>();
    for (const it of matchingItems) {
      const zero: Record<string, number> = {};
      for (const mp of coveredMonths) zero[mp.label] = 0;
      seedDeltaByItemMonth.set(`${it.fuId}__${it.apg}`, zero);
    }

    const fuDeltas: ActivityFuDeltaEntry[] = [];
    if (req.leafDeltas && Array.isArray(req.leafDeltas)) {
      const monthLabelSet = new Set(allMonthPeriods.map((mp) => mp.label));
      const monthPeriodByLabel = new Map(allMonthPeriods.map((mp) => [mp.label, mp]));
      const periodCache = new Map<string, ReturnType<typeof getPeriodsForGrain>['allPeriods']>();
      const getCachedPeriods = (g: 'year' | 'half' | 'quarter' | 'month' | 'week') => {
        let list = periodCache.get(g);
        if (!list) {
          list = getPeriodsForGrain(g).allPeriods;
          periodCache.set(g, list);
        }
        return list;
      };
      const addMonthlyDelta = (fuId: string, apg: string, period: string, deltaUnits: number) => {
        if (isActualByMonth[period] || Math.abs(deltaUnits) <= 1e-12) return;
        const dMap = seedDeltaByItemMonth.get(`${fuId}__${apg}`);
        if (!dMap || !(period in dMap)) return;
        dMap[period] = (dMap[period] || 0) + deltaUnits;
      };
      const setMonthlyMeta = (
        fuId: string,
        apg: string,
        period: string,
        roType?: 'opportunity' | 'risk',
        likelihood?: number
      ) => {
        if (isActualByMonth[period]) return;
        const key = `${fuId}__${apg}`;
        const dMap = seedDeltaByItemMonth.get(key);
        if (!dMap || !(period in dMap)) return;
        if (roType === 'opportunity' || roType === 'risk') {
          let rMap = seedRoTypeByItemMonth.get(key);
          if (!rMap) {
            rMap = {};
            seedRoTypeByItemMonth.set(key, rMap);
          }
          rMap[period] = roType;
        }
        if (likelihood !== undefined && Number.isFinite(Number(likelihood))) {
          let lMap = seedLikelihoodByItemMonth.get(key);
          if (!lMap) {
            lMap = {};
            seedLikelihoodByItemMonth.set(key, lMap);
          }
          lMap[period] = Math.min(100, Math.max(0, Number(likelihood)));
        }
      };

      for (const ld of req.leafDeltas) {
        const deltaUnits = Number(ld.deltaUnits) || 0;
        const hasMeta =
          ld.roType === 'opportunity' ||
          ld.roType === 'risk' ||
          (ld.likelihood !== undefined && Number.isFinite(Number(ld.likelihood)));
        if (Math.abs(deltaUnits) <= 1e-12 && !hasMeta) continue;

        const normM = parsePeriodLabelForGrain(ld.period, 'month', monthLabelSet);
        if (normM) {
          const mp = monthPeriodByLabel.get(normM);
          if (mp && !isActualByMonth[normM]) {
            addMonthlyDelta(ld.fuId, ld.apg, normM, deltaUnits);
            if (hasMeta) setMonthlyMeta(ld.fuId, ld.apg, normM, ld.roType, ld.likelihood);
          }
          continue;
        }

        // Expand non-month leaf delta (e.g. quarter/half/year) across non-actualized months pro-rata to base
        const candidateGrains: Array<'year' | 'half' | 'quarter' | 'month' | 'week'> = [
          normalizeGrain(ld.grain || grain),
          'quarter',
          'half',
          'year',
        ];
        const seen = new Set<string>();
        let matchedPeriod: { start: string; end: string } | undefined;
        for (const cg of candidateGrains) {
          if (seen.has(cg) || cg === 'month') continue;
          seen.add(cg);
          const allP = getCachedPeriods(cg);
          const lbl = parsePeriodLabelForGrain(ld.period, cg, new Set(allP.map((x) => x.label)));
          if (lbl) {
            matchedPeriod = allP.find((x) => x.label === lbl);
            break;
          }
        }
        if (!matchedPeriod) continue;
        const targetMonths = coveredMonths.filter(
          (mp) => !isActualByMonth[mp.label] && mp.end >= matchedPeriod!.start && mp.start <= matchedPeriod!.end
        );
        if (targetMonths.length === 0) continue;
        const bMap = seedBaseByItemMonth.get(`${ld.fuId}__${ld.apg}`) || {};
        const baseSum = targetMonths.reduce((s, mp) => s + Math.max(0, bMap[mp.label] || 0), 0);
        let assigned = 0;
        targetMonths.forEach((mp, idx) => {
          const share = baseSum > 0 ? Math.max(0, bMap[mp.label] || 0) / baseSum : 1 / targetMonths.length;
          const part = idx === targetMonths.length - 1 ? deltaUnits - assigned : deltaUnits * share;
          assigned += part;
          addMonthlyDelta(ld.fuId, ld.apg, mp.label, part);
          if (hasMeta) setMonthlyMeta(ld.fuId, ld.apg, mp.label, ld.roType, ld.likelihood);
        });
      }

      for (const it of matchingItems) {
        const dMap = seedDeltaByItemMonth.get(`${it.fuId}__${it.apg}`);
        if (!dMap) continue;
        for (const mp of coveredMonths) {
          const val = dMap[mp.label] || 0;
          if (!isActualByMonth[mp.label] && Math.abs(val) > 1e-12) {
            fuDeltas.push({
              fuId: it.fuId,
              apg: it.apg,
              period: mp.label,
              grain: 'month',
              deltaUnits: val,
            });
          }
        }
      }
    } else {
      for (const line of fuLines) {
        const it = itemByKey.get(`${line.fuId}__${line.apg}`);
        fuDeltas.push({
          fuId: line.fuId,
          apg: line.apg,
          period: line.period,
          grain,
          deltaUnits: toBaseUnits(line.delta, it),
        });
      }
      if (grain === 'month') {
        for (const line of fuLines) {
          const it = itemByKey.get(`${line.fuId}__${line.apg}`);
          const map = seedDeltaByItemMonth.get(`${line.fuId}__${line.apg}`);
          if (it && map && line.period in map && !isActualByMonth[line.period]) {
            map[line.period] = (map[line.period] || 0) + toBaseUnits(line.delta, it);
          }
        }
      } else {
        // Split non-month grain initial deltas across their non-actualized months pro-rata to base
        const activeByLabel = new Map(activePeriods.map((ap) => [ap.label, ap]));
        for (const line of fuLines) {
          const ap = activeByLabel.get(line.period);
          const it = itemByKey.get(`${line.fuId}__${line.apg}`);
          const dMap = seedDeltaByItemMonth.get(`${line.fuId}__${line.apg}`);
          const bMap = seedBaseByItemMonth.get(`${line.fuId}__${line.apg}`);
          if (!ap || !it || !dMap || !bMap) continue;
          const deltaUnits = toBaseUnits(line.delta, it);
          if (Math.abs(deltaUnits) <= 1e-12) continue;
          const targetMonths = coveredMonths.filter(
            (mp) => !isActualByMonth[mp.label] && mp.end >= ap.start && mp.start <= ap.end
          );
          if (targetMonths.length === 0) continue;
          const baseSum = targetMonths.reduce((s, mp) => s + Math.max(0, bMap[mp.label] || 0), 0);
          let assigned = 0;
          targetMonths.forEach((mp, idx) => {
            const share = baseSum > 0 ? Math.max(0, bMap[mp.label] || 0) / baseSum : 1 / targetMonths.length;
            const part = idx === targetMonths.length - 1 ? deltaUnits - assigned : deltaUnits * share;
            assigned += part;
            dMap[mp.label] = (dMap[mp.label] || 0) + part;
          });
        }
      }
    }

    const leafSeedItems: ActivityLeafSeedItem[] = matchingItems.map((it) => {
      const k = `${it.fuId}__${it.apg}`;
      return {
        fuId: it.fuId,
        forecastUnit: it.forecastUnit,
        fgId: it.fgId,
        forecastGroup: it.forecastGroup,
        brandId: it.brandId,
        brand: it.brand,
        sopId: it.sopId,
        sop: it.sop,
        categoryId: it.categoryId,
        category: it.category,
        apg: it.apg,
        unitsPerCase: Number(it.unitsPerCase) || 12,
        kgPerUnit: Number(it.kgPerUnit) || 0.5,
        price: Number(it.price) || 100,
        baseByMonth: seedBaseByItemMonth.get(k) || {},
        deltaByMonth: seedDeltaByItemMonth.get(k) || {},
        ...(seedRoTypeByItemMonth.has(k) ? { roTypeByMonth: seedRoTypeByItemMonth.get(k) } : {}),
        ...(seedLikelihoodByItemMonth.has(k) ? { likelihoodByMonth: seedLikelihoodByItemMonth.get(k) } : {}),
      };
    });

    const leafSeed: ActivityLeafSeed = {
      months: coveredMonths.map((mp) => mp.label),
      isActualByMonth,
      weeks: seedWeeks,
      items: leafSeedItems,
    };

    // Check overlap with other enabled items (activities / adjustments)
    const overlapWarnings = this.detectOverlaps(
      fuDeltas,
      grain,
      userId,
      editingActivityId ?? req.editingActivityId
    );
    warnings.push(...overlapWarnings);

    const rollupsByLevel: Record<number, any[]> = {};
    const scopeStr = scope.nodeIds.join(',');
    const apgStr = scope.apgs && scope.apgs.length > 0 ? scope.apgs.join(',') : undefined;

    for (const lvl of [1, 2, 3, 4, 5] as ProductLevelNum[]) {
      rollupsByLevel[lvl] = aggregate({
        scope: scopeStr,
        apg: apgStr,
        level: lvl,
        timeGrain: grain,
        measure,
        currency,
        from: fromLabel,
        to: toLabel,
        planningCycle,
        includeActivities: false,
        activityOverlay: fuDeltas,
      });
    }

    const totalUpliftUnits = fuDeltas.reduce((sum, d) => sum + d.deltaUnits, 0);
    const totalBaseUnits = req.leafDeltas
      ? leafSeedItems.reduce(
          (sum, it) =>
            sum +
            leafSeed.months
              .filter((m) => !isActualByMonth[m])
              .reduce((ms, m) => ms + (it.baseByMonth[m] || 0), 0),
          0
        )
      : totalBase;
    const totalUpliftPct = req.leafDeltas
      ? totalBaseUnits > 0
        ? (totalUpliftUnits / totalBaseUnits) * 100
        : 0
      : totalBase > 0
        ? (totalDelta / totalBase) * 100
        : 0;

    return {
      preview: {
        periods: periodLabels,
        fuLines,
        rollupsByLevel,
        rowsByLevel: disagg.rowsByLevel,
        leafSeed,
        reconciliation: disagg.reconciliation,
        ...(balancedOverrides ? { balancedOverrides } : {}),
        delta: disagg.delta,
        flags,
        errors,
        warnings,
      },
      fuDeltas,
      summary: { totalUpliftUnits, totalUpliftPct },
      errors,
      warnings,
      hasMismatch: disagg.reconciliation.hasMismatch,
    };
  }

  private detectOverlaps(
    candidateDeltas: ActivityFuDeltaEntry[],
    candidateGrain: 'year' | 'half' | 'quarter' | 'month' | 'week',
    userId?: string,
    excludeId?: string
  ): ActivityValidationIssue[] {
    const nonZeroCandidate = candidateDeltas.filter((d) => Math.abs(d.deltaUnits) > 1e-6);
    if (nonZeroCandidate.length === 0) return [];

    const enabledOthers = activityRepository
      .getEnabledActivitiesSync(userId)
      .filter((a) => !excludeId || a.id !== excludeId);
    if (enabledOthers.length === 0) return [];

    const weightsByGrain: Record<string, Record<string, Array<{ week: { wLabel: string } }>>> = {};
    const getWeeksForEntry = (period: string, g: string): string[] => {
      const normG = normalizeGrain(g);
      if (normG === 'week') return [period];
      if (!weightsByGrain[normG]) weightsByGrain[normG] = getWeekWeightsForGrain(normG);
      return (weightsByGrain[normG][period] || []).map((x) => x.week.wLabel);
    };

    // Map candidate covered week keys: `${fuId}__${apg}__${wLabel}` -> period label
    const candWeekMap = new Map<string, string>();
    for (const d of nonZeroCandidate) {
      for (const w of getWeeksForEntry(d.period, d.grain || candidateGrain)) {
        candWeekMap.set(`${d.fuId}__${d.apg}__${w}`, d.period);
      }
    }

    const warnings: ActivityValidationIssue[] = [];
    for (const other of enabledOthers) {
      const otherGrain = normalizeGrain(other.scope?.timeGrain || 'month');
      const overlapPeriods = new Set<string>();
      let overlapCells = 0;

      for (const d of other.fuDeltas || []) {
        if (Math.abs(d.deltaUnits) <= 1e-6) continue;
        const weeks = getWeeksForEntry(d.period, d.grain || otherGrain);
        let hit = false;
        for (const w of weeks) {
          const pLbl = candWeekMap.get(`${d.fuId}__${d.apg}__${w}`);
          if (pLbl) {
            overlapPeriods.add(pLbl);
            hit = true;
          }
        }
        if (hit) overlapCells++;
      }

      if (overlapCells > 0) {
        const kindLabel = other.kind === 'adjustment' ? 'assumption (R/O)' : 'adjustment';
        const periodsSample = Array.from(overlapPeriods).slice(0, 4).join(', ');
        const more = overlapPeriods.size > 4 ? ` +${overlapPeriods.size - 4}` : '';
        warnings.push({
          code: 'OVERLAPPING_ITEM',
          severity: 'warning',
          message: `Overlaps ${overlapCells} cell(s) with enabled ${kindLabel} "${other.name}" (${periodsSample}${more}). Effects will add up.`,
        });
      }
    }

    return warnings;
  }

  private validateAndComputeDeltas(
    dto: CreateActivityDto | UpdateActivityDto,
    userId?: string,
    editingActivityId?: string
  ): {
    trimmedName: string;
    fuDeltas: ActivityFuDeltaEntry[];
    summary: ActivityUpliftSummary;
  } {
    const trimmedName = (dto.name || '').trim();
    if (!trimmedName) {
      const err: any = new Error('Adjustment name cannot be empty');
      err.statusCode = 400;
      throw err;
    }

    const { fuDeltas, summary, errors, warnings } = this.computePreviewInternal(
      {
        scope: dto.scope,
        inputLevel: dto.inputLevel,
        uplift: dto.uplift,
        overrides: dto.overrides,
        leafDeltas: dto.leafDeltas,
        measure: dto.measure,
        currency: dto.currency,
        planningCycle: dto.planningCycle,
        editingActivityId,
      },
      userId,
      editingActivityId
    );

    if (errors.length > 0) {
      const err: any = new Error(errors[0].message);
      err.statusCode = 400;
      err.errors = errors;
      err.warnings = warnings;
      throw err;
    }

    if (warnings.length > 0 && !dto.acknowledgeWarnings) {
      const err: any = new Error('Item has warnings that require acknowledgement (acknowledgeWarnings=true).');
      err.statusCode = 400;
      err.requiresAcknowledgement = true;
      err.warnings = warnings;
      throw err;
    }

    return { trimmedName, fuDeltas, summary };
  }

  async previewActivity(req: ActivityPreviewRequest, userId?: string): Promise<ActivityPreviewResponse> {
    const { preview } = this.computePreviewInternal(req, userId, req.editingActivityId);
    return preview;
  }

  async listActivities(userId: string): Promise<Activity[]> {
    return activityRepository.listByUser(userId);
  }

  async createActivity(user: User, dto: CreateActivityDto): Promise<Activity> {
    const { trimmedName, fuDeltas, summary } = this.validateAndComputeDeltas(dto, user.id);
    const now = new Date().toISOString();
    const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const base = createVersionedActivity<StoredActivity>(
      id,
      { ...dto, name: trimmedName },
      user.id,
      user.name || user.id,
      now,
      summary
    );
    return activityRepository.create({
      ...base,
      fuDeltas,
      fuDeltasByVersion: { [base.version]: fuDeltas },
    });
  }

  async bulkCreateActivities(
    user: User,
    items: CreateActivityDto[],
    requestedBatchId?: string
  ): Promise<{ batchId: string; created: Activity[] }> {
    const batchId =
      (requestedBatchId || '').trim() ||
      `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const prepared: StoredActivity[] = [];

    for (let i = 0; i < items.length; i++) {
      const dto = items[i];
      const { trimmedName, fuDeltas, summary } = this.validateAndComputeDeltas(
        { ...dto, acknowledgeWarnings: true },
        user.id
      );
      const id = `act_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      const base = createVersionedActivity<StoredActivity>(
        id,
        {
          ...dto,
          name: trimmedName,
          batchId,
          note: dto.note || `Bulk import (${batchId})`,
        },
        user.id,
        user.name || user.id,
        now,
        summary
      );
      prepared.push({
        ...base,
        fuDeltas,
        fuDeltasByVersion: { [base.version]: fuDeltas },
      });
    }

    const created: Activity[] = [];
    for (const record of prepared) {
      created.push(await activityRepository.create(record));
    }

    return { batchId, created };
  }

  async updateActivity(id: string, user: User, dto: UpdateActivityDto): Promise<Activity> {
    const existing = await activityRepository.findById(id);
    if (!existing || existing.ownerUserId !== user.id) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }

    const { trimmedName, fuDeltas, summary } = this.validateAndComputeDeltas(dto, user.id, id);
    const now = new Date().toISOString();
    const next = applyActivityVersion<StoredActivity>(
      existing,
      { ...dto, name: trimmedName },
      user.name || user.id,
      now,
      summary
    );
    const prevMap = existing.fuDeltasByVersion || (existing.fuDeltas ? { [existing.version]: existing.fuDeltas } : {});
    const updated = await activityRepository.replace(id, user.id, {
      ...next,
      fuDeltas,
      fuDeltasByVersion: { ...prevMap, [next.version]: fuDeltas },
    });
    if (!updated) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    return updated;
  }

  async getVersions(id: string, userId: string): Promise<ActivityVersionSnapshot[]> {
    const existing = await activityRepository.findById(id);
    if (!existing || existing.ownerUserId !== userId) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    return getActivityVersions(existing) as ActivityVersionSnapshot[];
  }

  async duplicateActivity(id: string, user: User): Promise<Activity> {
    const existing = await activityRepository.findById(id);
    if (!existing || existing.ownerUserId !== user.id) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    const newId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const copy = duplicateVersionedActivity<StoredActivity>(
      existing,
      newId,
      user.name || user.id,
      now
    );
    const clonedDeltas = existing.fuDeltas ? existing.fuDeltas.map((d) => ({ ...d })) : [];
    return activityRepository.create({
      ...copy,
      fuDeltas: clonedDeltas,
      fuDeltasByVersion: { [copy.version]: clonedDeltas },
    });
  }

  async convertAssumptionToActivity(
    id: string,
    user: User,
    dto: CreateActivityDto & { conversionOriginNote?: string }
  ): Promise<{ adjustment: Activity; assumption: Activity }> {
    const existing = await activityRepository.findById(id);
    if (!existing || existing.ownerUserId !== user.id) {
      const err: any = new Error('Assumption not found');
      err.statusCode = 404;
      throw err;
    }
    if (existing.kind !== 'adjustment') {
      const err: any = new Error('Only assumptions (R/O) can be converted to adjustments');
      err.statusCode = 400;
      throw err;
    }
    if (existing.convertedToActivityId) {
      const err: any = new Error(`Already converted to "${existing.convertedToActivityName || existing.convertedToActivityId}"`);
      err.statusCode = 409;
      throw err;
    }

    const created = await this.createActivity(user, {
      ...dto,
      kind: 'activity',
      enabled: dto.enabled !== undefined ? dto.enabled : true,
    });

    const now = new Date().toISOString();
    const convertedBy = user.name || user.id;

    const updatedAdjustment = await activityRepository.update(created.id, user.id, {
      convertedFromAssumptionId: existing.id,
      convertedFromAssumptionName: existing.name,
      conversionOriginNote: dto.conversionOriginNote,
    });

    const updatedAssumption = await activityRepository.update(existing.id, user.id, {
      enabled: false,
      status: 'converted',
      convertedToActivityId: created.id,
      convertedToActivityName: created.name,
      convertedAt: now,
      convertedBy,
    });

    return {
      adjustment: updatedAdjustment || created,
      assumption: updatedAssumption || existing,
    };
  }

  async updateEnabled(id: string, userId: string, enabled: boolean): Promise<Activity> {
    const updated = await activityRepository.update(id, userId, { enabled: Boolean(enabled) });
    if (!updated) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    return updated;
  }

  async deleteActivity(id: string, userId: string): Promise<boolean> {
    const existing = await activityRepository.findById(id);
    if (!existing || existing.ownerUserId !== userId) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    const referencingScenarios = (await scenarioRepository.listAll()).filter((s) =>
      s.items.some((item) => item.activityId === id)
    );
    if (referencingScenarios.length > 0) {
      const names = referencingScenarios.map((s) => `"${s.name}"`).join(', ');
      const err: any = new Error(`Cannot delete "${existing.name}": used by scenario(s) ${names}.`);
      err.statusCode = 409;
      err.code = 'USED_BY_SCENARIO';
      throw err;
    }
    const deleted = await activityRepository.delete(id, userId);
    if (!deleted) {
      const err: any = new Error('Activity not found');
      err.statusCode = 404;
      throw err;
    }
    return true;
  }
}

export const activityService = new ActivityService();
