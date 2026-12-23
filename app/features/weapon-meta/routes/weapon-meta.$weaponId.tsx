import { ChartColumn, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { BackLink } from "~/components/BackLink";
import { EmptyState } from "~/components/EmptyState";
import { LinkButton } from "~/components/elements/Button";
import { SendouSection } from "~/components/elements/Section";
import { WeaponImage } from "~/components/Image";
import { Main } from "~/components/Main";
import { PageHeader } from "~/components/PageHeader";
import { PopularBuildCard } from "~/features/build-stats/components/PopularBuildCard";
import { useSearchParamsTyped } from "~/modules/search-params/hooks";
import { metaTags, type SerializeFrom } from "~/utils/remix";
import type { SendouRouteHandle } from "~/utils/remix.server";
import {
	navIconUrl,
	outlinedMainWeaponImageUrl,
	weaponBuildPage,
} from "~/utils/urls";
import { WeaponMetaFilters } from "../components/WeaponMetaFilters";
import { WeaponMetaSliceTable } from "../components/WeaponMetaSliceTable";
import { WeaponTrendChart } from "../components/WeaponTrendChart";
import { loader } from "../loaders/weapon-meta.$weaponId.server";
import { weaponMetaDetailSearchParams } from "../weapon-meta-search-params";
import { weaponMetaPage, weaponMetaWeaponPage } from "../weapon-meta-urls";
import styles from "./weapon-meta.$weaponId.module.css";

export { loader };

export const shouldRevalidate = weaponMetaDetailSearchParams.shouldRevalidate;

export const meta: MetaFunction<typeof loader> = (args) => {
	return metaTags({
		title: "Weapon meta",
		ogTitle: "Splatoon 3 weapon meta",
		description:
			"Pick rate, win rate, trends and popular builds for a Splatoon 3 weapon.",
		location: args.location,
	});
};

export const handle: SendouRouteHandle = {
	i18n: ["weapon-meta"],
	breadcrumb: ({ match }) => {
		const data = match.loaderData as SerializeFrom<typeof loader> | undefined;

		if (!data) return [];

		return [
			{
				imgPath: navIconUrl("builds"),
				href: weaponMetaPage(),
				type: "IMAGE",
			},
			{
				imgPath: outlinedMainWeaponImageUrl(data.weaponId),
				href: weaponMetaWeaponPage(data.weaponId),
				type: "IMAGE",
			},
		];
	},
};

export default function WeaponMetaWeaponPage() {
	const { t } = useTranslation(["weapon-meta", "weapons"]);
	const data = useLoaderData<typeof loader>();
	const [params, setParams] = useSearchParamsTyped(
		weaponMetaDetailSearchParams,
	);
	const weaponName = t(`weapons:MAIN_${data.weaponId}`);
	const modeRows = data.slices.filter((row) => row.skill === params.skill);
	const skillRows = data.slices.filter((row) => row.mode === params.mode);
	const hasStats = data.slices.length > 0;
	const mostPopularPlayersCount = data.popular.builds[0]?.playersCount ?? 0;

	return (
		<Main bigger className="stack lg">
			<PageHeader
				image={
					<WeaponImage weaponSplId={data.weaponId} variant="badge" size={64} />
				}
				title={weaponName}
				back={
					<BackLink to={weaponMetaPage()}>
						{t("weapon-meta:detail.back")}
					</BackLink>
				}
			/>
			<WeaponMetaFilters
				values={{
					mode: params.mode,
					timeframe: params.timeframe,
					format: params.format,
					skill: params.skill,
				}}
				onChange={(updates) => setParams(updates)}
			/>
			{hasStats ? (
				<div className="stack md-plus">
					<SendouSection
						title={t("weapon-meta:detail.statsByMode")}
						icon={ChartColumn}
					>
						{modeRows.length > 0 ? (
							<WeaponMetaSliceTable rows={modeRows} dimension="mode" />
						) : (
							<div className="text-xs text-lighter">
								{t("weapon-meta:detail.noData")}
							</div>
						)}
					</SendouSection>
					<SendouSection
						title={t("weapon-meta:detail.statsBySkill")}
						icon={ChartColumn}
					>
						{skillRows.length > 0 ? (
							<WeaponMetaSliceTable rows={skillRows} dimension="skill" />
						) : (
							<div className="text-xs text-lighter">
								{t("weapon-meta:detail.noData")}
							</div>
						)}
					</SendouSection>
				</div>
			) : (
				<EmptyState navItem="builds">
					{t("weapon-meta:detail.noData")}
				</EmptyState>
			)}
			<div className="stack md-plus">
				<SendouSection
					title={t("weapon-meta:detail.pickRateTrend")}
					icon={ChartColumn}
				>
					<WeaponTrendChart
						series={[{ label: weaponName, points: data.trends }]}
						metric="pickRate"
						ariaLabel={t("weapon-meta:detail.pickRateTrend")}
					/>
				</SendouSection>
				<SendouSection
					title={t("weapon-meta:detail.winRateTrend")}
					icon={ChartColumn}
				>
					<WeaponTrendChart
						series={[{ label: weaponName, points: data.trends }]}
						metric="winRate"
						ariaLabel={t("weapon-meta:detail.winRateTrend")}
					/>
				</SendouSection>
			</div>
			<SendouSection title={t("weapon-meta:detail.popularBuilds")} icon={Star}>
				{data.popular.builds.length === 0 ? (
					<EmptyState
						navItem="builds"
						action={
							<LinkButton to={weaponBuildPage(data.slug)}>
								{t("weapon-meta:detail.viewBuilds")}
							</LinkButton>
						}
					>
						{t("weapon-meta:detail.noPopularBuilds")}
					</EmptyState>
				) : (
					<ol className={styles.builds}>
						{data.popular.builds.map((build) => (
							<PopularBuildCard
								key={build.id}
								build={build}
								mostPopularPlayersCount={mostPopularPlayersCount}
								weaponId={data.weaponId}
								slug={data.slug}
							/>
						))}
					</ol>
				)}
			</SendouSection>
		</Main>
	);
}
