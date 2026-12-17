import assert from "node:assert/strict";
import type { DataSource } from "typeorm";

// Fails when a seed silently dropped a relation, so a scenario test can't pass by comparing empty to empty. Checks
// that every owning FK column has at least one non-null row (some example rows are null on purpose) and every join
// table has rows.
export async function assertSeedPersisted(ds: DataSource) {
	const esc = (name: string) => ds.driver.escape(name);
	const count = async (sql: string) => Number((await ds.query(sql))[0].count);

	for (const metadata of ds.entityMetadatas) {
		for (const relation of metadata.relations) {
			if (!relation.isOwning) continue;
			if (relation.isManyToMany) {
				const table = relation.junctionEntityMetadata!.tableName;
				const rows = await count(`SELECT COUNT(*) AS count FROM ${esc(table)}`);
				assert.ok(rows > 0, `join table ${table} (${metadata.name}.${relation.propertyName}) is empty`);
				continue;
			}
			for (const column of relation.joinColumns) {
				const rows = await count(
					`SELECT COUNT(*) AS count FROM ${esc(metadata.tableName)} WHERE ${esc(column.databaseName)} IS NOT NULL`,
				);
				assert.ok(rows > 0, `${metadata.tableName}.${column.databaseName} is null in every row`);
			}
		}
	}
}
