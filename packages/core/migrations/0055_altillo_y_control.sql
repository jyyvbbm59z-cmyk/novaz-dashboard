-- El altillo como segunda planta (medidas del visor 3D del taller), la revisión de las dinamométricas
-- y con qué se hace aquí lo que piden los procedimientos. Todo por nombre y sin pisar lo que ya haya.
UPDATE `articulos` SET `tipo` = 'herramienta' WHERE `tipo` NOT IN ('herramienta', 'recambio', 'consumible');
--> statement-breakpoint
INSERT INTO `zonas` (`codigo`,`nombre`,`color`,`x`,`y`,`ancho`,`alto`,`notas`,`orden`,`planta`) SELECT 'AD','Altillo · descanso','#4aa3c0',3.4,0.2,3.77,4.4,'Sofá y zona de estar',7,1 WHERE NOT EXISTS (SELECT 1 FROM `zonas` WHERE `codigo`='AD');
--> statement-breakpoint
INSERT INTO `zonas` (`codigo`,`nombre`,`color`,`x`,`y`,`ancho`,`alto`,`notas`,`orden`,`planta`) SELECT 'AE','Altillo · electrónica','#a06fbf',3.4,4.6,3.77,3.3,'Bancada de electrónica y mesa auxiliar',8,1 WHERE NOT EXISTS (SELECT 1 FROM `zonas` WHERE `codigo`='AE');
--> statement-breakpoint
INSERT INTO `zonas` (`codigo`,`nombre`,`color`,`x`,`y`,`ancho`,`alto`,`notas`,`orden`,`planta`) SELECT 'AA','Altillo · almacén','#7d8f4e',3.4,7.9,3.77,3.56,'Estanterías de almacén, junto a la escalera',9,1 WHERE NOT EXISTS (SELECT 1 FROM `zonas` WHERE `codigo`='AA');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA1','Estantería del altillo','estanteria',3.57,8.52,0.9,0.4,1,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA1');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA2','Estantería del altillo','estanteria',3.57,9.43,0.9,0.4,1,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA2');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA3','Estantería del altillo','estanteria',3.57,10.33,0.9,0.4,1,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA3');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA4','Estantería del altillo','estanteria',5.31,11.03,0.9,0.4,0,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA4');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA5','Estantería del altillo','estanteria',6.25,11.00,0.9,0.4,0,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA5');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA6','Estantería del altillo','estanteria',6.05,8.12,0.9,0.4,0,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA6');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA7','Estantería del altillo','estanteria',5.10,8.12,0.9,0.4,0,5,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AA' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA7');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'EA8','Balda de electrónica','estanteria',6.66,6.95,1.0,0.5,1,3,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AE' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='EA8');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'MA1','Bancada de electrónica','banco',6.46,5.25,1.6,0.7,1,3,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AE' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='MA1');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`notas`) SELECT `id`,'MA2','Mesa auxiliar','banco',5.21,7.11,1.2,0.6,0,1,'Del visor 3D del taller' FROM `zonas` WHERE `codigo`='AE' AND `planta`=1 AND NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo`='MA2');
--> statement-breakpoint
UPDATE `articulos` SET `control_meses` = 12 WHERE `control_meses` IS NULL AND `tipo` = 'herramienta' AND `nombre` LIKE '%dinamom%trica%';
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('aceite de motor espeso',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('bandeja',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('bandeja de aceite',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('bote',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('botella de gasolina auxiliar',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('caballete central',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('embudo',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('esquema de la seccion 9.5',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('manguito transparente',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('puntas finas para pinchar por detras',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('queroseno y brocha',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('tapones para las tomas de vacio',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('tarjeta de codigo',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('trapos',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) VALUES ('dot 4 nuevo',NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'vacuometro 09913-13121', min(`id`) FROM `articulos` WHERE `nombre`='Sincronizador de carburadores' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'destornillador', min(`id`) FROM `articulos` WHERE `nombre`='Juego de destornilladores PH y planos (bandeja C1)' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'destornillador plano', min(`id`) FROM `articulos` WHERE `nombre`='Juego de destornilladores PH y planos (bandeja C1)' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'llave de bujias', min(`id`) FROM `articulos` WHERE `nombre`='Llave de bujías tubular' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'llave de bujias 09930-10121', min(`id`) FROM `articulos` WHERE `nombre`='Llave de bujías tubular' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'llaves fijas', min(`id`) FROM `articulos` WHERE `nombre`='Juego de llaves combinadas de carraca 8–22 mm (bandeja C1)' HAVING count(*) > 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `equivalencias` (`clave`,`articulo_id`) SELECT 'llave del purgador', min(`id`) FROM `articulos` WHERE `nombre`='Juego de llaves combinadas de carraca 8–22 mm (bandeja C1)' HAVING count(*) > 0;
