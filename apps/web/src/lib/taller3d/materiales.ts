// Los materiales del taller: hormigón pulido, madera, chapa pintada, acero… Las texturas no se descargan: las dibuja la
// tarjeta gráfica al abrir (una capa por material, todas en una sola textura) y se repiten sin que se note la junta.
import { Color, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, RepeatWrapping, ShaderMaterial, Vector2, Vector4, WebGLArrayRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { CAPAS, type Capa } from './piezas';

/** Metros que mide el dibujo, metal, rugosidad (× la de la textura) y relieve. */
const FICHA: Record<Capa, [number, number, number, number]> = {
	pintura: [1.4, 0, 1, 0.35],
	hormigon: [3.4, 0, 1, 0.25],
	madera: [1.3, 0, 1, 0.5],
	chapa: [0.3, 0, 1, 0.12],
	acero: [0.35, 1, 1, 0.15],
	goma: [0.25, 0, 1, 0.6],
	cuero: [0.45, 0, 1, 1],
	espuma: [0.2, 0, 1, 0.7],
	asfalto: [1.6, 0, 1, 1]
};
const N = CAPAS.length;
const T = 512;

const DIBUJO = /* glsl */ `
precision highp float;
uniform float capa;
varying vec2 u;
float azar(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// Ruido que se repite cada «per» celdas
float ruido(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
	vec2 a=mod(i,per), b=mod(i+1.,per);
	return mix(mix(azar(a),azar(vec2(b.x,a.y)),f.x),mix(azar(vec2(a.x,b.y)),azar(b),f.x),f.y); }
float nubes(vec2 p, vec2 per){ float s=0., k=.5; for(int i=0;i<6;i++){ s+=k*ruido(p*per+float(i)*per,per); per*=2.; k*=.5; } return s; }
float celdas(vec2 p, float per){ p*=per; vec2 i=floor(p), f=fract(p); float a=9., b=9.;
	for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,per); vec2 o=vec2(azar(c),azar(c+17.3)); float d=length(g+o-f); if(d<a){b=a;a=d;} else b=min(b,d); }
	return b-a; }
// x = relieve, y = tono (0,5 = igual), z = rugosidad
vec3 mira(vec2 p){
	p=fract(p);
	if(capa<.5){ float n=nubes(p,vec2(5.)), g=ruido(p*180.,vec2(180.)); return vec3(n*.5+g*.35, .5+(n-.5)*.07, .86+g*.08); }
	if(capa<1.5){
		float n=nubes(p,vec2(3.)), m=nubes(p+.37,vec2(9.)), g=ruido(p*230.,vec2(230.));
		float mancha=smoothstep(.52,.72,nubes(p+.71,vec2(4.)));
		float poro=smoothstep(.965,1.,ruido(p*250.,vec2(250.)));
		return vec3(-poro*.35+g*.05, .5+(n-.5)*.13+(m-.5)*.1+(g-.5)*.05-mancha*.02-poro*.07, .3+(m-.5)*.34+mancha*.1+poro*.2); }
	if(capa<2.5){
		vec2 q=vec2(p.x,p.y+ (nubes(p,vec2(2.,3.))-.5)*.09);
		float anillo=nubes(q,vec2(1.,14.)), fibra=ruido(p*vec2(14.,300.),vec2(14.,300.)), v=.5+.5*sin((q.y*11.+anillo*2.2)*6.2832);
		float poro=smoothstep(.78,.95,ruido(p*vec2(26.,220.),vec2(26.,220.)));
		return vec3(-poro*.6+fibra*.2, .5+(anillo-.5)*.34+(v-.5)*.09+(fibra-.5)*.1-poro*.07, .5+fibra*.14+poro*.15); }
	if(capa<3.5){ float n=ruido(p*60.,vec2(60.)), g=nubes(p,vec2(3.)); return vec3(n, .5+(g-.5)*.03, .3+(g-.5)*.12); }
	if(capa<4.5){ float r=ruido(p*vec2(3.,320.),vec2(3.,320.))*.6+ruido(p*vec2(9.,150.),vec2(9.,150.))*.4, g=nubes(p,vec2(3.)); return vec3(r*.6, .5+(r-.5)*.1, .27+r*.12+(g-.5)*.1); }
	if(capa<5.5){ float g=ruido(p*200.,vec2(200.)), n=nubes(p,vec2(4.)); return vec3(g*.6, .5+(n-.5)*.14, .74+g*.12); }
	if(capa<6.5){ float d=celdas(p,42.), n=nubes(p,vec2(3.)); return vec3(smoothstep(0.,.35,d)*.8+n*.5, .5+(n-.5)*.22-(1.-smoothstep(0.,.2,d))*.05, .42+(n-.5)*.2+(1.-smoothstep(0.,.3,d))*.2); }
	if(capa<7.5){ float d=celdas(p,90.), g=ruido(p*250.,vec2(250.)); return vec3(-smoothstep(.25,.5,d)*.5+g*.3, .5-(smoothstep(.3,.6,d))*.05+(g-.5)*.06, .95); }
	float d=celdas(p,70.), n=nubes(p,vec2(3.)), g=ruido(p*200.,vec2(200.)); return vec3(d*.9, .5+(g-.5)*.22+(n-.5)*.18, .9);
}
void main(){
	vec3 m=mira(u); float e=1./${T}.;
	vec2 d=vec2(mira(u+vec2(e,0.)).x-mira(u-vec2(e,0.)).x, mira(u+vec2(0.,e)).x-mira(u-vec2(0.,e)).x);
	gl_FragColor=vec4(clamp(.5-d*.9,0.,1.), m.z, m.y);
}`;

export function texturas(r: WebGLRenderer) {
	const rt = new WebGLArrayRenderTarget(T, T, N, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()) });
	const m = new ShaderMaterial({ uniforms: { capa: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: DIBUJO, depthTest: false, depthWrite: false });
	const plano = new Mesh(new PlaneGeometry(2, 2), m);
	plano.frustumCulled = false;
	const cam = new OrthographicCamera();
	for (let i = 0; i < N; i++) {
		m.uniforms.capa.value = i;
		r.setRenderTarget(rt, i);
		r.render(plano, cam);
	}
	r.setRenderTarget(null);
	m.dispose();
	plano.geometry.dispose();
	return rt;
}

/** Lo que comparten todas las superficies en cada momento. */
export const comunes = (acento: Color) => ({
	uTexturas: { value: null as Texture | null },
	/** Luz que viaja: x, y, z e intensidad. */
	uLuz: { value: new Vector4() },
	uAcento: { value: acento },
	/** Franja de luz que barre el taller: dónde va y cuánta. */
	uBarrido: { value: new Vector2(0, 0) },
	/** Todo lo que quede más cerca que esto no se pinta (para ver el mueble sin nada delante). */
	uCorte: { value: 0 },
	/** Lo que se refleja en el suelo pulido, y el tamaño de la imagen. */
	uEspejo: { value: null as Texture | null },
	uPantalla: { value: new Vector2(1, 1) }
});
export type Comunes = ReturnType<typeof comunes>;
export interface Propios {
	uHorno: { value: Texture | null };
	uBrillo: { value: number };
	uCortable: { value: number };
	/** Cuánto hay de ella: al irse se deshace en grano, sin volverse de cristal. */
	uVista: { value: number };
}
export type Superficie = MeshStandardMaterial & { propios: Propios };

/** Un material para mallas de `Lote`: color y tipo por vértice, luz del mapa ya calculado y reflejos del propio taller. */
export function superficie(com: Comunes, o: { cortable?: boolean; espejo?: boolean; horno?: Propios['uHorno'] } = {}): Superficie {
	const m = new MeshStandardMaterial({ vertexColors: true }) as Superficie;
	m.propios = { uHorno: o.horno ?? { value: null }, uBrillo: { value: 1 }, uCortable: { value: o.cortable === false ? 0 : 1 }, uVista: { value: 1 } };
	m.userData.capa = true;
	m.customProgramCacheKey = () => (o.espejo ? 'taller-espejo' : 'taller');
	m.onBeforeCompile = (s) => {
		Object.assign(s.uniforms, com, m.propios);
		s.vertexShader = s.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 metros; attribute vec2 enLuz; attribute float capa;\nvarying vec2 vMetros; varying vec2 vEnLuz; varying vec3 vMundo; flat varying int vCapa;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetros=metros; vEnLuz=enLuz; vCapa=int(capa+.5); vMundo=(modelMatrix*vec4(position,1.)).xyz;');
		s.fragmentShader = s.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				precision highp sampler2DArray;
				uniform sampler2DArray uTexturas; uniform sampler2D uHorno; uniform vec4 uLuz; uniform vec3 uAcento; uniform vec2 uBarrido;
				uniform sampler2D uEspejo; uniform vec2 uPantalla;
				uniform float uCorte, uBrillo, uCortable, uVista;
				varying vec2 vMetros; varying vec2 vEnLuz; varying vec3 vMundo; flat varying int vCapa;
				const vec4 FICHA[${N}]=vec4[${N}](${CAPAS.map((c) => `vec4(${FICHA[c].map((x) => x.toFixed(3)).join()})`).join()});`
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				float grano=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
				if(uVista<1. && grano>=uVista) discard;
				if(uCortable>.5 && vViewPosition.z < uCorte - grano*.008) discard;
				vec4 ficha=FICHA[vCapa];
				vec4 tx=texture(uTexturas,vec3(vMetros/ficha.x,float(vCapa)));
				diffuseColor.rgb*=tx.a*2.;`
			)
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tx.b*ficha.z,.05,1.);')
			.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=ficha.y;')
			.replace(
				'#include <normal_fragment_maps>',
				`{ // Relieve sin tangentes: se sacan de cómo cambian los metros en pantalla
					vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition); vec2 s=dFdx(vMetros), t=dFdy(vMetros);
					vec3 bp=cross(b,normal), ap=cross(normal,a);
					vec3 T=bp*s.x+ap*t.x, B=bp*s.y+ap*t.y; float k=max(dot(T,T),dot(B,B));
					if(k>0.){ k=inversesqrt(k); vec2 r=(tx.rg-.5)*2.*ficha.w; normal=normalize(normal+T*k*r.x+B*k*r.y); }
				}`
			)
			.replace(
				'#include <lights_fragment_maps>',
				`vec3 horno=texture2D(uHorno,vEnLuz).rgb*uBrillo;
				irradiance+=horno*PI;
				vec3 haciaLuz=(viewMatrix*vec4(uLuz.xyz,1.)).xyz+vViewPosition; float dl=length(haciaLuz);
				irradiance+=uAcento*uLuz.w*(max(dot(geometryNormal,haciaLuz/dl),0.)*.8+.2)/(.12+dl*dl);
				float fr=(vMundo.z-uBarrido.x); irradiance+=uAcento*uBarrido.y*exp(-fr*fr*(fr>0.?14.:1.6));
				${
					o.espejo
						? `vec2 pe=gl_FragCoord.xy/uPantalla; pe.x=1.-pe.x; pe+=(tx.rg-.5)*.05; if(vMundo.y>-.01) radiance+=texture2D(uEspejo,pe,material.roughness*7.).rgb;`
						: `#ifdef USE_ENVMAP
					radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*min(dot(horno,vec3(.45)),1.3);
				#endif`
				}`
			);
	};
	return m;
}
