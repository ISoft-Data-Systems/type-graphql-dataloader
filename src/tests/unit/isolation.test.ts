import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { request } from "graphql-request";
import type { DataSource } from "typeorm";
import { Chair, Company } from "../../examples/typeorm/entities/index.js";
import { createTestDataSource, sqliteOptions } from "../harness/dataSource.js";
import { countQueries, QueryCountingLogger } from "../harness/queryCounter.js";
import { seedFamilies } from "../harness/seed.js";
import { startTestServer, type TestServer } from "../harness/server.js";

type CompaniesResult = { companies: { name: string; chairs: { name: string }[] }[] };

const QUERY = "{ companies { name chairs { name } } }";

let ds: DataSource;
let server: TestServer;
const logger = new QueryCountingLogger();

before(async () => {
	ds = await createTestDataSource(sqliteOptions(), { logger });
	await seedFamilies(ds, 2);
	server = await startTestServer(ds);
});

after(async () => {
	await server?.close();
	await ds?.destroy();
});

const chairsOf = (result: CompaniesResult, company: string) =>
	result.companies
		.find((c) => c.name === company)!
		.chairs.map((c) => c.name)
		.sort();

test("a later request sees rows written after an earlier one", async () => {
	const beforeInsert = await request<CompaniesResult>(server.endpoint, QUERY);
	assert.deepStrictEqual(chairsOf(beforeInsert, "f1-company"), ["f1-chair"]);

	const chairs = ds.getRepository(Chair);
	const company = await ds.getRepository(Company).findOneByOrFail({ name: "f1-company" });
	await chairs.save(chairs.create({ name: "f1-chair-new", company }));

	const afterInsert = await request<CompaniesResult>(server.endpoint, QUERY);
	assert.deepStrictEqual(chairsOf(afterInsert, "f1-company"), ["f1-chair", "f1-chair-new"]);
});

test("concurrent requests each batch their own loads", async () => {
	const single = await countQueries(logger, () => request<CompaniesResult>(server.endpoint, QUERY));
	const concurrent = await countQueries(logger, () =>
		Promise.all(Array.from({ length: 5 }, () => request<CompaniesResult>(server.endpoint, QUERY))),
	);
	for (const result of concurrent.result) assert.deepStrictEqual(result, single.result);
	assert.strictEqual(concurrent.selects, 5 * single.selects);
});
