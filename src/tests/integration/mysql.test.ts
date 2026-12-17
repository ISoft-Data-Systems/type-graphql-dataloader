import { MySqlContainer, type StartedMySqlContainer } from "@testcontainers/mysql";
import { after, before, describe } from "node:test";
import { dockerSkipReason, MYSQL_IMAGE, mysqlOptions } from "../harness/mysql.js";
import { registerBatchingSuite } from "../suites/batching.js";
import { registerScenarioSuite } from "../suites/scenarios.js";

// node:test's skip option is static, so the runtime check has to finish before the describes register.
const skip = await dockerSkipReason();
let container: StartedMySqlContainer | undefined;

before(
	async () => {
		if (!skip) container = await new MySqlContainer(MYSQL_IMAGE).start();
	},
	{ timeout: 300_000 },
);
after(async () => {
	await container?.stop();
});

// The suites run in series and each drops the schema, so both share the one container database.
describe("mysql scenarios", { skip }, () => registerScenarioSuite(() => mysqlOptions(container!)));
describe("mysql batching", { skip }, () => registerBatchingSuite(() => mysqlOptions(container!)));
