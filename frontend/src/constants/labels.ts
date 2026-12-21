/**
 * labels.ts – Single source of truth for all UI text strings.
 *
 * HOW TO CHANGE LABELS
 * ─────────────────────
 * Edit the values in this file. No text string should be hard-coded in
 * any component. Import the `labels` object where needed:
 *
 *   import { labels } from '../../constants/labels';
 *
 * Legacy key mapping: "activity" = Adjustment, "adjustment" = Assumption (R/O).
 *
 * Functions (e.g. `placeholder`, `selectedCount`) accept dynamic params
 * and return a formatted string.
 */

export const labels = {
  // ─── App shell ────────────────────────────────────────────────────────
  app: {
    name: 'S&OP Demand Planner',
    loadingPage: 'Loading…',
    backToLogin: 'Back to login',
  },

  // ─── Header ───────────────────────────────────────────────────────────
  header: {
    defaultUserName: 'Nishtha Agarwal',
    /** Shown below the user's name in the left badge */
    avatarRole: 'Demand Planner',
    mobileMenuToggle: 'Toggle controls menu',

    selects: {
      productView: 'Product view',
      timeView: 'Time view',
      customerView: 'Customer view',
      measure: 'Measure',
      salesView: 'Sales view',
      resetView: 'Reset view',
      productViewOptions: {
        brand: 'Brand',
        product: 'Product',
      },
      customerViewOptions: {
        customer_group: 'Customer group',
        customer: 'Customer',
      },
      measureOptions: {
        cases: 'Cases',
        units: 'Units',
        tons: 'Tons',
        value: 'Value',
      },
      measurePopover: {
        title: 'Measure',
        close: 'Close measure selector',
        groupOptions: {
          volume: 'Volume',
          value: 'Value',
        },
        volumeOptions: {
          cases: 'Cases',
          units: 'Units',
          tons: 'Tons',
        },
        currencyOptions: {
          INR: { code: 'INR', symbol: '₹', label: '₹ INR' },
          USD: { code: 'USD', symbol: '$', label: '$ USD' },
          EUR: { code: 'EUR', symbol: '€', label: '€ EUR' },
        },
        demoRatesNote: 'Demo rates',
        formatPill: (group: string, leaf: string) => `${group} · ${leaf}`,
      },
      salesViewPopover: {
        title: 'Sales view',
        close: 'Close sales view',
        basisLabel: 'Basis',
        basisOptions: {
          primary: 'Primary',
          secondary: 'Secondary',
        },
        basisHelper: 'Primary = company to distributor sales.\nSecondary = distributor to retailer sales.',
        packsLabel: 'Packs',
        packsOptions: {
          unexploded: 'Unexploded',
          exploded: 'Exploded',
        },
        packsHelper: 'Unexploded = packs counted as sold.\nExploded = packs broken into their component items.',
        formatValue: (basis: string, packs: string) => `${basis} · ${packs}`,
      },
    },

    readiness: {
      fraction: (completed: number, total: number) => `${completed}/${total}`,
      tooltip: (completed: number, total: number) =>
        `Data readiness: ${completed}/${total} steps`,
      ariaLabel: (completed: number, total: number, percentage: number, signedOff: boolean) =>
        signedOff
          ? 'Data readiness: Signed off (100%)'
          : `Data readiness: ${completed}/${total} steps (${percentage}%)`,
    },

    compare: {
      button: 'Compare',
      activeButton: 'Compare on',
      title: 'Compare',
      ariaLabel: 'Compare planning cycles or scenarios',
      exit: 'Exit compare mode',
      close: 'Close compare selector',
      baseColumn: 'Base',
      compareWithColumn: 'Compare with',
      baseTag: 'A',
      compareWithTag: 'B',
      typeLabel: 'Type',
      itemLabel: 'Item',
      typeBaseline: 'Baseline',
      typeForecastCycle: 'Forecast cycle',
      typeScenario: 'Scenario',
      selectItemPlaceholder: 'Select…',
      searchItemPlaceholder: 'Search…',
      searchPlaceholder: 'Search cycles or scenarios…',
      forecastCyclesGroup: 'Forecast cycles',
      scenariosGroup: 'Scenarios',
      currentBadge: 'Current',
      committedBadge: 'Committed',
      baselineLabel: 'Baseline',
      baselineWithCommittedLabel: (name: string) =>
        `Baseline, includes committed plan: ${name}`,
      systemForecastLabel: 'System forecast (no scenario)',
      noOtherScenarios: 'No other scenarios',
      noMatches: 'No matching cycles or scenarios',
      swap: 'Swap',
      swapAria: 'Swap Base and Compare with',
      edit: 'Edit',
      clear: 'Clear',
      cancel: 'Cancel',
      apply: 'Apply',
      presetsLabel: 'Quick presets',
      presetVsPrevCycle: 'vs previous cycle',
      presetVsBaseline: 'vs baseline',
      presetScenarioVsBaseline: 'scenario vs baseline',
      stripComparing: (aName: string, bName: string) => `Comparing ${aName} vs ${bName}`,
      popoverTitle: (cycleA: string) => `Compare ${cycleA} with:`,
      activeTooltip: (cycleA: string, cycleB: string) =>
        `Comparing ${cycleA} vs ${cycleB}`,
      shortLabel: (cycleA: string, cycleB: string) => {
        const shorten = (s: string) => s.replace(/\s*cycle(\s+snapshot)?/i, '').trim();
        return `${shorten(cycleA)} vs ${shorten(cycleB)}`;
      },
      actualsOption: 'Actuals (past periods only)',
      cycles: ['Current cycle', 'MRF', 'Prior cycle snapshot'] as const,
      defaultCycle: 'Current cycle',
    },

    /** Icon-button tooltips & aria-labels */
    actions: {
      saveScenario: 'Save scenario',
      saveShort: 'Save',
      commitScenario: 'Commit scenario',
      commitShort: 'Commit',
      tableView: 'Table view',
      filters: 'Filters',
      scenarios: 'Scenarios',
      createActivity: 'Create adjustment or assumption (R/O)',
      comments: 'Comments',
      more: 'More',
      calendar: 'Planning cycle calendar',
    },
  },

  // ─── KPIs ─────────────────────────────────────────────────────────────
  kpi: {
    totalForecast: 'Total forecast',
    actualsYtd: 'Actuals YTD',
    forecastYtg: 'Forecast YTG',
    vsLastCycle: 'vs Last cycle',
    gapToTarget: 'Gap to target',
    baseline: 'Baseline',
    risk: 'Risk',
    opportunity: 'Opportunity',
    opportunityRisk: 'Opportunity & Risk',
    growthPrev: 'MoM growth',
    growthPrevByGrain: {
      week: 'WoW growth',
      month: 'MoM growth',
      quarter: 'QoQ growth',
      year: 'YoY growth',
    } as Record<string, string>,
    vsActualsYear: (year: number | string) => `vs ${year} actuals`,
    vsPlanTarget: (year: number | string) => `vs ${year} plan target`,
    vsCompareDelta: (series: string, delta: string, pct: string) => `${delta} (${pct}) vs ${series}`,
    vsCompareNoData: (series: string) => `– vs ${series}`,
    noData: '–',

    /** Tooltip definitions explaining formula and period */
    tooltips: {
      totalForecast: 'Actuals YTD + Forecast YTG for the selected year and range.',
      actualsYtd: 'Sum of closed actuals for months before the actuals cut-off.',
      forecastYtg: 'Sum of forecast for the remaining months from the cut-off to year-end.',
      vsLastCycle: 'Difference and % vs the previous MRF snapshot for the same periods.',
      gapToTarget: 'Total forecast minus Annual Operating Plan (AOP) target, and % variance.',
      baseline: 'MRF baseline sum for the selected periods.',
      risk: 'Downside volume risk relative to the base forecast.',
      opportunity: 'Upside volume opportunity relative to the base forecast.',
      opportunityRisk: 'Upside opportunity and downside risk for remaining forecast months.',
      growthPrev: 'Period-over-period % change: (latest period − prior period) / prior period.',
    },
  },

  // ─── Charts ───────────────────────────────────────────────────────────
  charts: {
    forecastTrend: 'Forecast trend',
    forecastBuildup: 'Forecast build-up',
    /** Dynamic: "Forecast by Brand and APG" */
    forecastBy: (level: string) =>
      `Forecast by ${level} and APG`,
    barChartViewAria: 'Bar chart view',
    buildupToggle: 'Build-up',
    compositionToggle: 'Composition',
    byLevelToggle: (level: string) => `By ${level} and APG`,
    buildupDisabledInCompare: "Build-up isn't available in Compare mode",
    compositionDisabledInCompare: "Composition isn't available in Compare mode",
    compositionNeedsCycle: 'Composition needs a cycle to compare',
    forecastBridge: 'Forecast bridge',
    bridgePeriodLabel: 'Period:',
    bridgePeriodAria: 'Forecast bridge period',
    bridgePeriods: {
      fy: 'FY',
      ytd: 'YTD',
      ytg: 'YTG',
    },
    bridgeViewLabel: 'View:',
    bridgeViewAria: 'Forecast bridge view',
    bridgeViews: {
      bridge: 'Bridge',
      drivers: 'Drivers',
    },
    bridgeInfoAria: 'Forecast bridge calculation details',
    bridgeInfoText:
      'Shows last year actuals (reference) alongside the forecast build-up: ML baseline \u2192 Innovation & repack \u2192 Post-processing \u2192 Planner overrides \u2192 S&OP adjustment \u2192 Total header forecast for the selected period (FY, YTD = actualized months, YTG = remaining).',
    bridgeLastYearActuals: 'Last year actuals',
    bridgeThisYearForecast: 'Total header forecast',
    bridgeTotalHeaderForecastYear: (year: number) => `${year} Total header forecast`,
    bridgeOther: 'Other',
    bridgeLastYearCol: 'Last year actuals',
    bridgeThisYearCol: 'Forecast',
    bridgeValueCol: 'Value',
    bridgeChangeCol: 'Change',
    bridgeShareCol: 'Share %',
    bridgeVsLastYearCol: 'vs Last year',
    bridgeVsLastYearPctCol: 'vs Last year %',
    bridgeEmptyForPeriod: 'No periods in the selected range for this slice.',
    productMix: 'Product mix',
    forecastHealth: 'Forecast health',
    healthViewAria: 'Forecast health view',
    healthAccuracyBiasToggle: 'Accuracy & bias',
    healthActualsVsForecastToggle: 'Actuals vs forecast',
    healthYtdAccuracy: 'YTD Accuracy',
    healthYtdBias: 'Bias',
    healthInfoAria: 'Forecast health calculation details',
    healthInfoText:
      'Accuracy = 1 − Σ|Forecast − Actual| / ΣActual (floored at 0%), computed at Forecast Unit × APG × Month before summing. Bias = (Forecast − Actual) / Actual. Lag-1 is the prior-month forecast for actualized periods; future periods show the selected forecast.',
    healthSeries: {
      accuracy: (year: number) => `${year} Accuracy %`,
      prevAccuracy: (year: number) => `${year} Accuracy %`,
      bias: 'Bias %',
      actuals: 'Actuals',
      lag1Forecast: 'Lag-1 / Forecast',
      overForecast: 'Over-forecast',
      underForecast: 'Under-forecast',
    },
    healthEmpty: 'No forecast health data for the selected scope and period.',
    healthNoWeeklyActuals: 'Weekly actuals are not available for this range (–).',
    healthDash: '–',

    axisForecast: (measureLabel: string = 'Units') => `Forecast (${measureLabel})`,

    fullscreenExpand: 'Expand',
    fullscreenExit: 'Exit fullscreen',
    switchChartAria: 'Switch chart',
    chartOptionsAria: 'Chart options',
    showTable: 'Show table',
    drillDown: 'Drill down to products',
    drillUp: 'Drill up to brands',

    /** Tooltip labels */
    tooltip: {
      bestCase: 'Best case (opportunity)',
      forecast: 'Forecast',
      worstCase: 'Worst case (risk)',
      total: 'Total',
      value: 'Value',
      brand: 'Brand',
      yoyGrowth: (targetYear: number, baseYear: number) => `${targetYear} vs ${baseYear}`,
      yearActual: (year: number) => `${year} Actual`,
      yearForecast: (year: number) => `${year} Forecast`,
      oppRisk: (opp: string, risk: string) => `Opp +${opp} / Risk -${risk}`,
    },

    lastActual: 'Last actual',

    /** Legend / series names */
    series: {
      band: 'Opportunity / risk band',
      bandYear: (year: number) => `${year} Opportunity / risk`,
      forecastLine: 'Forecast',
    },

    /** Full bar legend labels for build-up chart */
    buildupBar: {
      selected: 'Selected forecast',
      totalAssumptions: 'Total adjustments',
      mixedBrand: 'Mixed brand',
      specialPack: 'Special pack',
    } as Record<string, string>,

    /** Year-on-year overlay legend labels built from anchor year */
    trendSeries: (anchorYear: number): Record<string, string> => ({
      actualsPY1: `${anchorYear - 1} Actuals`,
      af: `${anchorYear} Actuals + forecast`,
      selected: `${anchorYear} Selected forecast`,
      selectedNY: `${anchorYear + 1} Forecast`,
      totalAheadNY: `${anchorYear + 1} Forecast`,
      priorCycle: `${anchorYear} Prior cycle`,
      baseline: `${anchorYear} Baseline`,
      totalAhead: `${anchorYear} Total header`,
      cd: `${anchorYear} CD`,
      actualsPY2: `${anchorYear - 2} Actuals`,
    }),

    /** Compact one-row legend tiers for Forecast trend (overlay mode) */
    trendLegendTiers: (anchorYear: number): Array<Record<string, string>> => [
      {
        af: `${anchorYear} Actuals + forecast`,
        actualsPY1: `${anchorYear - 1} Actuals`,
        selected: `${anchorYear} Selected fcst`,
        selectedNY: `${anchorYear + 1} Forecast`,
        totalAheadNY: `${anchorYear + 1} Forecast`,
        bandAY: `${anchorYear} Opp / risk`,
        bandNY: `${anchorYear + 1} Opp / risk`,
      },
      {
        af: `${anchorYear} Actuals+forecast`,
        actualsPY1: `${anchorYear - 1} Actuals`,
        selected: `${anchorYear} Selected fcst`,
        selectedNY: `${anchorYear + 1} Forecast`,
        totalAheadNY: `${anchorYear + 1} Forecast`,
        bandAY: `${anchorYear} Opp / risk`,
        bandNY: `${anchorYear + 1} Opp / risk`,
      },
    ],

    /** Compact one-row legend tiers for Forecast build-up (overlay mode) */
    buildupLegendTiers: (anchorYear: number): Array<{ bars: Record<string, string>; lines: Record<string, string> }> => [
      {
        bars: {
          selected: 'Selected forecast',
          totalAssumptions: 'Adjustments',
          mixedBrand: 'Mixed brand',
          specialPack: 'Special pack',
        },
        lines: {
          af: `${anchorYear} Act + Fcst`,
          actualsPY1: `${anchorYear - 1} Actual`,
          selectedNY: `${anchorYear + 1} Forecast`,
          totalAheadNY: `${anchorYear + 1} Forecast`,
        },
      },
      {
        bars: {
          selected: 'Selected forecast',
          totalAssumptions: 'Adjustments',
          mixedBrand: 'Mixed brand',
          specialPack: 'Special pack',
        },
        lines: {
          af: `${anchorYear} Act+Fcst`,
          actualsPY1: `${anchorYear - 1} Actual`,
          selectedNY: `${anchorYear + 1} Forecast`,
          totalAheadNY: `${anchorYear + 1} Forecast`,
        },
      },
    ],

    /** Waterfall step labels */
    waterfall: {
      baseline: 'Baseline',
      activities: 'Adjustments',
      adjustments: 'Assumptions (R/O)',
      demandDrivers: 'Demand drivers',
      manualAdjustment: 'Manual adjustment',
      finalForecast: 'Final forecast',
    },

    /** Empty / loading / error states */
    loading: 'Loading…',
    noData: 'No data for the selected filters.',
    error: 'Something went wrong. Try again.',
  },

  // ─── Filter drawer ────────────────────────────────────────────────────
  filterDrawer: {
    title: 'Filters',
    fields: {
      timeRange: 'Time range',
      startMonth: 'Start month',
      endMonth: 'End month',
      category: 'Category',
      brand: 'Brand',
      product: 'Product',
      customerGroup: 'Customer group',
      customer: 'Customer',
      businessUnit: 'Business unit',
    },
    placeholder: (field: string) => `All ${field}s`,
    selectedCount: (n: number) => `${n} selected`,
    actions: {
      apply: 'Apply filters',
      reset: 'Reset',
      close: 'Close',
    },
  },

  // ─── Scenario drawer ──────────────────────────────────────────────────
  scenarioDrawer: {
    title: 'Scenarios',
    emptyState: 'No saved scenarios yet.',
    loading: 'Loading scenarios…',
    card: {
      modifiedAgo: (rel: string) => `Modified ${rel}`,
      lastModified: 'Last modified',
    },
    actions: {
      edit: 'Edit scenario',
      delete: 'Delete scenario',
    },
  },

  // ─── Dialogs / modals ─────────────────────────────────────────────────
  dialogs: {
    save: {
      title: 'Save scenario',
      fieldLabel: 'Scenario name',
      fieldPlaceholder: 'e.g. Festive season upside',
      required: 'Enter a scenario name.',
      duplicate: 'A scenario with this name already exists.',
      saving: 'Saving…',
      submit: 'Save',
      cancel: 'Cancel',
    },
    commit: {
      title: 'Commit scenario?',
      body: 'This will update forecast numbers and visuals for the entire organisation.',
      target: 'Target scenario',
      confirm: 'Commit',
      cancel: 'Cancel',
      loading: 'Committing…',
    },
    delete: {
      title: 'Delete this scenario?',
      body: (name: string) => `"${name}" will be permanently removed.`,
      confirm: 'Delete',
      cancel: 'Cancel',
    },
    discard: {
      title: 'Discard changes?',
      body: 'Your unsaved edits will be lost.',
      confirm: 'Discard',
      cancel: 'Keep editing',
    },
  },

  // ─── Table ────────────────────────────────────────────────────────────
  table: {
    columns: {
      category: 'Category',
      brand: 'Brand',
      product: 'Product',
      customerGroup: 'Customer group',
      customer: 'Customer',
      measure: 'Measure',
    },
    rows: {
      opportunity: 'Opportunity',
      forecast: 'Forecast',
      actual: 'Actual',
      risk: 'Risk',
    },
    modeChip: {
      view: 'View mode',
      edit: 'Edit mode',
      delta: 'Delta view',
    },
    scaleChip: {
      measureLabel: {
        cases: 'Cases',
        units: 'Units',
        tons: 'Tons',
        value: '₹',
        INR: '₹',
        USD: '$',
        EUR: '€',
      } as Record<string, string>,
      scaleLabel: {
        millions: 'in millions (M)',
        thousands: 'in thousands (K)',
        units: 'in units',
      },
      shortScale: {
        millions: '(M)',
        thousands: '(K)',
        units: '',
      },
      format: (measure: string, scale: 'millions' | 'thousands' | 'units', currency: string = 'INR') => {
        const key = measure === 'value' ? currency : measure;
        const m = labels.table.scaleChip.measureLabel[key] || labels.table.scaleChip.measureLabel.units;
        const suffix = labels.table.scaleChip.shortScale[scale];
        return suffix ? `${m} ${suffix}` : m;
      },
    },
    floatingButtons: {
      editMode: 'Edit mode',
      switchToView: 'Switch to view',
      deltaView: 'Delta view: show changes vs the original',
      saveChanges: 'Save changes',
      discardChanges: 'Discard changes',
      hideTable: 'Hide table',
    },
    disabledReasons: {
      reviewMode: 'Table editing disabled in review mode',
      cycleFrozen: 'Table editing disabled while cycle is frozen or locked',
      snapshotReadOnly: 'Editing is disabled while viewing a snapshot',
      compareMode: 'Table editing disabled in compare mode',
      timeGrain: 'Switch to Month or Week to edit',
    },
    drillDownBanner: 'Showing disaggregated values at product level.',
    rowsMenu: {
      buttonLabel: 'Rows',
      buttonTitle: 'Show or hide table rows',
      heading: 'Visible row types',
      reset: 'Reset',
      groups: {
        forecast: 'Forecast',
        actuals: 'Actuals & comparison',
      },
    },
    noData: 'No planning records for the current selection.',
    loading: 'Loading table…',
    error: 'Something went wrong. Try again.',
  },

  // ─── Status badges ────────────────────────────────────────────────────
  status: {
    saved: 'Saved',
    committed: 'Committed',
  },

  // ─── Toast notifications ─────────────────────────────────────────────
  toasts: {
    saveSuccess: 'Scenario saved.',
    saveError: 'Could not save scenario. Try again.',
    commitSuccess: 'Scenario committed successfully.',
    commitError: 'Could not commit scenario. Try again.',
    deleteSuccess: 'Scenario deleted.',
    deleteError: 'Could not delete scenario. Try again.',
    editSaved: 'Forecast edits saved.',
  },

  // ─── Auth / login ─────────────────────────────────────────────────────
  auth: {
    loginTitle: 'Sign in',
    emailLabel: 'Email',
    passLabel: 'Password',
    submit: 'Sign in',
    loggingIn: 'Signing in…',
    error: 'Invalid email or password.',
  },

  // ─── Generic empty / error states ────────────────────────────────────
  generic: {
    noData: 'No data for the selected filters.',
    error: 'Something went wrong. Try again.',
    loading: 'Loading…',
  },

  // ─── Activity creation flow ───────────────────────────────────────────
  activity: {
    createMenu: {
      activityTitle: 'Adjustment',
      activityDesc: 'Change the forecast. Adds to Total adjustments, so Total header forecast moves. Selected forecast stays untouched.',
      adjustmentTitle: 'Assumption (R/O)',
      adjustmentDesc: 'Change opportunity or risk (R/O). A + value is opportunity, a − value is risk. Forecast stays unchanged.',
    },
    detailsModal: {
      title: 'Create adjustment or assumption (R/O)',
      titleByKind: {
        activity: 'Create adjustment',
        adjustment: 'Create assumption (R/O)',
      },
      typeLabel: 'Type',
      typeOptions: {
        activity: 'Adjustment',
        adjustment: 'Assumption (R/O)',
      },
      nameLabel: 'Name',
      namePlaceholderByKind: {
        activity: 'e.g. Diwali promo uplift',
        adjustment: 'e.g. Q4 upside / supply risk',
      },
      nameRequired: 'Enter a name.',
      driversLabel: 'Demand driver',
      driverRequired: 'Select a demand driver.',
      scopeLabel: 'Scope',
      changeScope: 'Change scope',
      notesLabel: 'Notes (optional)',
      notesPlaceholder: 'Optional context or notes…',
      cancel: 'Cancel',
      save: 'Start entry',
    },
    scopeBanner: {
      creating: (name: string) => `Creating ${name}: choose scope with the header and filters`,
      creatingByKind: (kind: 'activity' | 'adjustment', name: string) =>
        `${kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment'}: ${name}`,
      changeScope: 'Change scope',
      confirmScope: 'Confirm scope',
      cancel: 'Cancel',
    },
    editBar: {
      title: (name: string) => `Adjustment: ${name}`,
      titleByKind: (kind: 'activity' | 'adjustment', name: string) =>
        `${kind === 'adjustment' ? 'Assumption (R/O)' : 'Adjustment'}: ${name}`,
      editingBanner: (name: string, baseVersion: number, nextVersion: number) =>
        `Editing ${name} v${baseVersion}, saving creates v${nextVersion}`,
      modePct: '%',
      modeAbs: 'Abs',
      sameInAll: (pluralPeriods: string) => `Same value in all ${pluralPeriods}`,
      editMode: 'Edit',
      deltaView: 'Delta',
      showAllCols: 'Show all columns',
      hideConstCols: 'Hide constant columns',
      autoBalance: 'Auto-balance',
      upliftHint: 'Monthly uplift:',
      previewing: 'Updating preview…',
      overriddenCount: (count: number) => `${count} overridden`,
      footerCancel: 'Cancel',
      footerSave: 'Save',
      footerSaveByKind: (kind: 'activity' | 'adjustment') =>
        kind === 'adjustment' ? 'Save assumption (R/O)' : 'Save adjustment',
      saving: 'Saving…',
    },
    saveDialog: {
      createTitle: 'Save adjustment',
      editTitle: (name: string, nextVersion: number) => `Save ${name} (v${nextVersion})`,
      noteLabel: 'Version note (optional)',
      notePlaceholder: 'What changed in this version?',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
    },
    versionsModal: {
      title: (name: string) => `Versions: ${name}`,
      loading: 'Loading versions…',
      empty: 'No versions found.',
      currentBadge: 'Current',
      noNote: 'No note',
      openVersion: 'Open this version',
      close: 'Close',
    },
    deleteModal: {
      title: 'Delete adjustment',
      body: (name: string) => `Are you sure you want to delete "${name}"? All versions of this item will be removed.`,
      cancel: 'Cancel',
      confirm: 'Delete',
    },
    drawerSection: {
      title: 'Adjustments',
      emptyState: 'No saved adjustments yet. Use + in the header to create one.',
      edit: 'Edit',
      versions: 'Versions',
      duplicate: 'Duplicate',
      delete: 'Delete',
      enabledLabel: 'Enabled',
    },
    warningsDialog: {
      title: 'Review warnings',
      subtitle: 'The following warnings were detected. Acknowledge to save anyway:',
      cancel: 'Go back',
      acknowledgeAndSave: 'Acknowledge & save',
    },
    toasts: {
      created: 'Adjustment created.',
      updated: (version: number) => `Saved as v${version}.`,
      duplicated: 'Adjustment duplicated.',
      deleted: 'Adjustment deleted.',
      createError: 'Could not save adjustment.',
      previewError: 'Could not preview adjustment.',
      duplicateError: 'Could not duplicate adjustment.',
      deleteError: 'Could not delete adjustment.',
    },
  },

  // ─── Leadership & cycle governance ───────────────────────────────────
  leadership: {
    pageTitle: 'Leadership review',
    navLabel: 'Leadership',
    cycleStatus: {
      open: 'Open',
      frozen: 'Frozen',
      locked: 'Locked',
      tooltip: (status: string) => `Cycle status: ${status}`,
    },
    plannerFilter: {
      label: 'Planner',
      all: 'All planners',
    },
    adjustments: {
      title: 'Cycle adjustments',
      subtitle: 'Scenarios in the current cycle — expand to inspect pinned adjustment and assumption (R/O) versions',
      searchPlaceholder: 'Search scenarios or items…',
      viewTable: 'Table',
      viewGraph: 'Graph',
      empty: 'No scenarios recorded for the selected filters.',
      emptySearch: 'No scenarios or items match your search.',
      columns: {
        date: 'Date',
        planner: 'Planner',
        name: 'Name',
        scope: 'Scope summary',
        change: 'Change',
        status: 'Status',
        comments: 'Comments',
      },
      types: {
        activity: 'Adjustment',
        adjustment: 'Assumption (R/O)',
        scenario: 'Scenario',
        edit: 'Edit',
      } as Record<string, string>,
      waterfallTitle: 'Forecast bridge (MRF → Adjustments → Current)',
      buildupTitle: 'Forecast build-up',
      clickHint: 'Click any scenario or waterfall bar to inspect in Summary',
    },
    cycleControls: {
      title: 'Cycle controls',
      freezeButton: 'Freeze cycle',
      unfreezeButton: 'Unfreeze cycle',
      lockButton: 'Lock cycle',
      readinessHelper: (completed: number, total: number) =>
        `Complete data readiness (${completed}/${total}) to enable Freeze`,
      demoSignoffLink: 'DEMO ONLY: complete sign-off',
      demoSignoffPending: 'Completing sign-off…',
      demoSignoffSuccess: 'Demo data readiness sign-off completed.',
      demoSignoffError: 'Could not complete demo sign-off.',
      lockedNoReopen: 'Cycle is locked. Unfreeze and unlock are disabled.',
      actionsTitle: 'Post-lock actions',
      actions: {
        integrations: 'Run downstream integrations',
        cashup: 'Run cashup',
        snapshot: 'Take / finalize snapshot',
      },
      actionStatus: {
        not_run: 'Not run',
        running: 'Running',
        done: 'Done',
        failed: 'Failed',
      },
      actionRun: 'Run',
      actionRetry: 'Retry',
      notifyButton: 'Notify team and send meeting invite',
      comingSoon: 'Coming soon',
      auditLogTitle: 'Audit log',
      auditLogEmpty: 'No cycle actions recorded yet.',
      auditWho: 'Who',
      auditWhen: 'When',
      auditAction: 'Action',
      auditNote: 'Note',
      confirm: {
        freezeTitle: 'Freeze planning cycle',
        freezeBody: 'Freezing blocks planners from committing scenarios while leadership reviews.',
        unfreezeTitle: 'Unfreeze planning cycle',
        unfreezeBody: 'Unfreezing re-opens the cycle so planners can make edits and commit scenarios.',
        lockTitle: 'Lock planning cycle',
        lockBody: 'Locking is final for this cycle. Unfreeze and unlock will no longer be available.',
        noteLabel: 'Note (optional)',
        notePlaceholder: 'Add context for the audit log…',
        cancel: 'Cancel',
        confirmFreeze: 'Freeze',
        confirmUnfreeze: 'Unfreeze',
        confirmLock: 'Lock',
      },
      toasts: {
        frozen: 'Cycle frozen.',
        unfrozen: 'Cycle unfrozen.',
        locked: 'Cycle locked.',
        actionDone: (label: string) => `${label} completed.`,
        actionError: 'Could not update cycle.',
      },
    },
    plannerFrozenBanner: {
      frozen: 'Planning cycle is frozen by leadership. Scenario commits are disabled until unfrozen.',
      locked: 'Planning cycle is locked. Scenario commits are disabled for this cycle.',
      commitBlocked: 'Commit blocked: planning cycle is frozen or locked.',
    },
  },
  readinessOverride: {
    dialogTitle: 'Override readiness check',
    reasonLabel: 'Override reason (required)',
    reasonPlaceholder: 'Explain why this system check can be overridden for this cycle…',
    minCharsHint: (min: number, current: number) =>
      `Minimum ${min} characters (${current}/${min})`,
    confirmButton: 'Confirm',
    cancelButton: 'Cancel',
    manualOverrideTag: 'Manual override',
    manualReviewPrefix: 'Manual Review Status:',
    bannerPending: (issueText: string) =>
      `System found ${issueText}. Override requires a reason.`,
    bannerOverridden: (by: string, when: string, reason: string) =>
      `Overridden by ${by} (${when}) — ${reason}`,
    bannerPassed: 'System check passed with 0 issues.',
    overrideButton: 'Override check',
    overriddenButton: 'Overridden',
    checkNames: {
      feeds_loaded: 'Feeds loaded',
      mapping_gaps: 'Mapping gaps',
      null_values: 'Null values',
      missing_items: 'Missing items',
    } as Record<string, string>,
    leadershipChip: (count: number) =>
      `${count} readiness ${count === 1 ? 'override' : 'overrides'}`,
    leadershipModalTitle: 'Readiness overrides',
    leadershipEmpty: 'No readiness overrides active in this cycle.',
    colCheck: 'Check',
    colReason: 'Reason',
    colWho: 'Who',
    colWhen: 'When',
  },
  exports: {
    tableButton: 'Export',
    tableTooltip: 'Export planning table to Excel (.xlsx)',
    tableModal: {
      title: 'Export planning table',
      scopeLabel: 'Export scope',
      scopeCurrent: 'Current view (visible rows)',
      scopeFull: 'Full hierarchy at current level',
      includeContext: 'Include context sheet',
      cancel: 'Cancel',
      confirm: 'Export Excel',
      exporting: 'Generating...',
    },
    chartMenu: {
      tooltip: 'Download chart',
      downloadPng: 'Download image (PNG)',
      downloadExcel: 'Download data (Excel)',
      exporting: 'Generating...',
    },
    reportMenu: {
      button: 'Export report',
      subtitle: 'Download Summary as PDF or PowerPoint',
    },
    reportModal: {
      title: 'Export summary report',
      formatLabel: 'Format',
      formatPdf: 'PDF (.pdf)',
      formatPptx: 'PowerPoint (.pptx)',
      sectionsLabel: 'Sections to include',
      sections: {
        kpis: 'KPIs',
        forecastTrend: 'Forecast trend',
        buildupOrByLevel: 'Build-up / By level & APG',
        forecastBridge: 'Forecast bridge',
        productMix: 'Product mix',
      },
      cancel: 'Cancel',
      confirm: 'Generate report',
      exporting: 'Generating...',
      noSections: 'Select at least one section.',
    },
    context: {
      sheetName: 'Context',
      dataSheetName: 'Data',
      productScope: 'Product scope',
      customerApg: 'Customer / APG',
      timeRange: 'Time range & grain',
      measure: 'Measure',
      salesView: 'Sales view',
      planningCycle: 'Planning cycle',
      viewing: 'Viewing',
      compareAb: 'Compare A / B',
      generatedBy: 'Generated by',
      generatedOn: 'Generated on',
      all: 'All',
    },
    toasts: {
      tableSuccess: (name: string) => `Exported ${name}`,
      chartPngSuccess: (name: string) => `Downloaded ${name}`,
      chartExcelSuccess: (name: string) => `Exported ${name}`,
      reportSuccess: (name: string) => `Generated ${name}`,
      error: 'Export failed. Please try again.',
    },
  },

  // ─── Data Validation ──────────────────────────────────────────────────
  dataValidation: {
    bulkActions: {
      mapping: {
        label: 'Bulk fix',
      },
      nulls: {
        label: 'Bulk replace',
      },
      missing: {
        label: 'Bulk upload',
      },
      items: {
        fixMasterData: 'Fix master data',
        fixTransactionCode: 'Fix transaction code',
        zero: 'Zero (0)',
        mean: 'Mean (Average)',
        median: 'Median (Middle)',
        downloadTemplate: 'Download template',
        uploadCorrectedFile: 'Upload corrected file',
      },
      appliesToAll: (n: number) => `Applies to all ${n} item${n === 1 ? '' : 's'}`,
      toasts: {
        mappingBulkSuccess: (count: number, fixType: 'master' | 'transaction') =>
          `Fixed ${count} mapping gap${count === 1 ? '' : 's'} (${fixType === 'master' ? 'Master Data' : 'Transaction Code'})`,
        nullsBulkSuccess: (count: number, method: string) =>
          `Replaced ${count} null value${count === 1 ? '' : 's'} with ${method}`,
      },
    },
  },

  // ─── Master Data Management ──────────────────────────────────────────
  masterData: {
    railLabel: 'Master data',
    fullTitle: 'Master data management',
    breadcrumbGroup: 'S&OP Planning Cycle',
    breadcrumbPage: 'Master data management',
    subtitle:
      'Manage catalog planning changes, product transitions, end-of-life schedules, and special packs',
    exportTooltip: 'Export master data',
    exportMenu: {
      title: 'Export master data',
      currentTab: 'Current tab',
      currentSection: 'Current section',
      allMasterData: 'All master data',
      noRowsTooltip: 'No rows to export',
      exporting: 'Exporting…',
      filtersSheet: 'Filters',
      filterCol: 'Filter',
      valueCol: 'Value',
      sectionLabel: 'Section',
      exportedOnLabel: 'Exported on',
      noneValue: 'None',
      reviewedStatus: 'Reviewed',
      reviewRequiredStatus: 'Review required',
      rowCount: (count: number) => `${count} ${count === 1 ? 'row' : 'rows'}`,
    },
    navAriaLabel: 'Master data sections navigation',
    jumpToSection: 'Jump to section',
    recordCount: (count: number) => `${count} ${count === 1 ? 'record' : 'records'}`,
    sections: {
      catalog: {
        label: 'Catalog planning',
        short: 'Catalog',
        subtitle: 'New products, SKU transitions, product attribute changes, and end-of-life schedules',
      },
      packs: {
        label: 'Special packs',
        short: 'Packs',
      },
      customer: {
        label: 'Customer planning',
        short: 'Customer',
        subtitle: 'Add new customers or move customers between APGs with history transfer',
      },
      uom: {
        label: 'UoM',
        short: 'UoM',
        subtitle: 'Update base UoM, units per case, and kg/L per unit per SKU',
      },
      listPrice: {
        label: 'List price',
        short: 'Price',
        subtitle: 'Manage SKU list price changes per case with optional APG scope',
      },
    },
    tabs: {
      new_products: 'New products',
      transitions: 'Transitions & launch',
      product_changes: 'Product changes',
      end_of_life: 'End of life',
      customer_planning: 'Customer planning',
      uom: 'UoM',
      list_price: 'List price',
    },
    actions: {
      create: 'New record',
      edit: 'Edit',
      view: 'View',
      duplicate: 'Duplicate',
      sendBackToDraft: 'Send back to Draft',
      advance: (nextStatus: string) => `Move to ${nextStatus}`,
      nextStep: {
        Draft: 'Submit',
        Submitted: 'Approve',
        Approved: 'Apply',
      },
      saveCreate: 'Create record',
      saveEdit: 'Save changes',
      cancel: 'Cancel',
      close: 'Close',
      delete: 'Delete',
      confirmDelete: 'Confirm',
      reuseInnovation: 'Create via Innovation flow',
      addCustomer: 'Add customer',
      moveApg: 'Move to another APG',
    },
    statuses: {
      Draft: 'Draft',
      Submitted: 'Submitted',
      Approved: 'Approved',
      Applied: 'Applied',
    },
    changeTypes: {
      pack_size: 'Pack size',
      flavour: 'Flavour / fragrance',
      uom: 'UoM',
    },
    columns: {
      recordId: 'Record ID',
      comboName: 'Combo pack name',
      comboCode: 'Combo SKU code',
      componentCount: 'Components',
      componentDetails: 'Component details',
      dummyCode: 'Dummy code',
      name: 'Product name',
      hierarchy: 'Hierarchy',
      likeItemSku: 'Like-item SKU',
      launchDate: 'Launch date',
      oldSkuOrDummy: 'Old SKU / Dummy code',
      newSku: 'New SKU',
      effectiveDate: 'Effective date',
      historyTransfer: 'History transfer %',
      changeType: 'Change type',
      skuCode: 'SKU code',
      currentValue: 'Current',
      newValue: 'New',
      description: 'Description',
      uom: 'UoM',
      sku: 'SKU',
      lastSaleMonth: 'Last sale month',
      replacementSku: 'Replacement SKU',
      reason: 'Reason',
      status: 'Status',
      actions: 'Actions',
      customerAction: 'Action',
      customer: 'Customer',
      fromApg: 'From APG',
      toApg: 'To APG',
      baseUom: 'Current UoM',
      newBaseUom: 'New UoM',
      unitsPerCase: 'Units / case',
      kgOrLPerUnit: 'kg or L / unit',
      apg: 'APG',
      currentPrice: 'Current ₹ / case',
      newPrice: 'New ₹ / case',
      pctChange: '% change',
      validFrom: 'Valid from',
    },
    fields: {
      dummyCode: 'Dummy SKU code',
      name: 'Product name',
      category: 'Category',
      sopGroup: 'S&OP Group',
      brand: 'Brand',
      likeItemSku: 'Like-item SKU',
      launchDate: 'Launch date (Jan 2025 – Dec 2027)',
      upliftPct: 'Uplift %',
      oldSkuOrDummy: 'Old SKU or dummy code',
      newSku: 'New SKU code',
      effectiveDate: 'Effective date (Jan 2025 – Dec 2027)',
      historyTransferPct: 'History transfer %',
      notes: 'Notes (optional)',
      changeType: 'Change type',
      skuCode: 'SKU code',
      currentChangeValue: (typeLabel: string) => `Current ${typeLabel.toLowerCase()}`,
      newChangeValue: (typeLabel: string) => `New ${typeLabel.toLowerCase()}`,
      searchSkuPlaceholder: 'Search SKU by name or code…',
      selectNewOption: 'Select new option…',
      description: 'Description',
      uom: 'UoM',
      sku: 'SKU',
      lastSaleMonth: 'Last sale month (Jan 2025 – Dec 2027)',
      replacementSku: 'Replacement SKU (optional)',
      reason: 'Reason',
      customerAction: 'Customer action',
      customer: 'Customer',
      fromApg: 'From APG',
      toApg: 'To APG',
      baseUom: 'Current base UoM',
      unitsPerCase: 'Current units per case',
      kgOrLPerUnit: 'Current kg or L per unit',
      newBaseUom: 'New base UoM',
      newUnitsPerCase: 'New units per case',
      newKgOrLPerUnit: 'New kg or L per unit',
      apgOptional: 'APG (optional)',
      allApgs: 'All APGs',
      currentPricePerCase: 'Current ₹ per case',
      newPricePerCase: 'New ₹ per case',
      pctChange: '% change (calculated)',
      validFrom: 'Valid from (Jan 2025 – Dec 2027)',
    },
    drawer: {
      createTitle: (tabLabel: string) => `New ${tabLabel} record`,
      editTitle: (tabLabel: string) => `Edit ${tabLabel} record`,
      viewTitle: (tabLabel: string) => `View ${tabLabel} record`,
      duplicateTitle: (tabLabel: string) => `Duplicate ${tabLabel} record`,
      workflowLabel: 'Approval workflow',
      historyTitle: 'Change history',
      noHistory: 'No history recorded yet.',
      recordOnlyHint: 'Changes are recorded for master data governance and do not alter forecast numbers.',
      readOnlyHint:
        'This record is locked and read-only. You can duplicate it as a new Draft or send it back to Draft (if Submitted or Approved).',
      duplicateHint:
        'Prefilled from an existing record as a new Draft. Update unique codes or dates before saving.',
      deleteConfirmPrompt: 'Delete this Draft record?',
      priceChangeWarning: (pct: number) =>
        `Price change of ${pct > 0 ? '+' : ''}${pct}% exceeds ±10%. Please verify before submitting.`,
      newCustomerFromApg: 'New customer',
    },
    empty: 'No records in this category yet. Click "New record" to add one.',
    filters: {
      category: 'Category',
      brand: 'Brand',
      allCategories: 'All categories',
      allBrands: 'All brands',
      clear: 'Clear',
      clearFilters: 'Clear filters',
      filterButton: 'Filter',
      searchPlaceholder: 'Search records…',
      statusLabel: 'Status',
      allStatuses: 'All statuses',
      apgLabel: 'APG',
      allApgsOption: 'All APGs',
      unscopedApgOption: 'All APGs (global)',
      resultCount: (shown: number, total: number) =>
        shown === total
          ? `${shown} ${shown === 1 ? 'record' : 'records'}`
          : `${shown} of ${total} ${total === 1 ? 'record' : 'records'}`,
      selectedCount: (count: number) => `${count} selected`,
      customerDisabledTooltip:
        'Customer records are not linked to a product, so Category and Brand filters do not apply.',
      emptyMatch: 'No matching records',
      hiddenNewRecordNotice: 'New record is hidden by the current filters',
    },
    presets: {
      triggerLabel: 'Presets',
      allData: 'All data (no preset)',
      modified: 'Modified',
      defaultPresetAria: 'Default preset',
      menuAriaLabel: 'Master data filter presets',
      actionsForPreset: (name: string) => `Actions for ${name}`,
      updatePreset: 'Update preset',
      revert: 'Revert',
      rename: 'Rename',
      updateWithCurrent: 'Update with current filters',
      setAsDefault: 'Set as default',
      removeDefault: 'Remove default',
      delete: 'Delete',
      saveCurrent: 'Save current filters as preset…',
      saveTitle: 'Save filter preset',
      saveSubmit: 'Save preset',
      saving: 'Saving…',
      cancel: 'Cancel',
      nameLabel: 'Preset name',
      namePlaceholder: 'e.g. Beauty & Wellbeing · Dove',
      setDefaultCheckbox: 'Set as default when opening Master data',
      includedFilters: 'Included filters',
      deleteTitle: 'Delete preset',
      deleteConfirm: (name: string) =>
        `Are you sure you want to delete "${name}"? This cannot be undone.`,
      nameRequired: 'Preset name is required.',
      nameTooLong: (max: number) => `Preset name must be ${max} characters or less.`,
      nameDuplicate: (name: string) => `A preset named "${name}" already exists.`,
      saveError: 'Failed to save preset.',
      updateError: 'Failed to update preset',
      defaultError: 'Failed to update default preset',
      deleteError: 'Failed to delete preset',
      toastApplied: (name: string) => `Applied '${name}'`,
      toastDefaultApplied: (name: string) => `Applied default preset: ${name}`,
      toastCleared: 'Cleared preset filters',
      toastSaved: (name: string) => `Saved preset '${name}'`,
      toastUpdated: (name: string) => `Updated '${name}'`,
      toastRenamed: (name: string) => `Renamed preset to '${name}'`,
      toastSetDefault: (name: string) => `Set '${name}' as default`,
      toastRemovedDefault: (name: string) => `Removed default from '${name}'`,
      toastDeleted: (name: string) => `Deleted preset '${name}'`,
      emptyMatch: 'No records match the current filters.',
      hiddenNewRecordNotice:
        'The new record was created, but it is hidden by the current filters.',
    },
    toasts: {
      created: 'Master data record created.',
      updated: 'Master data record updated.',
      advanced: (status: string) => `Record moved to ${status}.`,
      sentBackToDraft: 'Record sent back to Draft.',
      deleted: 'Master data record deleted.',
      bulkImported: (count: number) =>
        `Imported ${count} ${count === 1 ? 'record' : 'records'} as Draft.`,
    },
    bulkUpload: {
      button: 'Upload',
      downloadTemplate: 'Download template (.xlsx)',
      uploadFile: 'Upload file (.xlsx)',
      drawerTitle: (tabLabel: string) => `Bulk upload · ${tabLabel}`,
      chooseAnotherFile: 'Choose another file',
      totalRows: (count: number) => `${count} ${count === 1 ? 'row' : 'rows'} parsed`,
      validCount: (count: number) => `${count} valid`,
      errorCount: (count: number) => `${count} with errors`,
      errorsTitle: 'Rows with errors',
      validTitle: 'Valid rows (will import as Draft)',
      rowCol: 'Row',
      reasonCol: 'Reason',
      summaryCol: 'Record summary',
      statusCol: 'Target status',
      draftStatus: 'Draft',
      downloadErrors: 'Download error file (.xlsx)',
      importAction: (count: number) =>
        `Import ${count} valid ${count === 1 ? 'row' : 'rows'} as Drafts`,
      importing: 'Importing…',
      noRowsError: 'The uploaded file has no data rows.',
      parseError: 'Could not read the uploaded Excel file.',
      templateDownloaded: 'Template downloaded.',
      errorFileDownloaded: 'Error file downloaded.',
      allInvalidHint: 'Fix the errors above or download the error file to correct and re-upload.',
      instructionsSheet: 'Instructions',
      templateSheet: 'Template',
    },
  },

  // ─── Snapshots ────────────────────────────────────────────────────────
  snapshot: {
    cycleCardLabel: 'Cycle',
    pickerAriaLabel: 'Select forecast cycle or snapshot',
    currentName: 'MRF 1226',
    currentOption: (label: string) => `${label} · Current`,
    optionLabel: (label: string, horizon: string, months: number) =>
      `${label} · ${horizon} · ${months} ${months === 1 ? 'month' : 'months'}`,
    bannerText: (label: string, horizon: string) =>
      `Viewing snapshot ${label} · ${horizon} · read-only`,
    backToCurrent: 'Back to current',
    viewingLockedLabel: (label: string) => `Viewing: ${label}`,
    viewingLockedTooltip: (label: string) =>
      `Locked while viewing snapshot ${label} (read-only)`,
    disabledTooltip: (label?: string) =>
      label
        ? `Disabled while viewing snapshot ${label} (read-only)`
        : 'Disabled while viewing a snapshot (read-only)',
    outsideHorizonTooltip: 'Outside snapshot horizon',
    lastActualWithCutoff: (cutoff: string) => `Last actual (${cutoff})`,
    exportReportHeaderTitle: (baseTitle: string, label: string) =>
      `${baseTitle} · ${label}`,
  },

  // ─── Demand layers ───────────────────────────────────────────────────
  demandLayers: {
    expandRow: (label: string) => `Expand ${label}`,
    collapseRow: (label: string) => `Collapse ${label}`,
    layers: {
      ml_baseline: 'ML baseline',
      innovation_repack: 'Innovation & repack',
      new_products: 'New products',
      special_pack: 'Special pack',
      mixed_brand: 'Mixed brand',
      repack: 'Repack',
      gifting: 'Gifting',
      shipper: 'Shipper',
      regular_repack: 'Regular repack',
      other_out_of_scope: 'Other out-of-scope',
      post_processing: 'Post-processing',
      planner_overrides: 'Planner overrides',
      sop_adjustment: 'S&OP adjustment',
      sop_new_product_innovation: 'New product innovation',
      sop_customer_events: 'Customer events',
      sop_price_changes: 'Price changes',
      sop_customer_inventory: 'Customer inventory',
      sop_competition: 'Competition',
      sop_advertising_media: 'Advertising & media',
      sop_weather: 'Weather',
      sop_distribution: 'Distribution',
      sop_promo: 'Promo',
      sop_delist: 'Delist',
    },
  },
} as const;
