import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { LineChart } from "~/components/LineChart";
import { capTrendSeries, normalizeTrendPoints } from "../core/TrendSeries";
import type { WeaponMetaTrendPoint } from "../weapon-meta-types";
import { formatRate } from "../weapon-meta-utils";
import styles from "./WeaponTrendChart.module.css";

export interface WeaponTrendChartSeries {
	label: string;
	points: WeaponMetaTrendPoint[];
}

/** Line chart of one or more weapons' meta metric over time, with a visible dot for a single point. */
export function WeaponTrendChart({
	series,
	metric,
	ariaLabel,
	className,
}: {
	series: WeaponTrendChartSeries[];
	metric: "pickRate" | "winRate";
	ariaLabel: string;
	className?: string;
}) {
	const { t } = useTranslation(["weapon-meta"]);
	const chartSeries = capTrendSeries(series)
		.map((oneSeries) => ({
			label: oneSeries.label,
			points: normalizeTrendPoints(oneSeries.points),
		}))
		.filter((oneSeries) => oneSeries.points.length > 0)
		.map((oneSeries) => ({
			label: oneSeries.label,
			points: oneSeries.points.map((point) => ({
				x: point.snapshotAt * 1000,
				y: point[metric],
			})),
		}));

	if (chartSeries.length === 0) {
		return (
			<div className={clsx(styles.noData, "text-xs text-lighter")}>
				{t("weapon-meta:chart.noData")}
			</div>
		);
	}

	return (
		<LineChart
			series={chartSeries}
			xAxis={{ type: "date" }}
			formatValue={formatRate}
			area={chartSeries.length === 1}
			showPeak={chartSeries.length === 1}
			interactive
			className={className}
			ariaLabel={ariaLabel}
		/>
	);
}
