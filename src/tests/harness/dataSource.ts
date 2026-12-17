import { DataSource, type DataSourceOptions, type Logger } from "typeorm";
import {
	ApplicationSoftware,
	Cert,
	Chair,
	Company,
	Desk,
	Employee,
	PersonalComputer,
} from "../../examples/typeorm/entities/index.js";

// The only place that names a driver, so a driver swap touches one function.
export function sqliteOptions(): DataSourceOptions {
	return { type: "better-sqlite3", database: ":memory:" };
}

// Classes, not a dist glob, so the harness does not depend on cwd or typeorm's glob loading.
export const exampleEntities = [Company, Employee, Desk, Chair, Cert, ApplicationSoftware, PersonalComputer];

// Lazy relations are bound on entity prototypes to the most recently initialized DataSource, so destroy one before
// creating the next. dropSchema lets consecutive DataSources share one server database.
export async function createTestDataSource(
	options: DataSourceOptions,
	{ entities = exampleEntities, logger }: { entities?: DataSourceOptions["entities"]; logger?: Logger } = {},
): Promise<DataSource> {
	const ds = new DataSource({
		...options,
		entities,
		logger,
		synchronize: true,
		dropSchema: true,
	} as DataSourceOptions);
	return ds.initialize();
}
