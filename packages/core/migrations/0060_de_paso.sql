ALTER TABLE `articulos` ADD `paso` text;--> statement-breakpoint
ALTER TABLE `articulos` ADD `hasta` text;--> statement-breakpoint
ALTER TABLE `articulos` ADD `pendiente_id` integer REFERENCES pendientes(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `faenas` ADD `pendiente_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `faenas` ADD `fecha` text;