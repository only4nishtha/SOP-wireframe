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
 * Produces a realistic distribution around 1.0 (-13% to +15%) so some cells over-forecast
 * and others under-forecast, yielding non-trivial accuracy and signed bias.
 */
export function getLag1ForecastMultiplier(fuId: string, apg: string, mLabel: string): number {
  const h1 = fnv1aHash(`${fuId}__${apg}__${mLabel}__lag1`);
  const h2 = fnv1aHash(`${mLabel}__${apg}__lag1_skew`);
  // Month-level directional tilt (-0.05..+0.06) + cell-level spread (-0.09..+0.09)
  const monthTilt = ((h2 % 111) - 50) / 1000;
  const cellSpread = ((h1 % 181) - 90) / 1000;
  return Math.max(0.75, +(1 + monthTilt + cellSpread).toFixed(4));
}

export function getLag1ForecastForMonth(
  fuId: string,
  apg: string,
  mLabel: string,
  actualUnits: number
): number {
  return actualUnits * getLag1ForecastMultiplier(fuId, apg, mLabel);
}
