import { Crosshair } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SendouSection } from "~/components/elements/Section";
import { WeaponImage } from "~/components/Image";
import { weaponMetaWeaponPage } from "~/features/weapon-meta/weapon-meta-urls";
import { formatRate } from "~/features/weapon-meta/weapon-meta-utils";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import styles from "./TournamentWeaponMetaCard.module.css";

/** Top picked weapons for a tournament's format and skill bucket, each linking to its meta page. */
export function TournamentWeaponMetaCard({
	weapons,
}: {
	weapons: Array<{
		weaponId: MainWeaponId;
		pickRate: number;
		winRate: number;
	}>;
}) {
	const { t } = useTranslation(["weapon-meta", "weapons"]);

	if (weapons.length === 0) return null;

	return (
		<SendouSection
			title={t("weapon-meta:tournamentCard.title")}
			icon={Crosshair}
			className={styles.section}
		>
			<p className="text-xs text-lighter">
				{t("weapon-meta:tournamentCard.description")}
			</p>
			<ol className={styles.list} data-testid="tournament-weapon-meta-card">
				{weapons.map((weapon) => (
					<li key={weapon.weaponId} className={styles.item}>
						<Link
							to={weaponMetaWeaponPage(weapon.weaponId)}
							className={styles.weaponLink}
						>
							<WeaponImage
								weaponSplId={weapon.weaponId}
								variant="badge"
								size={28}
							/>
							<span className="truncate">
								{t(`weapons:MAIN_${weapon.weaponId}`)}
							</span>
						</Link>
						<span className={styles.value}>{formatRate(weapon.pickRate)}</span>
						<span className={styles.value}>{formatRate(weapon.winRate)}</span>
					</li>
				))}
			</ol>
		</SendouSection>
	);
}
