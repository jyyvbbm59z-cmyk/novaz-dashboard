CREATE TABLE `controles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`articulo_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`apta` integer DEFAULT true NOT NULL,
	`notas` text,
	`creado` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`articulo_id`) REFERENCES `articulos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `controles_articulo_idx` ON `controles` (`articulo_id`);--> statement-breakpoint
CREATE TABLE `equivalencias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`clave` text NOT NULL,
	`articulo_id` integer,
	`creado` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`articulo_id`) REFERENCES `articulos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `equivalencias_clave_unique` ON `equivalencias` (`clave`);--> statement-breakpoint
CREATE TABLE `faenas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`titulo` text NOT NULL,
	`vehiculo_id` integer,
	`procedimiento_ids` text DEFAULT '[]' NOT NULL,
	`plan_ids` text DEFAULT '[]' NOT NULL,
	`lineas` text DEFAULT '[]' NOT NULL,
	`cerrada` text,
	`creado` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`vehiculo_id`) REFERENCES `vehiculos`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `articulos` ADD `medidas` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `articulos` ADD `alias` text;--> statement-breakpoint
ALTER TABLE `articulos` ADD `control_meses` integer;--> statement-breakpoint
ALTER TABLE `articulos` ADD `caducidad` text;--> statement-breakpoint
ALTER TABLE `zonas` ADD `planta` integer DEFAULT 0 NOT NULL;