// Lo que hay en el taller además de los muebles con herramientas: instalaciones, luces y mobiliario.
// Sale del visor 3D del taller, pasado a metros y a las coordenadas del plano (ver PLANO_LOCAL). Se dibuja en el plano y en el 3D,
// y las rutas lo rodean. Los muebles que guardan cosas no van aquí: están en la tabla `muebles`.

export interface ObjetoTaller {
	tipo: string;
	/** Centro en el plano. */
	x: number;
	y: number;
	ancho: number;
	fondo: number;
	alto: number;
	/** Hacia dónde mira: 0 = al fondo, 90 = a la derecha, 180 = a la fachada, 270 = a la izquierda. */
	angulo: number;
	planta: number;
	/** Altura desde el suelo de su planta. */
	z: number;
	color: string;
}

const DATOS: [string, number, number, number, number, number, number, number, number, string][] = [
	['extintor', 0.135, 2.103, 0.18, 0.18, 0.55, 90, 0, 0.65, '#c8102e'],
	['extintor', 3.999, 13.585, 0.18, 0.18, 0.55, 270, 0, 0.65, '#c8102e'],
	['caja', 0.874, 15.351, 0.45, 0.15, 0.55, 180, 0, 1.4, '#e6e7e8'],
	['sofa', 5.624, 0.922, 2, 0.9, 0.85, 0, 1, 0, '#6b3e26'],
	['mesa', 5.274, 2.072, 1, 0.55, 0.45, 180, 1, 0, '#8a6a4a'],
	['frigorifico', 6.949, 1.672, 0.6, 0.65, 0.85, 270, 1, 0, '#eeeeec'],
	['microondas', 7.034, 1.722, 0.5, 0.38, 0.3, 270, 1, 0.85, '#2f3337'],
	['silla', 6.174, 6.172, 0.6, 0.6, 1, 90, 1, 0, '#2d3135'],
	['impresora', 5.574, 7.522, 0.4, 0.4, 0.48, 180, 1, 0.75, '#2a2d31'],
	['cristal', 0.01, 10.022, 2.5, 0.02, 0.8, 90, 0, 1.1, '#cfe8ea'],
	['frigorifico', 6.952, 12.272, 0.6, 0.65, 1.75, 270, 0, 0, '#eeeeec'],
	['lavadora', 6.987, 12.882, 0.6, 0.58, 0.85, 270, 0, 0, '#f2f3f4'],
	['encimera', 6.977, 13.674, 2.184, 0.6, 0.04, 270, 0, 0.86, '#d8b981'],
	['caja', 7.074, 12.772, 0.32, 0.26, 0.26, 270, 0, 0.9, '#b9bdc1'],
	['papelera', 6.977, 14.222, 0.55, 0.55, 0.75, 0, 0, 0, '#1d1f21'],
	['lavabo', 5.224, 16.736, 0.8, 0.46, 0.86, 180, 0, 0, '#3a4448'],
	['espejo', 5.174, 16.956, 0.8, 0.02, 0.6, 180, 0, 1.15, '#c9d3d8'],
	['inodoro', 4.384, 16.641, 0.38, 0.65, 0.8, 180, 0, 0, '#f6f6f4'],
	['ducha', 6.946, 16.346, 0.9, 1.24, 0.04, 0, 0, 0, '#f4f4f2'],
	['downlight', 4.724, 16.34, 0.09, 0.09, 0.04, 0, 0, 2.45, '#f2f2f2'],
	['downlight', 6.624, 16.34, 0.09, 0.09, 0.04, 0, 0, 2.45, '#f2f2f2'],
	['campana', 1.924, 2.772, 0.3, 0.3, 0.2, 0, 0, 3.5, '#2b2e31'],
	['campana', 1.924, 6.572, 0.3, 0.3, 0.2, 0, 0, 3.5, '#2b2e31'],
	['campana', 1.924, 10.172, 0.3, 0.3, 0.2, 0, 0, 3.5, '#2b2e31'],
	['panelLed', 5.424, 3.072, 0.6, 0.6, 0.03, 0, 1, 1.86, '#e9eaeb'],
	['panelLed', 5.424, 6.472, 0.6, 0.6, 0.03, 0, 1, 1.86, '#e9eaeb'],
	['panelLed', 5.424, 9.872, 0.6, 0.6, 0.03, 0, 1, 1.86, '#e9eaeb'],
	['carril', 2.068, 13.543, 3, 2, 0.08, 0, 0, 2.32, '#16181a'],
	['campana', 5.924, 13.572, 0.3, 0.3, 0.2, 0, 0, 3.5, '#2b2e31'],
	['tira', 3.654, 6.007, 11.022, 0.02, 0.015, 90, 0, 1.9, '#2b2e31'],
	['tira', 0.03, 2.931, 3.242, 0.02, 0.015, 90, 0, 1.035, '#2b2e31'],
	['tira', 0.03, 6.514, 3.105, 0.02, 0.015, 90, 0, 1.035, '#2b2e31'],
	['tira', 0.03, 10.039, 3.124, 0.02, 0.015, 90, 0, 1.035, '#2b2e31'],
	['tira', 7.247, 2.588, 3.847, 0.02, 0.015, 270, 0, 1.035, '#2b2e31'],
	['tira', 7.247, 6.484, 3.115, 0.02, 0.015, 270, 0, 1.035, '#2b2e31'],
	['tira', 7.247, 10.09, 2.755, 0.02, 0.015, 270, 0, 1.035, '#2b2e31'],
	['tira', 4.562, 15.426, 0.666, 0.02, 0.015, 180, 0, 1.035, '#2b2e31'],
	['tira', 6.3, 15.426, 1.363, 0.02, 0.015, 180, 0, 1.035, '#2b2e31'],
	['tiraVertical', 3.834, 4.532, 0.02, 0.02, 1.8, 0, 0, 0.05, '#2b2e31'],
	['tiraVertical', 3.834, 4.532, 0.02, 0.02, 1.8, 0, 1, 0.05, '#2b2e31'],
	['tiraVertical', 3.834, 8.061, 0.02, 0.02, 1.8, 0, 0, 0.05, '#2b2e31'],
	['tiraVertical', 3.834, 8.061, 0.02, 0.02, 1.8, 0, 1, 0.05, '#2b2e31'],
	['tiraVertical', 3.834, 11.594, 0.02, 0.02, 1.8, 0, 0, 0.05, '#2b2e31'],
	['tiraVertical', 3.834, 11.594, 0.02, 0.02, 1.8, 0, 1, 0.05, '#2b2e31'],
	['hexagonos', 5.624, 2.727, 2.425, 2.52, 0.03, 0, 0, 1.88, '#f4f6f8'],
	['hexagonos', 5.624, 6.187, 1.7, 1.68, 0.03, 0, 0, 1.88, '#f4f6f8'],
	['hexagonos', 5.624, 9.72, 1.7, 1.68, 0.03, 0, 0, 1.88, '#f4f6f8'],
	['downlight', 5.574, 16.34, 0.09, 0.09, 0.04, 0, 0, 2.45, '#f2f2f2'],
	['lamas', 5.626, 0.184, 2.4, 0.04, 1.8, 5.62, 1, 0, '#8b5e34'],
	['neon', 5.63, 0.226, 0.9, 0.04, 0.26, 5.62, 1, 1.35, '#1d1f21'],
	['aplique', 4.638, 0.402, 0.16, 0.2, 0.26, 5.62, 1, 1.3, '#1d1f21'],
	['aplique', 6.638, 0.206, 0.16, 0.2, 0.26, 5.62, 1, 1.3, '#1d1f21'],
	['alfombra', 5.324, 2.022, 2, 1.4, 0.008, 0, 1, 0, '#7e2b27'],
	['sillon', 4.324, 2.072, 0.85, 0.85, 0.8, 90, 1, 0, '#6b3e26'],
	['lampara', 4.124, 1.322, 0.45, 0.45, 1.55, 0, 1, 0, '#1d1f21'],
	['expositor', 7.152, 3.272, 2, 0.25, 1.25, 270, 1, 0.35, '#1b1c1e'],
	['cartel', 7.264, 5.822, 0.5, 0.025, 0.7, 270, 1, 1, '#1d1f21'],
	['cartel', 7.264, 6.522, 0.5, 0.025, 0.7, 270, 1, 1, '#7a5230'],
	['planta', 6.874, 1.122, 0.5, 0.5, 1.3, 0, 1, 0, '#3d5a3a'],
	['chapa', 0.022, 2.931, 3.282, 0.045, 1.03, 90, 0, 0, '#383e42'],
	['chapa', 0.022, 6.514, 3.145, 0.045, 1.03, 90, 0, 0, '#383e42'],
	['chapa', 0.022, 10.039, 3.164, 0.045, 1.03, 90, 0, 0, '#383e42'],
	['chapa', 7.255, 2.588, 3.887, 0.045, 1.03, 270, 0, 0, '#383e42'],
	['chapa', 7.255, 6.484, 3.155, 0.045, 1.03, 270, 0, 0, '#383e42'],
	['chapa', 7.255, 10.089, 2.795, 0.045, 1.03, 270, 0, 0, '#383e42']
];

export const OBJETOS_TALLER: ObjetoTaller[] = DATOS.map(([tipo, x, y, ancho, fondo, alto, angulo, planta, z, color]) => ({ tipo, x, y, ancho, fondo, alto, angulo, planta, z, color }));

/** Los que están en el suelo y no se atraviesan andando (la silla se aparta). */
const SOLIDOS = new Set(['sofa', 'mesa', 'frigorifico', 'lavadora', 'encimera', 'papelera', 'lavabo', 'inodoro', 'sillon', 'lampara', 'expositor', 'planta']);
export const esSolido = (o: ObjetoTaller) => SOLIDOS.has(o.tipo);
/** Los que se dibujan en el plano (sin luces, chapas ni cuadros). */
export const enPlano = (o: ObjetoTaller) => esSolido(o) || o.tipo === 'silla' || o.tipo === 'alfombra' || o.tipo === 'ducha';
