import { test, before } from "node:test";
import assert from "node:assert/strict";

import { request } from "graphql-request";
import type { DataSourceOptions } from "typeorm";
import { createTestDataSource } from "../harness/dataSource.js";
import { countQueries, QueryCountingLogger } from "../harness/queryCounter.js";
import { seedFamilies } from "../harness/seed.js";
import { startTestServer } from "../harness/server.js";
import { assertSeedPersisted } from "./seedIntegrity.js";

interface BatchingCase {
	name: string;
	query: string;
	root: "companies" | "employees" | "desks" | "certs";
	// Field path below the root. Its last field is the relation under test.
	path: string[];
}

// Builds `{ root { name a { name b { name } } } }`, selecting only the path so a failure names one loader.
function batchingCase(name: string, root: BatchingCase["root"], ...path: string[]): BatchingCase {
	const query = [root, ...path].reduceRight((inner, field) => `${field} { name ${inner} }`, "");
	return { name, query: `{ ${query} }`, root, path };
}

const cases: BatchingCase[] = [
	batchingCase("explicit ManyToOne (keyFunc)", "employees", "company"),
	batchingCase("explicit ManyToOne, non-lazy", "companies", "chairs", "company"),
	batchingCase("explicit OneToOne owner", "employees", "desk"),
	batchingCase("explicit OneToOne not-owner (RelationId key)", "desks", "employee"),
	batchingCase("explicit OneToOne not-owner, selfKey", "desks", "chair"),
	batchingCase("explicit OneToMany, selfKey", "companies", "employees"),
	batchingCase("explicit OneToMany (RelationId keys)", "companies", "desks"),
	batchingCase("implicit ManyToOne", "companies", "publishedApps", "publishedBy"),
	batchingCase("implicit OneToOne owner", "desks", "desktopComputer", "placedAt"),
	batchingCase("implicit OneToOne not-owner", "desks", "desktopComputer"),
	batchingCase("implicit OneToMany", "companies", "desktopComputers"),
	batchingCase("implicit ManyToMany owner", "employees", "certs"),
	batchingCase("implicit ManyToMany not-owner", "certs", "employees"),
	batchingCase("@Loader custom", "companies", "chairs"),
];

// Number of non-null objects at the end of the path, so the test can prove the larger seed resolved more of them.
function countLeaves(value: unknown, path: string[]): number {
	if (value == null) return 0;
	if (Array.isArray(value)) return value.reduce((sum: number, item) => sum + countLeaves(item, path), 0);
	if (path.length === 0) return 1;
	const [field, ...rest] = path;
	return countLeaves((value as Record<string, unknown>)[field], rest);
}

// Batching is asserted by invariance: SELECT count per request must not change when the parent row count grows.
// Exact counts would break whenever typeorm changes how it loads @RelationId columns.
export function registerBatchingSuite(getOptions: () => DataSourceOptions, sizes: [number, number] = [3, 6]) {
	const counts = new Map<string, { selects: number; rows: number }[]>();

	before(async () => {
		// Sizes run one after another (never two live DataSources) so a server database can be reused via dropSchema.
		for (const n of sizes) {
			const logger = new QueryCountingLogger();
			const dataSource = await createTestDataSource(getOptions(), { logger });
			let server: Awaited<ReturnType<typeof startTestServer>> | undefined;
			try {
				await seedFamilies(dataSource, n);
				await assertSeedPersisted(dataSource);
				server = await startTestServer(dataSource);
				for (const c of cases) {
					const { result, selects } = await countQueries(logger, () =>
						request<Record<string, unknown>>(server!.endpoint, c.query),
					);
					const rows = countLeaves(result[c.root], c.path);
					counts.set(c.name, [...(counts.get(c.name) ?? []), { selects, rows }]);
				}
			} finally {
				await server?.close();
				await dataSource.destroy();
			}
		}
	});

	for (const c of cases) {
		test(`batches ${c.name}`, () => {
			const [small, large] = counts.get(c.name)!;
			assert.ok(large.rows > small.rows, `seed did not grow the result (${small.rows} -> ${large.rows} rows)`);
			assert.strictEqual(
				large.selects,
				small.selects,
				`SELECT count changed with parent rows: ${small.selects} at ${small.rows} rows, ${large.selects} at ${large.rows} rows`,
			);
		});
	}
}
