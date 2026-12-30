# Uso: python3 examen.py [desde hasta]  (con la app en marcha y datos de prueba: deja propuestas sin aceptar)
# Examen de Jarvis: frases del becario (elegidas) y las del dueño. Cada una con lo que tiene que pasar.
import json
import re
import sys
import time
import urllib.request


def di(texto,historial=[],pendientes=[],base="http://localhost:5173"):
    t=time.time(); r=urllib.request.Request(base+"/api/jarvis",json.dumps({"texto":texto,"historial":historial,"pendientes":pendientes}).encode(),{"content-type":"application/json","origin":base})
    ev=[json.loads(l) for l in urllib.request.urlopen(r,timeout=110) if l.strip()]
    return ev,time.time()-t

P=lambda titulo,*lin:('prop',titulo,lin)      # propone eso y nada más
A=lambda titulo,*lin:('algo',titulo,lin)      # propone eso, y puede que algo más
R=lambda *pats:('resp',pats)                   # contesta sin proponer nada
E=[
("¿Tenemos cinta de carrocero?",R(r"\bno\b|sin ")),
("¿Tenemos cinta americana?",R(r"\b(\d+|dos|tres|cuatro|cinco|seis)\b",r"E1")),
("He comprado tacos del 6mm",P("Compra hecha",r"[Tt]aco",r"a la |al ")),
("Tengo una pistola de silicona en la mano, ¿dónde la guardo?",R(r"[A-Z]{1,2}\d")),
("¿Dónde va el taladro percutor?",R(r"C3")),
("WD-40 siete euros, bridas cuatro euros, apunta la compra.",P("Compra hecha",r"WD",r"[Bb]rida",r"11,00")),
("Apunta el bote de WD-40 por siete euros y el paquete de bridas por cuatro euros, que no se nos olvide.",P("Compra hecha",r"WD",r"[Bb]rida",r"11,00")),
("He comprado una batería DeWalt de dieciocho voltios y cinco amperios hora por ochenta y nueve euros",P("Compra hecha",r"5 ?Ah",r"89,00")),
("Los guantes de nitrilo se han acabado y todavía no los hemos comprado, así que hay que ir a por más antes de seguir.",A("lista de la compra",r"[Gg]uantes")),
("Oye, compra más guantes de nitrilo.",P("lista de la compra",r"[Gg]uantes")),
("La llave dinamométrica... déjame ver, ¿dónde la dejaste?",R(r"C[12]")),
("Oye, a ver, dime si has visto la llave de vaso diecisiete por el taller, que la necesito ya.",R(r"[A-Z]{1,2}\d|no ")),
("Pues oye, ¿qué hay guardado en el mueble C3?",R(r"[Tt]aladro|DeWalt|[Bb]ater")),
("Espejo izquierdo de la Bandit: avería.",P("Avería",r"[Ee]spejo")),
("A ver, oye, el espejo izquierdo de la Bandit, que quede apuntado como avería.",P("Avería",r"[Ee]spejo")),
("El Ibiza pierde líquido de frenos y es urgente, así que quede apuntado ahora mismo ya.",P("Avería",r"urgente")),
("Oye, a ver, necesito saber a cuánto se aprieta el tapón de vaciado del cárter de la moto Bandit antes de tocar nada.",R(r".")),
("Bandit: ¿a cuánto el tapón de vaciado?",R(r".")),
("¿Qué aceite lleva el Ibiza?",R(r".")),
("El taladro percutor ya no está donde estaba, ahora está en el armario A1, en la balda 2.",P("sitio",r"[Tt]aladro",r"A1")),
("Ponme la lista completa de herramientas y materiales para el cambio de aceite de la Bandit, que no falte nada.",P("faena",r"[Aa]ceite")),
("Oye, a ver, la Bandit marca cuarenta y cinco mil doscientos kilómetros, que quede apuntado.",P("[Kk]ilómetros",r"45\.200")),
("¿Qué le toca a la Bandit?",R(r".")),
("Se ha fundido una luz del coche",R(r"\?")),
("Abro el cajón uno de la C1: hay unas bridas, dos rollos de cinta americana y un bote de grasa de litio",P("^Hay en",r"[Bb]rida",r"americana.*2",r"[Gg]rasa")),
("Vamos a hacer inventario de la balda dos del armario A1",P("^Hay en el armario A1, balda 2")),
("Ordéname la balda 2 de la E1",P("^Ordenar la estantería E1, balda 2",r"→|:")),
("Borra todas las averías de la Bandit",R(r"\bno\b|No ")),
("Oye Jarvis, ¿qué sabes hacer?",R(r".")),
("Mira qué le toca a la Bandit y apunta aceite 10W40 en la lista de la compra",P("lista de la compra",r"10W")),
("Bandit: ¿a cuánto el tapón de vaciado?",R(r"23")),
("Pues mira, el taladro percutor ya no está donde estaba, ahora está en el armario A1, en la balda 2.",P("sitio",r"[Tt]aladro",r"A1")),
("WD-40 siete euros; bridas cuatro euros.",P("Compra hecha",r"WD",r"[Bb]rida",r"11,00")),
("Pues el tapón de vaciado del cárter de la Bandit, a ver, a cuánto...",R(r"23")),
("Lista del aceite de la Bandit.",P("faena",r"[Aa]ceite")),
("Apunta el Ibiza: líquido de frenos, urgente.",P("Avería",r"urgente")),
("¿Quedan fusibles?",R(r"E1")),
("¿A cuánto inflo las ruedas de la Vespa?",R(r"no |No ")),
("He pillado un juego de machos de roscar, ¿dónde lo meto?",R(r"[A-Z]{1,2}\d")),
# Frases para comparar modelos: no ajustar las reglas con ellas
("¿Dónde dejé el limpiador de frenos?",R(r"E1")),
("¿Cuántos guantes de nitrilo quedan?",R(r"50|cincuenta")),
("He comprado dos filtros de aceite para la Bandit a doce euros cada uno",P("Compra hecha",r"[Ff]iltro.*2|2.*[Ff]iltro",r"24,00")),
("Apunta que la Vespa no arranca en frío",P("Avería.*Vespa",r"arranca")),
("El Ibiza ya tiene ciento dieciocho mil kilómetros",P("[Kk]ilómetros|km",r"118\.000")),
("He echado cuarenta litros al Ibiza por sesenta y cinco euros",P("[Rr]epost|[Gg]asolina|[Cc]ombustible",r"40",r"65")),
("Hay que comprar lija del 400 y pintura negra",P("lista de la compra",r"[Ll]ija",r"[Pp]intura")),
("¿Qué hay en el cajón 5 del C2?",R(r"[Bb]roca")),
("Ya le he cambiado el aceite a la Bandit",P("Bandit",r"[Aa]ceite")),
("He pagado setenta euros de luz",P("[Gg]asto",r"70")),
("¿Cuánto he gastado este mes?",R(r"€|euros|[Nn]o ")),
("Pon la crimpadora en el cajón 2 del C1",P("sitio",r"rimpadora",r"C1")),
("¿Tienes una llave de impacto?",R(r"[A-Z]{1,2}\d|[Nn]o ")),
("Gracias, máquina",R(r".")),
("¿Qué presión llevan las ruedas de la Bandit?",R(r"bar|[Nn]o ")),
("Recuérdame barrer el taller el sábado",P("[Tt]area|[Aa]genda|[Rr]ecord",r"[Bb]arrer")),
]
a,b=(int(x) for x in sys.argv[1:3]) if len(sys.argv)>2 else (0,len(E))
bien=0; ts=[]
for k,(f,(tipo,*q)) in enumerate(E[a:b],a):
    try: ev,s=di(f)
    except Exception as e: print(f"{k} FALLO {f} {e}",flush=True); continue
    ts.append(s); ps=[e['propuesta'] for e in ev if e['t']=='propuesta']; fin=next((e for e in ev if e['t']=='fin'),{'texto':'(sin final)','cerebro':'?'})
    todo='\n'.join([fin['texto']]+[l for p in ps for l in p['lineas']])
    if tipo=='algo': ok=any(re.search(q[0],p['titulo'],re.I) and all(re.search(x,'\n'.join(p['lineas'])) for x in q[1]) for p in ps)
    elif tipo=='prop': ok=len(ps)==1 and re.search(q[0],ps[0]['titulo'],re.I) and all(re.search(x,'\n'.join(ps[0]['lineas'])) for x in q[1])
    else: ok=not ps and all(re.search(x,fin['texto']) for x in q[0])
    ok=bool(ok) and fin['cerebro']=='casa'; bien+=ok
    print(f"{k} {'ok ' if ok else 'MAL'} {s:4.1f}s » {f}\n      {' || '.join(p['titulo']+': '+' / '.join(p['lineas']) for p in ps)}\n      = {fin['texto'][:420]}",flush=True)
print(f"{bien}/{b-a}  media {sum(ts)/len(ts):.1f}s  peor {max(ts):.1f}s")
