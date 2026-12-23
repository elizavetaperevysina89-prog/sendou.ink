/** Formats a 0-1 rate as a percentage with at most one decimal. */
export function formatRate(rate: number) {
	return `${Math.round(rate * 1000) / 10}%`;
}

/** Formats a normalized placement value, or an empty marker when unknown. */
export function formatPlacement(value: number | null) {
	return value === null ? "–" : value.toFixed(2);
}

/** Formats a tier distribution as `TIER: count` pairs, or an empty marker when empty. */
export function formatTierDistribution(
	tierDistribution: Partial<Record<string, number>>,
) {
	const entries = Object.entries(tierDistribution).filter(
		([, count]) => (count ?? 0) > 0,
	);
	if (entries.length === 0) return "–";

	return entries.map(([tier, count]) => `${tier} ${count}`).join(", ");
}
