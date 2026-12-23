import { type Kysely, sql } from "kysely";

/** Daily weapon meta snapshots aggregated from SendouQ, finalized tournaments and public builds. */
export async function up(db: Kysely<any>): Promise<void> {
	await db.transaction().execute(async (trx) => {
		await trx.schema
			.createTable("WeaponMetaStats")
			.addColumn("id", "integer", (col) => col.primaryKey().autoIncrement())
			.addColumn("snapshotAt", "integer", (col) => col.notNull())
			.addColumn("weaponId", "integer", (col) => col.notNull())
			.addColumn("mode", "text", (col) => col.notNull())
			.addColumn("timeframe", "text", (col) => col.notNull())
			.addColumn("format", "text", (col) => col.notNull())
			.addColumn("skill", "text", (col) => col.notNull())
			.addColumn("pickRate", "real", (col) => col.notNull())
			.addColumn("winRate", "real", (col) => col.notNull())
			.addColumn("averagePlacement", "real")
			.addColumn("sampleSize", "integer", (col) => col.notNull())
			.addColumn("tierDistribution", "text", (col) => col.notNull())
			.addColumn("buildCount", "integer", (col) => col.notNull())
			.addColumn("createdAt", "integer", (col) =>
				col.notNull().defaultTo(sql`(strftime('%s', 'now'))`),
			)
			.modifyEnd(sql`strict`)
			.execute();

		await trx.schema
			.createIndex("weapon_meta_stats_snapshot_slice")
			.on("WeaponMetaStats")
			.columns([
				"snapshotAt",
				"timeframe",
				"mode",
				"format",
				"skill",
				"weaponId",
			])
			.unique()
			.execute();

		await trx.schema
			.createIndex("weapon_meta_stats_weapon_snapshot")
			.on("WeaponMetaStats")
			.columns(["weaponId", "snapshotAt"])
			.execute();
	});
}
