CREATE TABLE `cierres` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fecha` text NOT NULL,
	`basura` integer DEFAULT false NOT NULL,
	`fuera` integer DEFAULT 0 NOT NULL,
	`creado` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cierres_fecha_unique` ON `cierres` (`fecha`);--> statement-breakpoint
ALTER TABLE `faenas` ADD `falta` text;--> statement-breakpoint
ALTER TABLE `faenas` ADD `no_arrancar` integer DEFAULT false NOT NULL;