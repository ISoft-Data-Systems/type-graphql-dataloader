import { test } from "node:test";
import assert from "node:assert/strict";

import { Container } from "typedi";
import type { DataSource } from "typeorm";
import { ApolloServerLoaderPlugin } from "../../plugins/apollo-server/ApolloServerLoaderPlugin.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ds = {} as DataSource;
const typeormGetConnection = () => ds;

// Runs one request through the plugin's hooks. `shape` picks which property carries the context: contextValue on
// @apollo/server 4+, context on older apollo-server-core.
async function cycle(plugin: ReturnType<typeof ApolloServerLoaderPlugin>, shape: "contextValue" | "context") {
	const hooks = (await plugin.requestDidStart!({} as any))!;
	const ctx: any = {};
	await hooks.didResolveSource!({ [shape]: ctx } as any);
	const { requestId } = ctx._tgdContext;
	Container.of(requestId).set("probe", 1);
	assert.strictEqual(Container.of(requestId).has("probe"), true);
	await hooks.willSendResponse!({ [shape]: ctx } as any);
	// Re-fetch: Container.reset removes the instance, but a reference held from before still reports the old value.
	return { ctx, requestId, probeAfterReset: Container.of(requestId).has("probe") };
}

test("didResolveSource sets a request id and the connection getter", async () => {
	const { ctx, requestId } = await cycle(ApolloServerLoaderPlugin({ typeormGetConnection }), "contextValue");
	assert.match(requestId, uuid);
	assert.strictEqual(ctx._tgdContext.typeormGetConnection, typeormGetConnection);
});

test("willSendResponse resets the request's container", async () => {
	const { probeAfterReset } = await cycle(ApolloServerLoaderPlugin({ typeormGetConnection }), "contextValue");
	assert.strictEqual(probeAfterReset, false);
});

test("each request gets its own id", async () => {
	const plugin = ApolloServerLoaderPlugin({ typeormGetConnection });
	const first = await cycle(plugin, "contextValue");
	const second = await cycle(plugin, "contextValue");
	assert.notStrictEqual(first.requestId, second.requestId);
});

test("legacy requestContext.context shape", async () => {
	const { ctx, requestId, probeAfterReset } = await cycle(
		ApolloServerLoaderPlugin({ typeormGetConnection }),
		"context",
	);
	assert.match(requestId, uuid);
	assert.strictEqual(ctx._tgdContext.typeormGetConnection, typeormGetConnection);
	assert.strictEqual(probeAfterReset, false);
});

test("plugin without options leaves typeormGetConnection unset", async () => {
	const { ctx } = await cycle(ApolloServerLoaderPlugin(), "contextValue");
	assert.match(ctx._tgdContext.requestId, uuid);
	assert.strictEqual(ctx._tgdContext.typeormGetConnection, undefined);
});
