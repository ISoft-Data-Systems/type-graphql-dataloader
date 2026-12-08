import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express5";
import bodyParser from "body-parser";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { buildSchema, type BuildSchemaOptions } from "type-graphql";
import type { DataSource } from "typeorm";
import { setGlobalDataSource } from "../../examples/typeorm/index.js";
import typeormResolvers from "../../examples/typeorm/resolvers/index.js";
import { ApolloServerLoaderPlugin } from "../../plugins/apollo-server/ApolloServerLoaderPlugin.js";

type PluginOption = Parameters<typeof ApolloServerLoaderPlugin>[0];

export interface TestServer {
	endpoint: string;
	close: () => Promise<void>;
}

// Same setup as the example listen(), except pluginOption is configurable so a test can omit typeormGetConnection.
export async function startTestServer(
	dataSource: DataSource,
	{
		resolvers = typeormResolvers,
		pluginOption,
	}: { resolvers?: BuildSchemaOptions["resolvers"]; pluginOption?: PluginOption } = {},
): Promise<TestServer> {
	// Example root resolvers read the DataSource through getGlobalDataSource().
	setGlobalDataSource(dataSource);

	const schema = await buildSchema({ resolvers });
	const apollo = new ApolloServer({
		schema,
		plugins: [ApolloServerLoaderPlugin(pluginOption ?? { typeormGetConnection: () => dataSource })],
	});
	await apollo.start();

	const app = express();
	app.use(bodyParser.json());
	app.use("/graphql", expressMiddleware(apollo));
	const httpServer = http.createServer(app);
	await new Promise<void>((resolve) => httpServer.listen(0, resolve));
	const { port } = httpServer.address() as AddressInfo;

	return {
		endpoint: `http://localhost:${port}/graphql`,
		close: async () => {
			await apollo.stop();
			// Drop keep-alive sockets from the GraphQL client so close() doesn't wait on them.
			httpServer.closeAllConnections();
			await new Promise<void>((resolve, reject) => httpServer.close((err) => (err ? reject(err) : resolve())));
		},
	};
}
