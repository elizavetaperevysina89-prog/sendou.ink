import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { WeaponImage } from "~/components/Image";
import {
	SortableTableHeader,
	type SortState,
} from "~/components/SortableTableHeader";
import { Table } from "~/components/Table";
import { useSearchParamsTyped } from "~/modules/search-params/hooks";
import { weaponMetaSearchParams } from "../weapon-meta-search-params";
import type {
	WeaponMetaOverviewSort,
	WeaponMetaStat,
} from "../weapon-meta-types";
import { weaponMetaWeaponPage } from "../weapon-meta-urls";
import { formatPlacement, formatRate } from "../weapon-meta-utils";
import styles from "./WeaponMetaTable.module.css";

/** Sortable overview table of a slice's reliable weapons, with the active sort written to the URL. */
export function WeaponMetaTable({ weapons }: { weapons: WeaponMetaStat[] }) {
	const { t } = useTranslation(["weapon-meta", "weapons"]);
	const [params, setParams] = useSearchParamsTyped(weaponMetaSearchParams);
	const sortedWeapons = sortWeapons({
		weapons,
		sort: params.sort,
		order: params.order,
		nameOf: (weaponId) => t(`weapons:MAIN_${weaponId}`),
	});
	const sortState: SortState<WeaponMetaOverviewSort> =
		params.sort === "pickRate" && params.order === "desc"
			? null
			: { key: params.sort, dir: params.order };
	const onSortChange = (next: SortState<WeaponMetaOverviewSort>) => {
		if (!next) {
			setParams({ sort: "pickRate", order: "desc" });
			return;
		}

		setParams({ sort: next.key, order: next.dir });
	};

	return (
		<Table>
			<thead>
				<tr>
					<SortableTableHeader
						label={t("weapon-meta:overview.table.weapon")}
						sortKey="name"
						sort={sortState}
						onChange={onSortChange}
					/>
					<SortableTableHeader
						label={t("weapon-meta:overview.table.pickRate")}
						sortKey="pickRate"
						sort={sortState}
						onChange={onSortChange}
					/>
					<SortableTableHeader
						label={t("weapon-meta:overview.table.winRate")}
						sortKey="winRate"
						sort={sortState}
						onChange={onSortChange}
					/>
					<th>{t("weapon-meta:overview.table.averagePlacement")}</th>
					<th>{t("weapon-meta:overview.table.sampleSize")}</th>
					<th>{t("weapon-meta:overview.table.buildCount")}</th>
				</tr>
			</thead>
			<tbody>
				{sortedWeapons.map((weapon) => (
					<tr key={weapon.weaponId} data-testid="weapon-meta-row">
						<td>
							<Link
								to={weaponMetaWeaponPage(weapon.weaponId)}
								className={styles.weaponLink}
							>
								<WeaponImage
									weaponSplId={weapon.weaponId}
									variant="badge"
									size={28}
								/>
								<span>{t(`weapons:MAIN_${weapon.weaponId}`)}</span>
							</Link>
						</td>
						<td className={styles.numeric}>{formatRate(weapon.pickRate)}</td>
						<td className={styles.numeric}>{formatRate(weapon.winRate)}</td>
						<td className={styles.numeric}>
							{formatPlacement(weapon.averagePlacement)}
						</td>
						<td className={styles.numeric}>{weapon.sampleSize}</td>
						<td className={styles.numeric}>{weapon.buildCount}</td>
					</tr>
				))}
			</tbody>
		</Table>
	);
}

function sortWeapons({
	weapons,
	sort,
	order,
	nameOf,
}: {
	weapons: WeaponMetaStat[];
	sort: WeaponMetaOverviewSort;
	order: "asc" | "desc";
	nameOf: (weaponId: WeaponMetaStat["weaponId"]) => string;
}) {
	const direction = order === "asc" ? 1 : -1;

	return [...weapons].sort((a, b) => {
		const comparison =
			sort === "name"
				? nameOf(a.weaponId).localeCompare(nameOf(b.weaponId))
				: a[sort] - b[sort];

		return comparison * direction || a.weaponId - b.weaponId;
	});
}
