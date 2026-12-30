CREATE TABLE `jarvis_fallos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`usuario_id` integer DEFAULT 0 NOT NULL,
	`motivo` text NOT NULL,
	`dicho` text NOT NULL,
	`respuesta` text DEFAULT '' NOT NULL,
	`pasos` text DEFAULT '[]' NOT NULL,
	`nota` text,
	`revisado` integer DEFAULT false NOT NULL,
	`creado` text DEFAULT (datetime('now')) NOT NULL
);
