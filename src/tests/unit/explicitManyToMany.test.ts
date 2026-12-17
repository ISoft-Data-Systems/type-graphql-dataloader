import { test, before } from "node:test";
import assert from "node:assert/strict";

import { request } from "graphql-request";
import type { DataSource } from "typeorm";
import { createTestDataSource, sqliteOptions } from "../harness/dataSource.js";
import { countQueries, QueryCountingLogger } from "../harness/queryCounter.js";
import { startTestServer, type TestServer } from "../harness/server.js";
import { assertSeedPersisted } from "../suites/seedIntegrity.js";
import {
	Article,
	ArticleResolver,
	explicitManyToManyEntities,
	Label,
} from "../fixtures/explicitManyToMany/entities.js";

type ArticlesResult = { articles: { name: string; labels: { name: string }[] }[] };

// Article i gets labels i % 3 and (i + 1) % 3, so labels are shared across articles.
async function seedArticles(ds: DataSource, n: number) {
	const labels = await ds.getRepository(Label).save([{ name: "l0" }, { name: "l1" }, { name: "l2" }]);
	const articles = ds.getRepository(Article);
	for (let i = 0; i < n; i++) {
		await articles.save(articles.create({ name: `a${i}`, labels: [labels[i % 3], labels[(i + 1) % 3]] }));
	}
}

const runs: { selects: number; rows: number; actual: Record<string, string[]>; expected: Record<string, string[]> }[] =
	[];

before(async () => {
	for (const n of [2, 4]) {
		const logger = new QueryCountingLogger();
		const ds = await createTestDataSource(sqliteOptions(), { entities: explicitManyToManyEntities, logger });
		let server: TestServer | undefined;
		try {
			await seedArticles(ds, n);
			await assertSeedPersisted(ds);
			server = await startTestServer(ds, { resolvers: [ArticleResolver] });
			const { result, selects } = await countQueries(logger, () =>
				request<ArticlesResult>(server!.endpoint, "{ articles { name labels { name } } }"),
			);
			const actual = Object.fromEntries(result.articles.map((a) => [a.name, a.labels.map((l) => l.name).sort()]));
			const entities = await ds.getRepository(Article).find({ relations: { labels: true } });
			const expected = Object.fromEntries(entities.map((a) => [a.name, a.labels.map((l) => l.name).sort()]));
			const rows = result.articles.reduce((sum, a) => sum + a.labels.length, 0);
			runs.push({ selects, rows, actual, expected });
		} finally {
			await server?.close();
			await ds.destroy();
		}
	}
});

test("explicit ManyToMany: results match the database", () => {
	for (const run of runs) {
		assert.ok(run.rows > 0, "no labels resolved");
		assert.deepStrictEqual(run.actual, run.expected);
	}
});

test("explicit ManyToMany: batches", () => {
	const [small, large] = runs;
	assert.ok(large.rows > small.rows, `seed did not grow the result (${small.rows} -> ${large.rows} rows)`);
	assert.strictEqual(large.selects, small.selects, "SELECT count changed with parent rows");
});
