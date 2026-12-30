"""Lo que tiene que decir la voz con cifras y códigos del taller: python3 -m unittest casa/jarvis/prueba_habla.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from servicio import cifra, en_palabras

CASOS = {
    "Sí, hay 4 rollos en la estantería E 1, balda 2, caja B.": "Sí, hay cuatro rollos en la estantería E uno, balda dos, caja B.",
    "Está en el carro C 2, cajón 1 derecho.": "Está en el carro C dos, cajón uno derecho.",
    "Gasto, 12 con 50 euros.": "Gasto, doce con cincuenta euros.",
    "Son 1350 euros.": "Son mil trescientos cincuenta euros.",
    'Carraca Facom 1/4", para reparar.': "Carraca Facom un cuarto de pulgada, para reparar.",
    'Vaso de 1/2" y de 3/8".': "Vaso de media pulgada y de tres octavos de pulgada.",
    "Motul 5100 10W40, 2 litros.": "Motul cinco mil cien, diez uve doble cuarenta, dos litros.",
    "Tornillos M6x40, 200 unidades.": "Tornillos métrica seis por cuarenta, doscientas unidades.",
    "Queda 1 caja y 1 rollo.": "Queda una caja y un rollo.",
    "Hay 21 cajas, 21 rollos y 101 artículos.": "Hay veintiuna cajas, veintiún rollos y ciento un artículos.",
    "Filtro HF 138, 1.": "Filtro hache efe ciento treinta y ocho, uno.",
    "Cinta de 19 mm × 20 m.": "Cinta de diecinueve milímetros por veinte metros.",
    "Neumático 120/70 ZR17.": "Neumático ciento veinte setenta zeta erre diecisiete.",
    "Taladro DCD778 18 voltios.": "Taladro de ce de setecientos setenta y ocho, dieciocho voltios.",
    "Hay 1 ud, trae Ø 8 mm.": "Hay una unidad, trae diámetro ocho milímetros.",
    "Llega de 10–340 newton metro, hay 5 ud.": "Llega de diez a trescientos cuarenta newton metro, hay cinco unidades.",
    "Allen H 2–H 6 (1,5-10 mm).": "Alen hache dos a hache seis (uno coma cinco a diez milímetros).",
    "Brocas (4-5-6-10 mm), 19 pzas.": "Brocas (cuatro, cinco, seis, diez milímetros), diecinueve piezas.",
    "Vasos M 5–M 16.": "Vasos métrica cinco a métrica dieciséis.",
    "Está en el equipo M 1, encima.": "Está en el equipo eme uno, encima.",
    "Brocas HSS y llaves Allen Bahco.": "Brocas hache ese ese y llaves Alen Baco.",
    "Facom J.209-50, grupo VAG.": "Facom jota doscientos nueve, cincuenta, grupo VAG.",
    "WD-40, 2.": "uve doble de cuarenta, dos.",
    "Broca de 2,5 mm.": "Broca de dos coma cinco milímetros.",
    "Ref. 0986452041.": "Ref. cero nueve ocho seis cuatro cinco dos cero cuatro uno.",
    "Batería de 18 voltios al 50%.": "Batería de dieciocho voltios al cincuenta por ciento.",
    "Lo demás lo tienes en pantalla.": "Lo demás lo tienes en pantalla.",
}


class Habla(unittest.TestCase):
    def test_en_palabras(self):
        for dicho, suena in CASOS.items():
            with self.subTest(dicho):
                self.assertEqual(en_palabras(dicho), suena)

    def test_cifras(self):
        for n, x in {0: "cero", 16: "dieciséis", 31: "treinta y uno", 100: "cien", 500: "quinientos", 1000: "mil", 21000: "veintiún mil", 24000: "veinticuatro mil", 100000: "cien mil"}.items():
            self.assertEqual(cifra(n), x)


if __name__ == "__main__":
    unittest.main()
