# espectro-solar
Espectro solar, infrarrojo y UV en tu ciudad, con el pronóstico en vivo.

App: https://maurolucero03.github.io/espectro-solar/

- `index.html` es la página completa. Se genera con `python3 src/armar.py` a partir de los archivos de `src/`.
- Pronóstico: [Open-Meteo](https://open-meteo.com/) y Copernicus CAMS.
- Modelo: SPECTRL2 de cielo despejado, portado de [pvlib-python](https://github.com/pvlib/pvlib-python) (BSD-3, ver `src/LICENCIA-pvlib.txt`). Las nubes son una aproximación.

Es una estimación, no un consejo médico.
