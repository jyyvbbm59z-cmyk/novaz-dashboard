CREATE TABLE `puesta_baldas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mueble_id` integer NOT NULL,
	`nivel` integer,
	`estado` text,
	`repasada` text,
	`creado` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`mueble_id`) REFERENCES `muebles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `puesta_baldas_mueble_idx` ON `puesta_baldas` (`mueble_id`);--> statement-breakpoint
CREATE TABLE `puesta_zonas` (
	`zona_id` integer PRIMARY KEY NOT NULL,
	`tirado` text,
	`reforma` text,
	`terminada` text,
	FOREIGN KEY (`zona_id`) REFERENCES `zonas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `tareas_local` ADD `marca` integer;