import type { Logger } from "typeorm";

// Implements Logger directly: AbstractLogger.logQuery returns early unless `logging` enables queries, while the query
// runners call logger.logQuery unconditionally. Only SELECTs count, so driver transaction statements don't skew totals.
export class QueryCountingLogger implements Logger {
	selects = 0;
	logQuery(query: string) {
		if (/^\s*select\b/i.test(query)) this.selects++;
	}
	logQueryError() {}
	logQuerySlow() {}
	logSchemaBuild() {}
	logMigration() {}
	log() {}
}

export async function countQueries<T>(logger: QueryCountingLogger, fn: () => Promise<T>) {
	logger.selects = 0;
	const result = await fn();
	return { result, selects: logger.selects };
}
