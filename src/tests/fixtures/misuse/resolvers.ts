import { Query, Resolver } from "type-graphql";
import { getGlobalDataSource } from "../../../examples/typeorm/index.js";
import { Maker, Widget } from "./entities.js";

@Resolver()
export class MisuseResolver {
	@Query(() => [Maker])
	makers(): Promise<Maker[]> {
		return getGlobalDataSource().getRepository(Maker).find();
	}

	@Query(() => [Widget])
	widgets(): Promise<Widget[]> {
		return getGlobalDataSource().getRepository(Widget).find();
	}
}
