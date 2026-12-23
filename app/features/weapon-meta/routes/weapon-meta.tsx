import { ChartColumn } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { EmptyState } from "~/components/EmptyState";
import { SendouSection } from "~/components/elements/Section";
import { Main } from "~/components/Main";
import { PageHeader } from "~/components/PageHeader";
import { useSearchParamsTyped } from "~/modules/search-params/hooks";
import { metaTags } from "~/utils/remix";
import type { SendouRouteHandle } from "~/utils/remix.server";
import { navIconUrl } from "~/utils/urls";
import { WeaponMetaFilters } from "../components/WeaponMetaFilters";
import { WeaponMetaTable } from "../components/WeaponMetaTable";
import { WeaponTrendChart } from "../components/WeaponTrendChart";
import { loader } from "../loaders/weapon-meta.server";
import { weaponMetaSearchParams } from "../weapon-meta-search-params";
import { WEAPON_META_PAGE } from "../weapon-meta-urls";

export { loader };

export const shouldRevalidate = weaponMetaSearchParams.shouldRevalidate;

export const meta: MetaFunction<typeof loader> = (args) => {
	return metaTags({
		title: "Weapon meta",
		ogTitle: "Splatoon 3 weapon meta",
		description:
			"Pick rates, win rates and trends for Splatoon 3 weapons from SendouQ and tournament matches.",
		location: args.location,
	});
};

export const handle: SendouRouteHandle = {
	i18n: ["weapon-meta"],
	breadcrumb: () => ({
		imgPath: navIconUrl("builds"),
		href: WEAPON_META_PAGE,
		type: "IMAGE",
	}),
};

export default function WeaponMetaPage() {
	const { t } = useTranslation(["weapon-meta", "weapons"]);
	const data = useLoaderData<typeof loader>();
	const [params, setParams] = useSearchParamsTyped(weaponMetaSearchParams);

	return (
		<Main bigger className="stack lg">
			<PageHeader
				title={t("weapon-meta:page.title")}
				subtitle={t("weapon-meta:page.description")}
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
			{data.weapons.length === 0 ? (
				<EmptyState navItem="builds">
					{t("weapon-meta:overview.noData")}
				</EmptyState>
			) : (
				<>
					<WeaponMetaTable weapons={data.weapons} />
					<SendouSection
						title={t("weapon-meta:overview.trends")}
						icon={ChartColumn}
					>
						<WeaponTrendChart
							series={data.trends.map((trend) => ({
								label: t(`weapons:MAIN_${trend.weaponId}`),
								points: trend.points,
							}))}
							metric="pickRate"
							ariaLabel={t("weapon-meta:overview.trends")}
						/>
					</SendouSection>
				</>
			)}
		</Main>
	);
}
