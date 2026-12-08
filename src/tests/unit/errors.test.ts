import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import type { DataSource } from "typeorm";
import { createTestDataSource, sqliteOptions } from "../harness/dataSource.js";
import { startTestServer, type TestServer } from "../harness/server.js";
import { assertSeedPersisted } from "../suites/seedIntegrity.js";
import { Maker, misuseEntities, Widget } from "../fixtures/misuse/entities.js";
import { MisuseResolver } from "../fixtures/misuse/resolvers.js";

let ds: DataSource;
let server: TestServer;
let noConnectionServer: TestServer;

before(async () => {
	ds = await createTestDataSource(sqliteOptions(), { entities: misuseEntities });
	const makers = ds.getRepository(Maker);
	const widgets = ds.getRepository(Widget);
	const [m1, m2] = await makers.save([makers.create({ name: "m1" }), makers.create({ name: "m2" })]);
	for (const [i, maker] of [m1, m2].entries()) {
		await widgets.save(
			widgets.create({
				name: `w${i}`,
				implicitPlain: `implicit${i}`,
				explicitPlain: `explicit${i}`,
				maker,
				owner: maker,
				orphanOf: maker,
			}),
		);
	}
	await assertSeedPersisted(ds);
	server = await startTestServer(ds, { resolvers: [MisuseResolver] });
	noConnectionServer = await startTestServer(ds, { resolvers: [MisuseResolver], pluginOption: {} });
});

after(async () => {
	await server?.close();
	await noConnectionServer?.close();
	await ds?.destroy();
});

// fetch rather than graphql-request, which throws on a response with errors before the test can read them.
async function post(target: TestServer, query: string) {
	const response = await fetch(target.endpoint, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ query }),
	});
	return (await response.json()) as { data?: Record<string, unknown> | null; errors?: { message: string }[] };
}

async function firstError(target: TestServer, query: string) {
	const body = await post(target, query);
	assert.ok(body.errors?.length, `expected an error from ${query}`);
	return body.errors[0].message;
}

test("implicit loader without typeormGetConnection throws", async () => {
	assert.strictEqual(
		await firstError(noConnectionServer, "{ makers { widgets { name } } }"),
		"typeormGetConnection is not set",
	);
});

test("explicit loader without typeormGetConnection throws", async () => {
	assert.strictEqual(
		await firstError(noConnectionServer, "{ widgets { maker { name } } }"),
		"typeormGetConnection is not set",
	);
});

test("selfKey on a ManyToOne throws", async () => {
	assert.strictEqual(
		await firstError(server, "{ widgets { owner { name } } }"),
		"selfKey option is available only for OneToMany or OneToOneNotOwner",
	);
});

test("implicit loader on a relation with no inverse side throws", async () => {
	assert.strictEqual(
		await firstError(server, "{ widgets { orphanOf { name } } }"),
		"inverseRelation is required: orphanOf",
	);
});

test("loaders on a non-relation column fall through to the column value", async () => {
	const body = await post(server, "{ widgets { name implicitPlain explicitPlain maker { name } } }");
	assert.strictEqual(body.errors, undefined);
	const widgets = body.data!.widgets as { name: string; implicitPlain: string; explicitPlain: string }[];
	assert.deepStrictEqual(
		[...widgets].sort((a, b) => a.name.localeCompare(b.name)),
		[
			{ name: "w0", implicitPlain: "implicit0", explicitPlain: "explicit0", maker: { name: "m1" } },
			{ name: "w1", implicitPlain: "implicit1", explicitPlain: "explicit1", maker: { name: "m2" } },
		],
	);
});
