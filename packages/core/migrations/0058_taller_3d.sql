ALTER TABLE `muebles` ADD `angulo` integer;
--> statement-breakpoint
ALTER TABLE `muebles` ADD `alto` real;
--> statement-breakpoint
ALTER TABLE `muebles` ADD `modelo` text;
--> statement-breakpoint
-- El plano pasa a ser el del visor 3D del taller, que es la referencia: medidas, zonas y muebles.
-- El cuarto del fondo es almacén y soldadura (la electrónica está en el altillo).
UPDATE `zonas` SET `codigo` = 'AM', `nombre` = 'Almacén y soldadura', `notas` = 'Cuarto cerrado; se entra por limpieza', `x` = 0, `y` = 12.02, `ancho` = 4.16, `alto` = 3.416 WHERE `codigo` = 'EL' AND NOT EXISTS (SELECT 1 FROM `zonas` WHERE `codigo` = 'AM');
--> statement-breakpoint
UPDATE `zonas` SET `x` = 0, `y` = 0, `ancho` = 4.02, `alto` = 4.72 WHERE `codigo` = 'EN';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 4.02, `y` = 0, `ancho` = 3.257, `alto` = 4.72 WHERE `codigo` = 'PM';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 0, `y` = 4.72, `ancho` = 4.02, `alto` = 7.3 WHERE `codigo` = 'Z1';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 4.02, `y` = 4.72, `ancho` = 3.257, `alto` = 6.83 WHERE `codigo` = 'Z2';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 4.16, `y` = 11.55, `ancho` = 3.117, `alto` = 3.886 WHERE `codigo` = 'LI';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 4.007, `y` = 15.726, `ancho` = 3.4, `alto` = 1.25 WHERE `codigo` = 'BA';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 3.624, `y` = 0, `ancho` = 3.6, `alto` = 4.72 WHERE `codigo` = 'AD';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 3.624, `y` = 4.72, `ancho` = 3.6, `alto` = 3.487 WHERE `codigo` = 'AE';
--> statement-breakpoint
UPDATE `zonas` SET `x` = 3.624, `y` = 8.207, `ancho` = 3.6, `alto` = 3.341 WHERE `codigo` = 'AA';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), `x` = 3.094, `y` = 5.222, `ancho` = 0.7, `fondo` = 0.46, `girado` = 1, `angulo` = 270, `alto` = NULL, `modelo` = 'carro_rojo' WHERE `codigo` = 'C2';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), `x` = 2.2, `y` = 7.854, `ancho` = 0.7, `fondo` = 0.46, `girado` = 1, `angulo` = 300, `alto` = 0.9, `modelo` = 'carro_rojo' WHERE `codigo` = 'C1';
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), 'C6', 'Carro de herramientas grande', 'carro', 0.32, 5.371, 1.0, 0.47, 1, 6, NULL, 120, 1.0, 'carro_rojo' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'C6');
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z2'), `x` = 6.782, `y` = 10.528, `ancho` = 0.9, `fondo` = 0.45, `girado` = 1, `angulo` = 270, `alto` = 1.8, `modelo` = 'armario_metalico' WHERE `codigo` = 'A1';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AM'), `x` = 3.057, `y` = 12.071, `ancho` = 0.8, `fondo` = 0.4, `girado` = 0, `angulo` = 0, `alto` = 1.8, `modelo` = 'gris', `nombre` = 'Estantería gris' WHERE `codigo` = 'E1';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AM'), `x` = 3.699, `y` = 12.471, `ancho` = 0.8, `fondo` = 0.4, `girado` = 1, `angulo` = 270, `alto` = 1.8, `modelo` = 'gris', `nombre` = 'Estantería gris' WHERE `codigo` = 'E2';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AM'), `x` = 0.057, `y` = 12.071, `ancho` = 3.0, `fondo` = 0.8, `girado` = 0, `angulo` = 0, `alto` = 0.9, `modelo` = 'banco', `nombre` = 'Banco de trabajo' WHERE `codigo` = 'B1';
--> statement-breakpoint
UPDATE `muebles` SET `niveles` = 2, `disposicion` = '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}' WHERE `codigo` = 'B1' AND NOT EXISTS (SELECT 1 FROM `articulos` WHERE `mueble_id` = `muebles`.`id`) AND NOT EXISTS (SELECT 1 FROM `contenedores` WHERE `mueble_id` = `muebles`.`id`);
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'PM'), `x` = 4.209, `y` = 0.422, `ancho` = 0.8, `fondo` = 0.4, `girado` = 1, `angulo` = 90, `alto` = 0.9, `modelo` = 'banco_claro', `nombre` = 'Banco pequeño' WHERE `codigo` = 'B2';
--> statement-breakpoint
UPDATE `muebles` SET `niveles` = 2, `disposicion` = '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}' WHERE `codigo` = 'B2' AND NOT EXISTS (SELECT 1 FROM `articulos` WHERE `mueble_id` = `muebles`.`id`) AND NOT EXISTS (SELECT 1 FROM `contenedores` WHERE `mueble_id` = `muebles`.`id`);
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'PM'), `x` = 4.658, `y` = 0.338, `ancho` = 0.8, `fondo` = 0.4, `girado` = 0, `angulo` = 5, `alto` = 0.9, `modelo` = 'banco_claro', `nombre` = 'Banco pequeño' WHERE `codigo` = 'B3';
--> statement-breakpoint
UPDATE `muebles` SET `niveles` = 2, `disposicion` = '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}' WHERE `codigo` = 'B3' AND NOT EXISTS (SELECT 1 FROM `articulos` WHERE `mueble_id` = `muebles`.`id`) AND NOT EXISTS (SELECT 1 FROM `contenedores` WHERE `mueble_id` = `muebles`.`id`);
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'PM'), `x` = 5.458, `y` = 0.238, `ancho` = 0.8, `fondo` = 0.4, `girado` = 0, `angulo` = 5, `alto` = 0.9, `modelo` = 'banco_claro', `nombre` = 'Banco pequeño' WHERE `codigo` = 'B4';
--> statement-breakpoint
UPDATE `muebles` SET `niveles` = 2, `disposicion` = '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}' WHERE `codigo` = 'B4' AND NOT EXISTS (SELECT 1 FROM `articulos` WHERE `mueble_id` = `muebles`.`id`) AND NOT EXISTS (SELECT 1 FROM `contenedores` WHERE `mueble_id` = `muebles`.`id`);
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z2'), 'B5', 'Banco pequeño', 'banco', 6.832, 8.928, 0.8, 0.4, 1, 2, '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}', 270, 0.9, 'banco_claro' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'B5');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z2'), 'B6', 'Banco pequeño', 'banco', 6.829, 9.728, 0.8, 0.4, 1, 2, '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}', 270, 0.9, 'banco_claro' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'B6');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'AM'), 'B7', 'Mesa de soldadura', 'banco', 0.774, 13.572, 1.2, 0.8, 0, 2, '{"filas":[{"alto":2,"cajones":1},{"alto":5,"cajones":1}],"nivel":"balda"}', 0, 0.9, 'soldadura' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'B7');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), 'A2', 'Atlanta · armario alto', 'armario', 2.765, 11.521, 0.711, 0.45, 0, 5, NULL, 180, 2.0, 'atlanta' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'A2');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), 'A3', 'Atlanta · módulo con puertas', 'armario', 2.019, 11.521, 0.747, 0.45, 0, 4, '{"filas":[{"alto":4,"cajones":1},{"alto":6,"cajones":1,"hueco":true},{"alto":4,"cajones":1,"aparte":true},{"alto":4,"cajones":1}]}', 180, 2.0, 'atlanta_modulo' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'A3');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), 'C4', 'Atlanta · módulo con cajones', 'cajonera', 1.272, 11.521, 0.747, 0.45, 0, 6, '{"filas":[{"alto":4,"cajones":1,"hueco":true},{"alto":6,"cajones":1,"hueco":true},{"alto":2,"cajones":1,"aparte":true},{"alto":2,"cajones":1},{"alto":2,"cajones":1},{"alto":2,"cajones":1}]}', 180, 2.0, 'atlanta_modulo' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'C4');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'Z1'), 'C5', 'Atlanta · módulo con cajones', 'cajonera', 0.525, 11.521, 0.747, 0.45, 0, 6, '{"filas":[{"alto":4,"cajones":1,"hueco":true},{"alto":6,"cajones":1,"hueco":true},{"alto":2,"cajones":1,"aparte":true},{"alto":2,"cajones":1},{"alto":2,"cajones":1},{"alto":2,"cajones":1}]}', 180, 2.0, 'atlanta_modulo' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'C5');
--> statement-breakpoint
INSERT INTO `muebles` (`zona_id`,`codigo`,`nombre`,`tipo`,`x`,`y`,`ancho`,`fondo`,`girado`,`niveles`,`disposicion`,`angulo`,`alto`,`modelo`) SELECT (SELECT `id` FROM `zonas` WHERE `codigo` = 'AM'), 'M1', 'Compresor', 'equipo', 3.057, 12.572, 0.6, 0.35, 1, 0, NULL, 270, 0.7, 'compresor' WHERE NOT EXISTS (SELECT 1 FROM `muebles` WHERE `codigo` = 'M1');
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 3.744, `y` = 8.372, `ancho` = 3.0, `fondo` = 0.03, `girado` = 1, `angulo` = 90, `alto` = 1.9, `modelo` = 'malla', `nombre` = 'Malla negra de 3 m' WHERE `codigo` = 'P1';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 4.974, `y` = 11.518, `ancho` = 2.0, `fondo` = 0.03, `girado` = 0, `angulo` = 180, `alto` = 1.9, `modelo` = 'malla', `nombre` = 'Malla negra del fondo' WHERE `codigo` = 'P2';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 5.027, `y` = 8.192, `ancho` = 2.0, `fondo` = 0.03, `girado` = 0, `angulo` = 180, `alto` = 1.9, `modelo` = 'malla', `nombre` = 'Malla negra de electrónica' WHERE `codigo` = 'P3';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 3.774, `y` = 8.622, `ancho` = 0.9, `fondo` = 0.4, `girado` = 1, `angulo` = 90, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA1';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 3.774, `y` = 9.522, `ancho` = 0.9, `fondo` = 0.4, `girado` = 1, `angulo` = 90, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA2';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 3.774, `y` = 10.422, `ancho` = 0.9, `fondo` = 0.4, `girado` = 1, `angulo` = 90, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA3';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 5.424, `y` = 11.118, `ancho` = 0.9, `fondo` = 0.4, `girado` = 0, `angulo` = 180, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA4';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 6.324, `y` = 11.087, `ancho` = 0.9, `fondo` = 0.4, `girado` = 0, `angulo` = 180, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA5';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 6.127, `y` = 8.222, `ancho` = 0.9, `fondo` = 0.4, `girado` = 0, `angulo` = 0, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA6';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AA'), `x` = 5.227, `y` = 8.222, `ancho` = 0.9, `fondo` = 0.4, `girado` = 0, `angulo` = 0, `alto` = 1.8, `modelo` = 'rack' WHERE `codigo` = 'EA7';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AE'), `x` = 6.724, `y` = 7.061, `ancho` = 1.0, `fondo` = 0.5, `girado` = 1, `angulo` = 270, `alto` = 1.8, `modelo` = 'balda' WHERE `codigo` = 'EA8';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AE'), `x` = 6.524, `y` = 5.372, `ancho` = 1.6, `fondo` = 0.7, `girado` = 1, `angulo` = 270, `alto` = 0.75, `modelo` = 'mesa' WHERE `codigo` = 'MA1';
--> statement-breakpoint
UPDATE `muebles` SET `zona_id` = (SELECT `id` FROM `zonas` WHERE `codigo` = 'AE'), `x` = 5.324, `y` = 7.222, `ancho` = 1.2, `fondo` = 0.6, `girado` = 0, `angulo` = 180, `alto` = 0.75, `modelo` = 'mesa' WHERE `codigo` = 'MA2';
--> statement-breakpoint
-- El Råskog no está en el visor, pero guarda cosas: se queda en la entrada.
UPDATE `muebles` SET `x` = 2.25, `y` = 3.3, `modelo` = 'raskog' WHERE `codigo` = 'C3';
--> statement-breakpoint
-- Lo que ya no existe se quita solo si está vacío.
DELETE FROM `muebles` WHERE `codigo` IN ('E3', 'E4') AND `nombre` = 'Estantería metálica Simonrack' AND NOT EXISTS (SELECT 1 FROM `articulos` WHERE `mueble_id` = `muebles`.`id`) AND NOT EXISTS (SELECT 1 FROM `contenedores` WHERE `mueble_id` = `muebles`.`id`);
--> statement-breakpoint
-- Cada cosa, en la zona de su mueble.
UPDATE `articulos` SET `zona_id` = (SELECT `zona_id` FROM `muebles` WHERE `muebles`.`id` = `articulos`.`mueble_id`) WHERE `mueble_id` IS NOT NULL;
