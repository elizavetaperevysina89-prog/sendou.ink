import type { Transaction } from "kysely";
import { sql } from "kysely";
import * as R from "remeda";
import { db } from "~/db/sql";
import type { DB } from "~/db/tables";
import type { TierName } from "~/features/mmr/mmr-constants";
import { rankedModesShort } from "~/modules/in-game-lists/modes";
import type {
	MainWeaponId,
	RankedModeShort,
} from "~/modules/in-game-lists/types";
import { englishWeaponName } from "~/utils/english-weapon-names";
import type { TimeframeWindow } from "./core/TrendWindows";
import { MIN_SAMPLE_SIZE } from "./weapon-meta-constants";
import type {
	SendouQSourceRow,
	TournamentSourceRow,
	WeaponMetaFormat,
	WeaponMetaMode,
	WeaponMetaOverviewSort,
	WeaponMetaSkill,
	WeaponMetaSnapshotRow,
	WeaponMetaStat,
	WeaponMetaTimeframe,
	WeaponMetaTrendPoint,
} from "./weapon-meta-types";

const INSERT_CHUNK_SIZE = 500;

const SNAPSHOT_COLUMNS = [
	"WeaponMetaStats.weaponId",
	"WeaponMetaStats.mode",
	"WeaponMetaStats.timeframe",
	"WeaponMetaStats.format",
	"WeaponMetaStats.skill",
	"WeaponMetaStats.pickRate",
	"WeaponMetaStats.winRate",
	"WeaponMetaStats.averagePlacement",
	"WeaponMetaStats.sampleSize",
	"WeaponMetaStats.tierDistribution",
	"WeaponMetaStats.buildCount",
] as const;

const STAT_COLUMNS = [
	"WeaponMetaStats.weaponId",
	"WeaponMetaStats.pickRate",
	"WeaponMetaStats.winRate",
	"WeaponMetaStats.averagePlacement",
	"WeaponMetaStats.sampleSize",
	"WeaponMetaStats.tierDistribution",
	"WeaponMetaStats.buildCount",
] as const;

export async function findLatestSnapshotAt(): Promise<number | null> {
	const row = await db
		.selectFrom("WeaponMetaStats")
		.select(({ fn }) =>
			fn.max<number>("WeaponMetaStats.snapshotAt").as("snapshotAt"),
		)
		.executeTakeFirst();

	return row?.snapshotAt ?? null;
}

export async function findOverview({
	mode,
	timeframe,
	format,
	skill,
	sort,
	snapshotAt,
}: {
	mode: WeaponMetaMode;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	sort: WeaponMetaOverviewSort;
	snapshotAt: number;
}): Promise<WeaponMetaStat[]> {
	const rows = await db
		.selectFrom("WeaponMetaStats")
		.select([...STAT_COLUMNS])
		.where("WeaponMetaStats.snapshotAt", "=", snapshotAt)
		.where("WeaponMetaStats.timeframe", "=", timeframe)
		.where("WeaponMetaStats.mode", "=", mode)
		.where("WeaponMetaStats.format", "=", format)
		.where("WeaponMetaStats.skill", "=", skill)
		.where("WeaponMetaStats.sampleSize", ">=", MIN_SAMPLE_SIZE)
		.execute();

	return sortOverview(rows, sort);
}

export async function findWeaponStat({
	weaponId,
	mode,
	timeframe,
	format,
	skill,
	snapshotAt,
}: {
	weaponId: MainWeaponId;
	mode: WeaponMetaMode;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	snapshotAt: number;
}): Promise<WeaponMetaStat | null> {
	const row = await db
		.selectFrom("WeaponMetaStats")
		.select([...STAT_COLUMNS])
		.where("WeaponMetaStats.snapshotAt", "=", snapshotAt)
		.where("WeaponMetaStats.timeframe", "=", timeframe)
		.where("WeaponMetaStats.mode", "=", mode)
		.where("WeaponMetaStats.format", "=", format)
		.where("WeaponMetaStats.skill", "=", skill)
		.where("WeaponMetaStats.weaponId", "=", weaponId)
		.executeTakeFirst();

	return row ?? null;
}

export async function findWeaponSlices({
	weaponId,
	timeframe,
	format,
}: {
	weaponId: MainWeaponId;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
}): Promise<WeaponMetaSnapshotRow[]> {
	const snapshotAt = await findLatestSnapshotAt();
	if (snapshotAt === null) return [];

	const rows = await db
		.selectFrom("WeaponMetaStats")
		.select([...SNAPSHOT_COLUMNS])
		.where("WeaponMetaStats.snapshotAt", "=", snapshotAt)
		.where("WeaponMetaStats.weaponId", "=", weaponId)
		.where("WeaponMetaStats.timeframe", "=", timeframe)
		.where("WeaponMetaStats.format", "=", format)
		.orderBy("WeaponMetaStats.mode", "asc")
		.orderBy("WeaponMetaStats.skill", "asc")
		.execute();

	return rows;
}

export async function findTrends({
	weaponId,
	mode,
	timeframe,
	format,
	skill,
	window,
}: {
	weaponId: MainWeaponId;
	mode: WeaponMetaMode;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	window: TimeframeWindow;
}): Promise<WeaponMetaTrendPoint[]> {
	return db
		.selectFrom("WeaponMetaStats")
		.select([
			"WeaponMetaStats.snapshotAt",
			"WeaponMetaStats.pickRate",
			"WeaponMetaStats.winRate",
			"WeaponMetaStats.averagePlacement",
			"WeaponMetaStats.sampleSize",
		])
		.where("WeaponMetaStats.weaponId", "=", weaponId)
		.where("WeaponMetaStats.mode", "=", mode)
		.where("WeaponMetaStats.timeframe", "=", timeframe)
		.where("WeaponMetaStats.format", "=", format)
		.where("WeaponMetaStats.skill", "=", skill)
		.where("WeaponMetaStats.sampleSize", ">=", MIN_SAMPLE_SIZE)
		.where("WeaponMetaStats.snapshotAt", ">=", window.startsAt)
		.$if(window.endsInclusive, (qb) =>
			qb.where("WeaponMetaStats.snapshotAt", "<=", window.endsAt),
		)
		.$if(!window.endsInclusive, (qb) =>
			qb.where("WeaponMetaStats.snapshotAt", "<", window.endsAt),
		)
		.orderBy("WeaponMetaStats.snapshotAt", "asc")
		.execute();
}

export async function findFormatSlices({
	timeframe,
}: {
	timeframe: WeaponMetaTimeframe;
}): Promise<WeaponMetaSnapshotRow[]> {
	const snapshotAt = await findLatestSnapshotAt();
	if (snapshotAt === null) return [];

	return db
		.selectFrom("WeaponMetaStats")
		.select([...SNAPSHOT_COLUMNS])
		.where("WeaponMetaStats.snapshotAt", "=", snapshotAt)
		.where("WeaponMetaStats.timeframe", "=", timeframe)
		.where("WeaponMetaStats.mode", "=", "ALL")
		.where("WeaponMetaStats.sampleSize", ">=", MIN_SAMPLE_SIZE)
		.orderBy("WeaponMetaStats.format", "asc")
		.orderBy("WeaponMetaStats.skill", "asc")
		.orderBy("WeaponMetaStats.weaponId", "asc")
		.execute();
}

export async function findUpcomingTournaments({
	from,
	to,
}: {
	from: number;
	to: number;
}) {
	return db
		.selectFrom("Tournament")
		.innerJoin("CalendarEvent", "CalendarEvent.tournamentId", "Tournament.id")
		.innerJoin(
			"CalendarEventDate",
			"CalendarEventDate.eventId",
			"CalendarEvent.id",
		)
		.select([
			"Tournament.id",
			"CalendarEvent.name",
			"CalendarEvent.organizationId",
			"CalendarEventDate.startsAt",
			"Tournament.tier",
			"Tournament.settings",
		])
		.where("Tournament.isFinalized", "=", 0)
		.where(
			sql<number>`coalesce(json_extract("Tournament"."settings", '$.isTest'), 0)`,
			"=",
			0,
		)
		.where("CalendarEventDate.startsAt", ">", from)
		.where("CalendarEventDate.startsAt", "<=", to)
		.orderBy("CalendarEventDate.startsAt", "asc")
		.execute();
}

export async function aggregateSendouQPicks(
	window: TimeframeWindow,
): Promise<SendouQSourceRow[]> {
	return db
		.selectFrom("ReportedWeapon")
		.innerJoin("GroupMatch", "GroupMatch.id", "ReportedWeapon.groupMatchId")
		.innerJoin("GroupMatchMap", (join) =>
			join
				.onRef("GroupMatchMap.matchId", "=", "GroupMatch.id")
				.onRef("GroupMatchMap.index", "=", "ReportedWeapon.mapIndex"),
		)
		.innerJoin("GroupMember", (join) =>
			join
				.onRef("GroupMember.userId", "=", "ReportedWeapon.userId")
				.on((eb) =>
					eb.or([
						eb("GroupMember.groupId", "=", eb.ref("GroupMatch.alphaGroupId")),
						eb("GroupMember.groupId", "=", eb.ref("GroupMatch.bravoGroupId")),
					]),
				)
				.onRef("GroupMember.createdAt", "<=", "GroupMatch.createdAt"),
		)
		.innerJoin("Group", "Group.id", "GroupMember.groupId")
		.select((eb) => [
			"ReportedWeapon.weaponSplId",
			"GroupMatchMap.mode",
			"Group.tierName",
			eb.fn.countAll<number>().as("picks"),
			sql<number>`sum(case when ${eb.ref("GroupMatchMap.winnerGroupId")} = ${eb.ref("GroupMember.groupId")} then 1 else 0 end)`.as(
				"wins",
			),
		])
		.where("ReportedWeapon.groupMatchId", "is not", null)
		.where("ReportedWeapon.ingestedMatchId", "is", null)
		.where("GroupMatchMap.winnerGroupId", "is not", null)
		.where("GroupMatch.confirmedAt", "is not", null)
		.where("GroupMatchMap.mode", "in", rankedModesShort)
		.where("GroupMatch.createdAt", ">=", window.startsAt)
		.$if(window.endsInclusive, (qb) =>
			qb.where("GroupMatch.createdAt", "<=", window.endsAt),
		)
		.$if(!window.endsInclusive, (qb) =>
			qb.where("GroupMatch.createdAt", "<", window.endsAt),
		)
		.groupBy([
			"ReportedWeapon.weaponSplId",
			"GroupMatchMap.mode",
			"Group.tierName",
		])
		.$narrowType<{ mode: RankedModeShort; tierName: TierName | null }>()
		.execute();
}

export async function aggregateTournamentPicks(
	window: TimeframeWindow,
): Promise<TournamentSourceRow[]> {
	return db
		.selectFrom("ReportedWeapon")
		.innerJoin("TournamentMatchGameResult", (join) =>
			join
				.onRef(
					"TournamentMatchGameResult.matchId",
					"=",
					"ReportedWeapon.tournamentMatchId",
				)
				.on((eb) =>
					eb(
						eb(eb.ref("TournamentMatchGameResult.number"), "-", 1),
						"=",
						eb.ref("ReportedWeapon.mapIndex"),
					),
				),
		)
		.innerJoin("TournamentMatchGameResultParticipant", (join) =>
			join
				.onRef(
					"TournamentMatchGameResultParticipant.matchGameResultId",
					"=",
					"TournamentMatchGameResult.id",
				)
				.onRef(
					"TournamentMatchGameResultParticipant.userId",
					"=",
					"ReportedWeapon.userId",
				)
				.on(
					"TournamentMatchGameResultParticipant.tournamentTeamId",
					"is not",
					null,
				),
		)
		.innerJoin(
			"TournamentMatch",
			"TournamentMatch.id",
			"ReportedWeapon.tournamentMatchId",
		)
		.innerJoin(
			"TournamentStage",
			"TournamentStage.id",
			"TournamentMatch.stageId",
		)
		.innerJoin("Tournament", "Tournament.id", "TournamentStage.tournamentId")
		.leftJoin("TournamentResult", (join) =>
			join
				.onRef("TournamentResult.tournamentId", "=", "Tournament.id")
				.onRef("TournamentResult.userId", "=", "ReportedWeapon.userId"),
		)
		.select((eb) => [
			"ReportedWeapon.weaponSplId",
			"TournamentMatchGameResult.mode",
			"Tournament.tier",
			sql<number>`coalesce(json_extract(${eb.ref("Tournament.settings")}, '$.minMembersPerTeam'), 4)`.as(
				"teamSize",
			),
			eb.fn.countAll<number>().as("picks"),
			sql<number>`sum(case when ${eb.ref("TournamentMatchGameResult.winnerTeamId")} = ${eb.ref("TournamentMatchGameResultParticipant.tournamentTeamId")} then 1 else 0 end)`.as(
				"wins",
			),
			sql<number>`sum(case when ${eb.ref("TournamentResult.placement")} is not null and ${eb.ref("TournamentResult.participantCount")} > 0 then cast(${eb.ref("TournamentResult.placement")} as real) / ${eb.ref("TournamentResult.participantCount")} else 0 end)`.as(
				"placementSum",
			),
			sql<number>`count(case when ${eb.ref("TournamentResult.placement")} is not null and ${eb.ref("TournamentResult.participantCount")} > 0 then 1 end)`.as(
				"placementCount",
			),
		])
		.where("ReportedWeapon.tournamentMatchId", "is not", null)
		.where("ReportedWeapon.ingestedMatchId", "is", null)
		.where("Tournament.isFinalized", "=", 1)
		.where(
			sql<number>`coalesce(json_extract("Tournament"."settings", '$.isTest'), 0)`,
			"=",
			0,
		)
		.where("TournamentMatchGameResult.winnerTeamId", "is not", null)
		.where("TournamentMatchGameResult.mode", "in", rankedModesShort)
		.where("ReportedWeapon.createdAt", ">=", window.startsAt)
		.$if(window.endsInclusive, (qb) =>
			qb.where("ReportedWeapon.createdAt", "<=", window.endsAt),
		)
		.$if(!window.endsInclusive, (qb) =>
			qb.where("ReportedWeapon.createdAt", "<", window.endsAt),
		)
		.groupBy([
			"ReportedWeapon.weaponSplId",
			"TournamentMatchGameResult.mode",
			"Tournament.tier",
			sql<number>`coalesce(json_extract("Tournament"."settings", '$.minMembersPerTeam'), 4)`,
		])
		.$narrowType<{ mode: RankedModeShort; teamSize: number }>()
		.execute();
}

/** Inserts already serialized snapshot rows, optionally inside a transaction.
 * @internal
 */
export async function insertRows(
	rows: Array<WeaponMetaSnapshotRow & { snapshotAt: number }>,
	trx?: Transaction<DB>,
) {
	if (rows.length === 0) return;

	await (trx ?? db)
		.insertInto("WeaponMetaStats")
		.values(rows.map(serializeRow))
		.execute();
}

export async function replaceSnapshot({
	snapshotAt,
	rows,
}: {
	snapshotAt: number;
	rows: WeaponMetaSnapshotRow[];
}) {
	await db.transaction().execute(async (trx) => {
		await trx
			.deleteFrom("WeaponMetaStats")
			.where("snapshotAt", "=", snapshotAt)
			.execute();

		for (const chunk of R.chunk(rows, INSERT_CHUNK_SIZE)) {
			await insertRows(
				chunk.map((row) => ({ ...row, snapshotAt })),
				trx,
			);
		}
	});
}

export async function deleteSnapshotsBefore(timestamp: number) {
	await db
		.deleteFrom("WeaponMetaStats")
		.where("snapshotAt", "<", timestamp)
		.execute();
}

function sortOverview(rows: WeaponMetaStat[], sort: WeaponMetaOverviewSort) {
	return [...rows].sort((a, b) => {
		if (sort === "name") {
			return englishWeaponName({ type: "MAIN", id: a.weaponId }).localeCompare(
				englishWeaponName({ type: "MAIN", id: b.weaponId }),
			);
		}

		return b[sort] - a[sort] || a.weaponId - b.weaponId;
	});
}

function serializeRow(row: WeaponMetaSnapshotRow & { snapshotAt: number }) {
	return {
		snapshotAt: row.snapshotAt,
		weaponId: row.weaponId,
		mode: row.mode,
		timeframe: row.timeframe,
		format: row.format,
		skill: row.skill,
		pickRate: row.pickRate,
		winRate: row.winRate,
		averagePlacement: row.averagePlacement,
		sampleSize: row.sampleSize,
		tierDistribution: JSON.stringify(row.tierDistribution),
		buildCount: row.buildCount,
	};
}
