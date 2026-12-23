import { add, startOfWeek, sub } from "date-fns";
import type { LoaderFunctionArgs } from "react-router";
import * as R from "remeda";
import * as v from "valibot";
import type { UserPreferences } from "~/db/tables-json";
import { getUser } from "~/features/auth/core/user.server";
import { DAYS_SHOWN_AT_A_TIME } from "~/features/calendar/calendar-constants";
import { calendarFiltersSearchParamsSchema } from "~/features/calendar/calendar-schemas";
import { calendarSearchParams } from "~/features/calendar/calendar-search-params";
import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import { getTentativeTier } from "~/features/tournament-organization/core/tentativeTiers.server";
import { buildUpcomingMeta } from "~/features/weapon-meta/core/UpcomingMeta";
import { findFormatMetaSlices } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import * as WeaponMetaRepository from "~/features/weapon-meta/WeaponMetaRepository.server";
import { UPCOMING_META_HORIZON_DAYS } from "~/features/weapon-meta/weapon-meta-constants";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import type { SerializeFrom } from "~/utils/remix";
import { tournamentPage } from "~/utils/urls";
import * as CalendarRepository from "../CalendarRepository.server";
import * as CalendarEvent from "../core/CalendarEvent";

const SECONDS_PER_DAY = 86_400;

export type CalendarLoaderData = SerializeFrom<typeof loader>;

export const loader = async (args: LoaderFunctionArgs) => {
	const user = getUser();
	const { day, month, year } = calendarSearchParams.parse(args.request);

	const dateViewed =
		typeof day === "number" &&
		typeof month === "number" &&
		typeof year === "number"
			? { day, month, year }
			: undefined;

	const date = dateViewed
		? new Date(
				Date.UTC(dateViewed.year, dateViewed.month, dateViewed.day),
			).getTime()
		: Date.now();

	const weekStart = startOfWeek(new Date(date), { weekStartsOn: 1 });
	const events = await CalendarRepository.findAllBetweenTwoTimestamps({
		// the client resolves the default week from its own clock, which around the week boundary
		// can be a full week off the server's, so fetch wide enough for every timezone's current week
		startTime: sub(weekStart, { days: DAYS_SHOWN_AT_A_TIME + 1 }),
		endTime: add(weekStart, { days: DAYS_SHOWN_AT_A_TIME * 2 + 1 }),
	});

	const filters = resolveFilters(args.request, user?.preferences);
	const filtered = CalendarEvent.applyFilters(events, filters);

	const canSaveAsDefault =
		user !== undefined &&
		!R.isDeepEqual(
			filters,
			user.preferences?.defaultCalendarFilters
				? v.parse(
						calendarFiltersSearchParamsSchema,
						user.preferences.defaultCalendarFilters,
					)
				: CalendarEvent.defaultFilters(),
		);

	return {
		eventTimes: filtered,
		dateViewed,
		filters,
		canSaveAsDefault,
		upcomingWeaponMeta: await upcomingWeaponMeta(),
	};
};

async function upcomingWeaponMeta() {
	const now = dateToDatabaseTimestamp(new Date());
	const tournaments = await WeaponMetaRepository.findUpcomingTournaments({
		from: now,
		to: now + UPCOMING_META_HORIZON_DAYS * SECONDS_PER_DAY,
	});
	const metaSlices = await findFormatMetaSlices();
	const upcoming = buildUpcomingMeta({
		now,
		tournaments: tournaments.map((row) => ({
			tournamentId: row.id,
			name: row.name,
			startsAt: row.startsAt,
			tier: row.tier,
			tentativeTier:
				row.tier === null && row.organizationId !== null
					? (getTentativeTier(
							row.organizationId,
							row.name,
						) as TournamentTierNumber | null)
					: null,
			teamSize: row.settings.minMembersPerTeam,
		})),
		metaSlices,
	});

	return upcoming.map((entry) => ({
		...entry,
		url: tournamentPage(entry.tournamentId),
	}));
}

function resolveFilters(
	request: Request,
	preferences?: UserPreferences | null,
) {
	const searchParams = calendarSearchParams.parse(request);
	const parsed = R.pick(searchParams, [...CalendarEvent.FILTERS_KEYS]);

	// the user cleared or edited the filters, so the URL is the whole truth even when empty
	if (!searchParams.useDefaults) {
		return parsed;
	}

	if (!CalendarEvent.isDefaultFilters(parsed)) {
		return parsed;
	}

	if (preferences?.defaultCalendarFilters) {
		// make sure the saved values still match current reality
		const parsedDefault = v.parse(
			calendarFiltersSearchParamsSchema,
			preferences.defaultCalendarFilters,
		);

		return parsedDefault;
	}

	return CalendarEvent.defaultFilters();
}
