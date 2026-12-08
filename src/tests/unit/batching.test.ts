import { sqliteOptions } from "../harness/dataSource.js";
import { registerBatchingSuite } from "../suites/batching.js";

registerBatchingSuite(() => sqliteOptions());
