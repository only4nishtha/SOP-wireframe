/**
 * Deterministic lag-1 forecast seeding & forecast health helpers shared by
 * backend and frontend.
 */

function fnv1aHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic lag-1 forecast multiplier per (fuId x apg x month) for actualized months.
 * Produces ~65-75% monthly accuracy and YTD bias within +/-10%, with both over- and under-forecast months.
 */
export function getLag1ForecastMultiplier(fuId: string, apg: string, mLabel: string): number {
  const h1 = fnv1aHash(`${fuId}__${apg}__${mLabel}__lag1`);
  const h2 = fnv1aHash(`${mLabel}__lag1_month_tilt`);
  // Month-level directional tilt (-0.09..-0.04 or +0.04..+0.09) so months alternate over/under
  const monthSign = (h2 & 1) === 0 ? 1 : -1;
  const monthTilt = monthSign * (0.04 + ((h2 >>> 1) % 51) / 1000);
  // Cell-level spread (±0.20..±0.42) yielding ~65-75% aggregate monthly accuracy
  const cellSign = (h1 & 1) === 0 ? 1 : -1;
  const cellMag = 0.20 + ((h1 >>> 1) % 221) / 1000;
  return Math.max(0.25, +(1 + monthTilt + cellSign * cellMag).toFixed(4));
}

export function getLag1ForecastForMonth(
  fuId: string,
  apg: string,
  mLabel: string,
  actualUnits: number
): number {
  return actualUnits * getLag1ForecastMultiplier(fuId, apg, mLabel);
}
