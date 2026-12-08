import type { StartedMySqlContainer } from "@testcontainers/mysql";
import { getContainerRuntimeClient } from "testcontainers";
import type { DataSourceOptions } from "typeorm";

export const MYSQL_IMAGE = process.env.MYSQL_IMAGE ?? "mysql:8.4";

/** Returns a skip reason, or false when Docker is usable. Throws instead when REQUIRE_DOCKER=true. */
export async function dockerSkipReason(): Promise<string | false> {
	try {
		await getContainerRuntimeClient();
		return false;
	} catch (err) {
		if (process.env.REQUIRE_DOCKER === "true") throw err;
		return `Docker is not available: ${(err as Error).message}`;
	}
}

export function mysqlOptions(c: StartedMySqlContainer): DataSourceOptions {
	return {
		type: "mysql",
		connectorPackage: "mysql2",
		host: c.getHost(),
		port: c.getPort(),
		username: c.getUsername(),
		password: c.getUserPassword(),
		database: c.getDatabase(),
		// Container has no TLS. mysql2 >= 3.26 needs this to fetch MySQL 8's RSA key for caching_sha2_password.
		extra: { allowPublicKeyRetrieval: true },
	};
}
