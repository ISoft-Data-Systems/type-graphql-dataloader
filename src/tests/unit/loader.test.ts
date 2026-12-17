import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import type DataLoader from "dataloader";
import { request } from "graphql-request";
import { groupBy } from "lodash-es";
import { FieldResolver, Query, Resolver, Root } from "type-graphql";
import { In, type DataSource } from "typeorm";
import { Loader } from "../../decorators/Loader.js";
import { getGlobalDataSource } from "../../examples/typeorm/index.js";
import { Chair, Company } from "../../examples/typeorm/entities/index.js";
import { createTestDataSource, sqliteOptions } from "../harness/dataSource.js";
import { countQueries, QueryCountingLogger } from "../harness/queryCounter.js";
import { seedFamilies } from "../harness/seed.js";
import { startTestServer, type TestServer } from "../harness/server.js";

const PARENTS = 3;

// Each batch function call records its keys and the request id from the context it was given.
const calls: { loader: string; keys: string[]; requestId: string }[] = [];

function chairsBatch(loader: string) {
	return async (ids: readonly string[], { context }: { context: any }) => {
		calls.push({ loader, keys: [...ids], requestId: context._tgdContext.requestId });
		const chairs = await getGlobalDataSource()
			.getRepository(Chair)
			.find({ where: { company: { id: In([...ids]) } } });
		const byCompany = groupBy(chairs, "companyId");
		return ids.map((id) => byCompany[id] ?? []);
	};
}

@Resolver(() => Company)
class LoaderProbeResolver {
	@Query(() => [Company])
	probeCompanies(): Promise<Company[]> {
		return getGlobalDataSource().getRepository(Company).find();
	}

	@FieldResolver(() => [Chair])
	@Loader<string, Chair[]>(chairsBatch("default"))
	defaultChairs(@Root() root: Company) {
		return (dataloader: DataLoader<string, Chair[]>) => dataloader.load(root.id);
	}

	@FieldResolver(() => [Chair])
	@Loader<string, Chair[]>(chairsBatch("maxBatchSize1"), { maxBatchSize: 1 })
	singleChairs(@Root() root: Company) {
		return (dataloader: DataLoader<string, Chair[]>) => dataloader.load(root.id);
	}
}

let ds: DataSource;
let server: TestServer;
const logger = new QueryCountingLogger();

before(async () => {
	ds = await createTestDataSource(sqliteOptions(), { logger });
	await seedFamilies(ds, PARENTS);
	server = await startTestServer(ds, { resolvers: [LoaderProbeResolver] });
});

after(async () => {
	await server?.close();
	await ds?.destroy();
});

async function run(field: string) {
	calls.length = 0;
	const { result, selects } = await countQueries(logger, () =>
		request<{ probeCompanies: Record<string, { name: string }[]>[] }>(
			server.endpoint,
			`{ probeCompanies { ${field} { name } } }`,
		),
	);
	assert.strictEqual(result.probeCompanies.length, PARENTS);
	for (const company of result.probeCompanies) assert.strictEqual(company[field].length, 1);
	return { selects, calls: [...calls] };
}

test("@Loader options reach the DataLoader", async () => {
	const batched = await run("defaultChairs");
	const single = await run("singleChairs");
	assert.strictEqual(batched.calls.length, 1);
	assert.strictEqual(batched.calls[0].keys.length, PARENTS);
	assert.strictEqual(single.calls.length, PARENTS);
	assert.ok(single.calls.every((c) => c.keys.length === 1));
	// Exact SELECT counts aren't asserted: Chair's @RelationId columns add queries per find() that typeorm may change.
	assert.ok(single.selects > batched.selects, `${single.selects} SELECTs unbatched vs ${batched.selects} batched`);
});

test("@Loader batch function receives the request's context", async () => {
	const first = await run("singleChairs");
	const second = await run("singleChairs");
	const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
	for (const { calls: requestCalls } of [first, second]) {
		const ids = new Set(requestCalls.map((c) => c.requestId));
		assert.strictEqual(ids.size, 1, "batch calls within one request saw different request ids");
		assert.match([...ids][0], uuid);
	}
	assert.notStrictEqual(first.calls[0].requestId, second.calls[0].requestId);
});
