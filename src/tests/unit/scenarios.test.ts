import { sqliteOptions } from "../harness/dataSource.js";
import { registerScenarioSuite } from "../suites/scenarios.js";

registerScenarioSuite(() => sqliteOptions());
