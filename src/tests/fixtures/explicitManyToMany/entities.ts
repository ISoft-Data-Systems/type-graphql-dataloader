import { Field, Int, ObjectType, Query, Resolver } from "type-graphql";
import { Column, Entity, JoinTable, ManyToMany, PrimaryGeneratedColumn, RelationId } from "typeorm";
import { TypeormLoader } from "../../../decorators/typeorm/TypeormLoader.js";
import { getGlobalDataSource } from "../../../examples/typeorm/index.js";

@ObjectType()
@Entity()
export class Label {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;
}

// Explicit ManyToMany: the loader is keyed by the @RelationId array, so ExplicitLoaderImpl routes it to handleToMany.
@ObjectType()
@Entity()
export class Article {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	@Field(() => [Label])
	@ManyToMany(() => Label)
	@JoinTable()
	@TypeormLoader(() => Label, (a: Article) => a.labelIds)
	labels: Label[];

	@RelationId((a: Article) => a.labels)
	labelIds: number[];
}

@Resolver()
export class ArticleResolver {
	@Query(() => [Article])
	articles(): Promise<Article[]> {
		return getGlobalDataSource().getRepository(Article).find();
	}
}

export const explicitManyToManyEntities = [Label, Article];
