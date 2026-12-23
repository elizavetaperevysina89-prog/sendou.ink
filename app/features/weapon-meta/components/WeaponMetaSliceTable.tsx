import { useTranslation } from "react-i18next";
import { ModeImage } from "~/components/Image";
import { Table } from "~/components/Table";
import type { WeaponMetaSnapshotRow } from "../weapon-meta-types";
import {
	formatPlacement,
	formatRate,
	formatTierDistribution,
} from "../weapon-meta-utils";
import styles from "./WeaponMetaSliceTable.module.css";

type SliceRow = WeaponMetaSnapshotRow & { belowThreshold: boolean };

/** Stats table of a weapon's rows along one dimension, keeping low-sample rows visible and marked. */
export function WeaponMetaSliceTable({
	rows,
	dimension,
}: {
	rows: SliceRow[];
	dimension: "mode" | "skill";
}) {
	const { t } = useTranslation(["weapon-meta", "common"]);

	return (
		<Table>
			<thead>
				<tr>
					<th>
						{dimension === "mode"
							? t("weapon-meta:detail.table.mode")
							: t("weapon-meta:detail.table.skill")}
					</th>
					<th>{t("weapon-meta:overview.table.pickRate")}</th>
					<th>{t("weapon-meta:overview.table.winRate")}</th>
					<th>{t("weapon-meta:overview.table.averagePlacement")}</th>
					<th>{t("weapon-meta:overview.table.sampleSize")}</th>
					<th>{t("weapon-meta:detail.table.tierDistribution")}</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr
						key={`${row.mode}-${row.skill}`}
						data-testid="weapon-meta-slice-row"
					>
						<td>
							<span className={styles.sliceLabel}>
								{dimension === "mode" && row.mode !== "ALL" ? (
									<ModeImage mode={row.mode} size={16} />
								) : null}
								{dimension === "mode"
									? row.mode === "ALL"
										? t("weapon-meta:mode.ALL")
										: t(`common:modes.short.${row.mode}`)
									: t(`weapon-meta:skill.${row.skill}`)}
							</span>
						</td>
						<td className={styles.numeric}>{formatRate(row.pickRate)}</td>
						<td className={styles.numeric}>{formatRate(row.winRate)}</td>
						<td className={styles.numeric}>
							{formatPlacement(row.averagePlacement)}
						</td>
						<td className={styles.numeric}>
							{row.sampleSize}
							{row.belowThreshold ? (
								<span
									className={styles.lowSample}
									data-testid="low-sample-marker"
								>
									{t("weapon-meta:detail.lowSample")}
								</span>
							) : null}
						</td>
						<td className={styles.numeric}>
							{formatTierDistribution(row.tierDistribution)}
						</td>
					</tr>
				))}
			</tbody>
		</Table>
	);
}
