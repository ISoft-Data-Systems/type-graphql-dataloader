import { test, before } from "node:test";
import assert from "node:assert/strict";

import { request } from "graphql-request";
import type { DataSource, ObjectLiteral } from "typeorm";
import { createTestDataSource, sqliteOptions } from "../harness/dataSource.js";
import { countQueries, QueryCountingLogger } from "../harness/queryCounter.js";
import { startTestServer, type TestServer } from "../harness/server.js";
import { assertSeedPersisted } from "../suites/seedIntegrity.js";
import { Bin, compositeEntities, Crate, Shelf, Tag, Zone } from "../fixtures/composite/entities.js";
import { CompositeResolver } from "../fixtures/composite/resolvers.js";

// Keeps the last SELECT so a test can re-run it and count the rows the loader fetched, not just the rows it returned.
class RecordingLogger extends QueryCountingLogger {
	lastSelect?: { query: string; parameters?: unknown[] };
	override logQuery(query: string, parameters?: unknown[]) {
		super.logQuery(query);
		if (/^\s*select\b/i.test(query)) this.lastSelect = { query, parameters };
	}
}

// Shelves span warehouses A and B with shelfNo 1..n/2, so at 4 shelves two share a warehouse and two share a shelfNo.
// A loader keyed on one column of the composite key would mix their children up. Tags scale with n so the tags root
// grows too, which the "batches" tests need to tell a batched loader from a per-parent one.
async function seedShelves(ds: DataSource, n: number) {
	const zones = await ds.getRepository(Zone).save([{ name: "zone1" }, { name: "zone2" }, { name: "zone3" }]);
	const tags = await ds.getRepository(Tag).save(Array.from({ length: n + 1 }, (_, i) => ({ name: `tag${i + 1}` })));
	const shelves = ds.getRepository(Shelf);
	const bins = ds.getRepository(Bin);
	const crates = ds.getRepository(Crate);
	for (let i = 0; i < n; i++) {
		const warehouse = i % 2 === 0 ? "A" : "B";
		const shelfNo = Math.floor(i / 2) + 1;
		const name = `${warehouse}${shelfNo}`;
		const shelf = await shelves.save(
			shelves.create({
				warehouse,
				shelfNo,
				name,
				zone: zones[i % 3],
				tags: [tags[i % tags.length], tags[(i + 1) % tags.length]],
			}),
		);
		await bins.save([bins.create({ name: `${name}-bin1`, shelf }), bins.create({ name: `${name}-bin2`, shelf })]);
		await crates.save(crates.create({ name: `${name}-crate`, shelf }));
	}
}

interface CompositeCase {
	name: string;
	entity: typeof Shelf | typeof Tag | typeof Bin;
	root: "shelves" | "tags" | "bins";
	keyFields: string[];
	field: string;
}

const cases: CompositeCase[] = [
	{
		name: "implicit ManyToOne, composite-PK parent",
		entity: Shelf,
		root: "shelves",
		keyFields: ["warehouse", "shelfNo"],
		field: "zone",
	},
	{
		name: "implicit OneToMany, composite-PK parent",
		entity: Shelf,
		root: "shelves",
		keyFields: ["warehouse", "shelfNo"],
		field: "bins",
	},
	{
		name: "implicit ManyToMany owner, composite-PK parent",
		entity: Shelf,
		root: "shelves",
		keyFields: ["warehouse", "shelfNo"],
		field: "tags",
	},
	{
		name: "implicit ManyToMany not-owner, composite-PK target",
		entity: Tag,
		root: "tags",
		keyFields: ["name"],
		field: "shelves",
	},
	{ name: "implicit ManyToOne, composite-PK target", entity: Bin, root: "bins", keyFields: ["name"], field: "shelf" },
];

// Maps each parent's key to the sorted names of its related rows, for both GraphQL objects and typeorm entities.
function byParent(parents: ObjectLiteral[], keyFields: string[], field: string) {
	const entries = parents.map((p) => {
		const related = [p[field]].flat().filter((r) => r != null);
		return [keyFields.map((k) => p[k]).join("/"), related.map((r) => r.name).sort()] as const;
	});
	return Object.fromEntries(entries);
}

interface Measurement {
	selects: number;
	parents: number;
	rows: number;
	actual: Record<string, string[]>;
	expected: Record<string, string[]>;
}

const measurements = new Map<string, Measurement[]>();
const fetchedBySingleShelf = new Map<string, { returned: number; fetched: number }>();
let compositeTargetError: string | undefined;

before(async () => {
	for (const n of [2, 4]) {
		const logger = new RecordingLogger();
		const ds = await createTestDataSource(sqliteOptions(), { entities: compositeEntities, logger });
		let server: TestServer | undefined;
		try {
			await seedShelves(ds, n);
			await assertSeedPersisted(ds);
			server = await startTestServer(ds, { resolvers: [CompositeResolver] });

			for (const c of cases) {
				const keys = c.keyFields.join(" ");
				const query = `{ ${c.root} { ${keys} ${c.field} { name } } }`;
				const { result, selects } = await countQueries(logger, () =>
					request<Record<string, ObjectLiteral[]>>(server!.endpoint, query),
				);
				const actual = byParent(result[c.root], c.keyFields, c.field);
				const entities = await ds
					.getRepository<ObjectLiteral>(c.entity)
					.find({ relations: { [c.field]: true } });
				const expected = byParent(entities, c.keyFields, c.field);
				const rows = Object.values(actual).reduce((sum, names) => sum + names.length, 0);
				const parents = result[c.root].length;
				measurements.set(c.name, [
					...(measurements.get(c.name) ?? []),
					{ selects, parents, rows, actual, expected },
				]);
			}

			if (n === 4) {
				// One parent shelf: the loader's own SELECT is the last one, so re-running it shows what it fetched.
				for (const [field, table] of [
					["zone", "zone"],
					["bins", "bin"],
					["tags", "tag"],
				]) {
					const query = `{ firstShelf { ${field} { name } } }`;
					const result = await request<{ firstShelf: ObjectLiteral }>(server.endpoint, query);
					const { query: sql, parameters } = logger.lastSelect!;
					assert.match(sql, new RegExp(`FROM "${table}"`), `last SELECT is not the ${field} loader's`);
					const fetched = (await ds.query(sql, parameters)).length;
					fetchedBySingleShelf.set(field, { returned: [result.firstShelf[field]].flat().length, fetched });
				}

				const response = await fetch(server.endpoint, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ query: "{ crates { shelf { name } } }" }),
				});
				const body = (await response.json()) as { errors?: { message: string }[] };
				compositeTargetError = body.errors?.[0]?.message;
			}
		} finally {
			await server?.close();
			await ds.destroy();
		}
	}
});

for (const c of cases) {
	test(`${c.name}: results match the database`, () => {
		for (const m of measurements.get(c.name)!) {
			assert.ok(m.rows > 0, "no related rows resolved");
			assert.deepStrictEqual(m.actual, m.expected);
		}
	});

	test(`${c.name}: batches`, () => {
		const [small, large] = measurements.get(c.name)!;
		// A per-parent loader's SELECT count only changes when the parent count does, so more related rows prove nothing.
		assert.ok(
			large.parents > small.parents,
			`seed did not grow the parents (${small.parents} -> ${large.parents})`,
		);
		assert.strictEqual(large.selects, small.selects, "SELECT count changed with parent rows");
	});
}

for (const field of ["zone", "bins", "tags"]) {
	test(`loads only the requested composite-PK parent's ${field}`, () => {
		const { returned, fetched } = fetchedBySingleShelf.get(field)!;
		assert.ok(returned > 0);
		assert.strictEqual(fetched, returned, `loader fetched ${fetched} rows to return ${returned}`);
	});
}

test("explicit loader to a composite-PK target throws", () => {
	assert.strictEqual(compositeTargetError, "Loading by multiple columns as foreign key is not supported.");
});
