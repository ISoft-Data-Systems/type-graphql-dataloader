import { Query, Resolver } from "type-graphql";
import { getGlobalDataSource } from "../../../examples/typeorm/index.js";
import { Bin, Crate, Shelf, Tag } from "./entities.js";

@Resolver()
export class CompositeResolver {
	@Query(() => [Shelf])
	shelves(): Promise<Shelf[]> {
		return getGlobalDataSource().getRepository(Shelf).find();
	}

	// No @Arg: type-graphql 2.0.0-rc.3 binds the first argument's value to every @Arg once buildSchema has run twice in
	// one process, and the test builds one schema per seed size.
	@Query(() => Shelf)
	firstShelf(): Promise<Shelf> {
		return getGlobalDataSource().getRepository(Shelf).findOneByOrFail({ warehouse: "A", shelfNo: 1 });
	}

	@Query(() => [Bin])
	bins(): Promise<Bin[]> {
		return getGlobalDataSource().getRepository(Bin).find();
	}

	@Query(() => [Tag])
	tags(): Promise<Tag[]> {
		return getGlobalDataSource().getRepository(Tag).find();
	}

	@Query(() => [Crate])
	crates(): Promise<Crate[]> {
		return getGlobalDataSource().getRepository(Crate).find();
	}
}
