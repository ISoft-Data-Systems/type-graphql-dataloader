import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express5";
import bodyParser from "body-parser";
import express from "express";
import http from "http";
import { AddressInfo } from "net";
import { buildSchema, NonEmptyArray } from "type-graphql";
import { DataSource, getConnectionManager } from "typeorm";
import { promisify } from "util";
import { ApplicationSoftware } from "./entities/ApplicationSoftware.js";
import { Cert } from "./entities/Cert.js";
import { Chair } from "./entities/Chair.js";
import { Company } from "./entities/Company.js";
import { Desk } from "./entities/Desk.js";
import { Employee } from "./entities/Employee.js";
import { PersonalComputer } from "./entities/PersonalComputer.js";
import typeormResolvers from "./resolvers/index.js";
import { ApolloServerLoaderPlugin } from "../../plugins/apollo-server/ApolloServerLoaderPlugin.js";
//import { readdir } from "fs/promises";

let globalDataSource: DataSource;

export function getGlobalDataSource() {
	return globalDataSource;
}

export function setGlobalDataSource(ds: DataSource) {
	globalDataSource = ds;
}

export async function connect(logging: boolean = false) {
	//const files = await readdir("./dist/examples/typeorm/entities");
	//const entities = files.filter((file) => file.endsWith(".js"));

	setGlobalDataSource(
		new DataSource({
			type: "sqlite",
			database: ":memory:",
			entities: ["dist/examples/typeorm/entities/**/*.js"],
			synchronize: true,
			logging,
		}),
	);

	await globalDataSource.initialize();
	// Ensure legacy globals like getRepository() can find the connection
	try {
		getConnectionManager().connections.push(globalDataSource as any);
	} catch (e) {
		// ignore if this fails for any reason
	}

	return globalDataSource;
}

// Rows must go through repo.create(): typeorm drops lazy relations assigned on a plain object literal, and the Base
// constructor's Object.assign is undone by class field initializers under target esnext.
export async function seed(dataSource: DataSource = globalDataSource) {
	const companyRepo = dataSource.getRepository(Company);
	const [company1, company2, company3] = await Promise.all(
		["company1", "company2", "company3"].map((name) => companyRepo.save(companyRepo.create({ name }))),
	);

	const deskRepo = dataSource.getRepository(Desk);
	const deskValues = [
		{ name: "desk1", company: company1 },
		{ name: "desk2", company: company1 },
		{ name: "desk3", company: company1 },
		{ name: "desk4", company: company2 },
	];
	const [desk1, desk2, _desk3, desk4] = await Promise.all(deskValues.map((v) => deskRepo.save(deskRepo.create(v))));

	const chairRepo = dataSource.getRepository(Chair);
	const chairValues = [
		{ name: "chair1", company: company1, desk: desk1 },
		{ name: "chair2", company: company2 },
	];
	await Promise.all(chairValues.map((v) => chairRepo.save(chairRepo.create(v))));

	const certRepo = dataSource.getRepository(Cert);
	const [cert1, cert2] = await Promise.all(
		["cert1", "cert2", "cert3"].map((name) => certRepo.save(certRepo.create({ name }))),
	);

	const employeeRepo = dataSource.getRepository(Employee);
	const employeeValues = [
		{ name: "employee1", companyId: company1.id, desk: desk1, certs: [cert1, cert2] },
		{ name: "employee2", companyId: company1.id, desk: desk2, certs: [cert1] },
		{ name: "employee3", companyId: company1.id, certs: [] },
	];
	await Promise.all(employeeValues.map((v) => employeeRepo.save(employeeRepo.create(v))));

	// ApplicationSoftware.id is a non-generated @PrimaryColumn, so it must be set explicitly.
	const appRepo = dataSource.getRepository(ApplicationSoftware);
	const appValues = [
		{ id: 1, name: "app1", majorVersion: 1, minorVersion: 0, publishedBy: company1 },
		{ id: 2, name: "app2", majorVersion: 2, minorVersion: 0, publishedBy: company1 },
		{ id: 3, name: "app3", majorVersion: 3, minorVersion: 1, publishedBy: company3 },
	];
	const [app1, app2, app3] = await Promise.all(appValues.map((v) => appRepo.save(appRepo.create(v))));

	const pcRepo = dataSource.getRepository(PersonalComputer);
	const pcValues = [
		{ name: "pc1", propertyOf: company1, placedAt: desk1, installedApps: [app1] },
		{ name: "pc2", propertyOf: company1, placedAt: desk2, installedApps: [] },
		{ name: "pc3", propertyOf: company1, installedApps: [app1, app2] },
		{ name: "pc4", propertyOf: company2, placedAt: desk4, installedApps: [app2, app3] },
	];
	await Promise.all(pcValues.map((v) => pcRepo.save(pcRepo.create(v))));
}

interface ListenResult {
	port: number;
	close: () => Promise<void>;
}

export async function listen(port: number, resolvers: NonEmptyArray<Function>): Promise<ListenResult> {
	const app = express();
	app.use(bodyParser.json());
	const httpServer = http.createServer(app);

	const schema = await buildSchema({
		resolvers,
	});

	const server = new ApolloServer({
		schema,
		plugins: [
			ApolloServerLoaderPlugin({
				typeormGetConnection: () => globalDataSource,
			}),
		],
	});
	await server.start();

	app.use("/graphql", expressMiddleware(server));

	await promisify(httpServer.listen.bind(httpServer, port))();

	return {
		port: (httpServer.address() as AddressInfo).port,
		close: promisify(httpServer.close).bind(httpServer),
	};
}

export async function initializeServer() {
	await connect();
	await seed();
	const { port } = await listen(3000, typeormResolvers);
	console.log(`Listening on port ${port}`);
}

/*if (process.env.NODE_ENV !== "test") {
  initializeServer();
}*/
