# Une modelo, ciudades, app y plantilla en una sola página
import pathlib;d=pathlib.Path(__file__).parent;r=lambda n:(d/n).read_text()
(d.parent/'index.html').write_text(r('plantilla.html').replace('/*MODEL*/',r('model.js')).replace('/*CIUDADES*/',r('ciudades.js')).replace('/*HORMONAS*/',r('hormonas.js')).replace('/*VITD*/',r('vitd-sangre.js')).replace('/*APP*/',r('app.js')))
