import { Field, Int, ObjectType } from "type-graphql";
import { Column, Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn, RelationId } from "typeorm";
import { TypeormLoader } from "../../../decorators/typeorm/TypeormLoader.js";

// Maker comes first: emitDecoratorMetadata reads Widget's ToOne property types (Maker) when Widget is defined.

@ObjectType()
@Entity()
export class Maker {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	// Valid implicit relation, for the missing typeormGetConnection case.
	@Field(() => [Widget])
	@OneToMany(() => Widget, (w) => w.maker)
	@TypeormLoader()
	widgets: Widget[];
}

@ObjectType()
@Entity()
export class Widget {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	// Not a relation: both loaders fall through to the column value.
	@Field()
	@Column()
	@TypeormLoader()
	implicitPlain: string;

	@Field()
	@Column()
	@TypeormLoader((w: Widget) => w.id)
	explicitPlain: string;

	// Valid explicit relation, for the missing typeormGetConnection case.
	@Field(() => Maker)
	@ManyToOne(() => Maker, (m) => m.widgets)
	@TypeormLoader((w: Widget) => w.makerId)
	maker: Maker;

	@RelationId((w: Widget) => w.maker)
	makerId: number;

	// selfKey is only valid on OneToMany and OneToOne not-owner.
	@Field(() => Maker)
	@ManyToOne(() => Maker)
	@TypeormLoader(() => Maker, (w: Widget) => w.ownerId, { selfKey: true })
	owner: Maker;

	@RelationId((w: Widget) => w.owner)
	ownerId: number;

	// The implicit loader needs an inverse side.
	@Field(() => Maker)
	@ManyToOne(() => Maker)
	@TypeormLoader()
	orphanOf: Maker;
}

export const misuseEntities = [Maker, Widget];
