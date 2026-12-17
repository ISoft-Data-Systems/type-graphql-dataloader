import { Field, Int, ObjectType } from "type-graphql";
import {
	Column,
	Entity,
	JoinColumn,
	JoinTable,
	ManyToMany,
	ManyToOne,
	OneToMany,
	PrimaryColumn,
	PrimaryGeneratedColumn,
} from "typeorm";
import { TypeormLoader } from "../../../decorators/typeorm/TypeormLoader.js";

// Declared in dependency order: emitDecoratorMetadata reads a ToOne property's class at definition time, so a class
// referenced by a later class's ToOne property must come first (ToMany properties emit Array and are safe).

@ObjectType()
@Entity()
export class Zone {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	@Field(() => [Shelf])
	@OneToMany(() => Shelf, (s) => s.zone)
	@TypeormLoader()
	shelves: Shelf[];
}

// Composite primary key: the implicit loader takes its Brackets/orWhere branch when Shelf is the parent.
@ObjectType()
@Entity()
export class Shelf {
	@Field()
	@PrimaryColumn()
	warehouse: string;

	@Field(() => Int)
	@PrimaryColumn()
	shelfNo: number;

	@Field()
	@Column()
	name: string;

	@Field(() => [Bin])
	@OneToMany(() => Bin, (b) => b.shelf)
	@TypeormLoader()
	bins: Bin[];

	@Field(() => [Tag])
	@ManyToMany(() => Tag, (t) => t.shelves)
	@JoinTable()
	@TypeormLoader()
	tags: Tag[];

	@Field(() => Zone)
	@ManyToOne(() => Zone, (z) => z.shelves)
	@TypeormLoader()
	zone: Zone;
}

@ObjectType()
@Entity()
export class Bin {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	@Field(() => Shelf)
	@ManyToOne(() => Shelf, (s) => s.bins)
	@TypeormLoader()
	shelf: Shelf;
}

@ObjectType()
@Entity()
export class Tag {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	@Field(() => [Shelf])
	@ManyToMany(() => Shelf, (s) => s.tags)
	@TypeormLoader()
	shelves: Shelf[];
}

// Explicit loader to a composite-PK target, which the library rejects.
@ObjectType()
@Entity()
export class Crate {
	@Field(() => Int)
	@PrimaryGeneratedColumn()
	id: number;

	@Field()
	@Column()
	name: string;

	@Column()
	shelfWarehouse: string;

	@Column()
	shelfShelfNo: number;

	@Field(() => Shelf)
	@ManyToOne(() => Shelf)
	@JoinColumn([
		{ name: "shelfWarehouse", referencedColumnName: "warehouse" },
		{ name: "shelfShelfNo", referencedColumnName: "shelfNo" },
	])
	@TypeormLoader(() => Shelf, (c: Crate) => [c.shelfWarehouse, c.shelfShelfNo])
	shelf: Shelf;
}

export const compositeEntities = [Zone, Shelf, Bin, Tag, Crate];
