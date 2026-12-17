import type { DataSource } from "typeorm";
import {
	ApplicationSoftware,
	Cert,
	Chair,
	Company,
	Desk,
	Employee,
	PersonalComputer,
} from "../../examples/typeorm/entities/index.js";

// Seeds n independent families named f1..fn. Every relation is non-empty and every explicit-loader key is non-null:
// handleToOne skips the loader on a null key, which would let a batching test pass without batching. Rows go through
// repo.create() for the reason given on the example seed() in src/examples/typeorm/index.ts.
export async function seedFamilies(ds: DataSource, n: number) {
	const companies = ds.getRepository(Company);
	const desks = ds.getRepository(Desk);
	const employees = ds.getRepository(Employee);
	const chairs = ds.getRepository(Chair);
	const certs = ds.getRepository(Cert);
	const apps = ds.getRepository(ApplicationSoftware);
	const pcs = ds.getRepository(PersonalComputer);

	for (let i = 1; i <= n; i++) {
		const f = `f${i}`;
		const company = await companies.save(companies.create({ name: `${f}-company` }));
		const desk1 = await desks.save(desks.create({ name: `${f}-desk1`, company }));
		const desk2 = await desks.save(desks.create({ name: `${f}-desk2`, company }));
		const cert1 = await certs.save(certs.create({ name: `${f}-cert1` }));
		const cert2 = await certs.save(certs.create({ name: `${f}-cert2` }));
		await employees.save(
			employees.create({ name: `${f}-employee1`, companyId: company.id, desk: desk1, certs: [cert1, cert2] }),
		);
		await employees.save(
			employees.create({ name: `${f}-employee2`, companyId: company.id, desk: desk2, certs: [cert1] }),
		);
		await chairs.save(chairs.create({ name: `${f}-chair`, company, desk: desk1 }));
		// ApplicationSoftware.id is a non-generated @PrimaryColumn.
		const app = await apps.save(
			apps.create({ id: i, name: `${f}-app`, majorVersion: 1, minorVersion: 0, publishedBy: company }),
		);
		await pcs.save(pcs.create({ name: `${f}-pc`, propertyOf: company, placedAt: desk2, installedApps: [app] }));
	}
}
