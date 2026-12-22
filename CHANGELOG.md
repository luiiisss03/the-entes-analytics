# Cambios

## 4.0.0 (publicada el 22/12/2026)

### Estructura
- Cuatro secciones: Inicio, Partidos, Liga y Predicción. «Nosotros» y «Rivales» desaparecen: THE ENTES es un equipo más dentro de Liga, con la misma ficha que los otros.
- La ficha de un equipo son cuatro pestañas: resumen, plantilla, partidos y goles. En el resumen se compara con cualquier otro.
- La previa, el informe y la ficha de un jugador caben cada uno en una pantalla, sin pestañas.
- Predicción pasa de siete pestañas a cinco: la evolución va con las opciones, y el plan con lo que falta.
- Los enlaces de las versiones anteriores llevan a su sitio de ahora.

### Diseño
- Todo más compacto: letra base de 14 px, filas de 28 a 36 px, botones de 32 a 34 px y barra inferior de 50 px.
- Tablas y listas con columnas fijas. La fila de THE ENTES solo cambia de fondo, no de márgenes.
- En el ordenador, dos columnas.
- Se puede tocar la fila entera, y al volver se recupera la altura en la que se estaba.

### Nuevo
- Calendario al que suscribirse (`site/data/the-entes.ics`): los cambios de hora o de campo llegan solos.
- Aviso en Inicio cuando la Federación cambia el horario de un partido nuestro.
- Puntos a la misma jornada en otras temporadas. Si al sumar toda la temporada no salen los puntos oficiales, no se da.
- En la clasificación, quién sube y quién baja respecto a la jornada anterior.
- Se dice de qué jornadas no publica jugadores la Federación.

## 3.0.0 (publicada el 22/12/2026)

### Estructura nueva
- Cinco secciones: Inicio, Partidos, Nosotros, Rivales y Predicción. Cada una se divide en pestañas cortas que siguen a la vista al bajar.
- Inicio es el próximo partido y la clasificación. El día después de jugar, primero va el resultado.
- Partidos: los que nos quedan, los jugados y toda la liga. Antes de jugar, cada partido enseña la previa; después, el informe.
- Nosotros tiene su sección: plantilla, rachas, cómo somos y goles. Rivales se elige tocando el escudo.
- Los enlaces de las versiones anteriores llevan a su sitio de ahora.

### Predicción
- Opciones de ser campeones, top 3 y top 5, con los puntos que harían falta para cada cosa.
- Qué falta, el plan y los partidos clave se ven para el objetivo que se elija.
- La liga entera con las tres opciones de cada equipo, y la evolución jornada a jornada.

### Fuera
- Clasificaciones de forma y nivel, «Acabar por delante de…», «Según a quién se enfrenta», «Por partes», «Cuántos van a cada partido», «Las mayores sorpresas» y «Los siete que más juegan». De los aciertos del modelo queda una frase en Predicción. Los datos se conservan.

## 2.1.1 (publicada el 22/12/2026)
- Escudos en toda la web y en la imagen del partido. ARSENALGAS, LORTU y MALACOPA llevan el suyo; los otros doce son ilustraciones propias, y así se dice en la ficha de cada equipo, al pie y en la imagen.
- Los escudos también se ven sin cobertura.
- Prueba nueva que arranca la página entera: un fallo en la cabecera o en el pie dejaba la web vacía sin que ninguna prueba lo notara.

## 2.1.0 (publicada el 22/12/2026)

### Inicio
- Cambia con la semana: antes, el partido; el día de partido, el resto de la jornada; después, cómo ha ido.
- En el móvil ocupa la mitad: puesto y opciones a la vista, y lo demás plegado con el dato importante en el título.

### Equipos y jugadores
- Asistencia de cada jugador a los últimos diez partidos, con los goles de cada uno. La plantilla entera se lee así.
- Rachas: quién lleva partidos marcando, quién no falta nunca y quién lleva tiempo sin aparecer.
- Resultados del equipo con y sin cada jugador, avisando cuando son pocos partidos.

### Carrera y simulador
- «¿Depende de nosotros?»: cuentas exactas de podio y título, sin predicciones. Comprobadas contra todos los desenlaces posibles de 1500 ligas pequeñas.
- El plan de cinco en cinco partidos hasta el objetivo.
- Los escenarios se comparten con un enlace y se ve qué rivales ganan o pierden opciones.

### Liga y partidos
- Puesto jornada a jornada, comparado con el equipo que se elija.
- Aciertos del modelo, separando lo calculado después de lo pronosticado antes de jugar, y las mayores sorpresas.
- Informe de partido: lo que se esperaba frente a lo que pasó, e imagen para compartir.

### Toda la web
- Se abre sin cobertura con los últimos datos y lo avisa. Al volver la conexión se pone al día sola.
- Cambiar de pantalla es inmediato: antes la animación retenía la anterior cerca de medio segundo.
- Las 359 pantallas caben sin desplazamiento lateral de 320 a 1440 px. Seis fichas de jugador se salían en el móvil.

## 2.0.1 (publicada el 22/12/2026)

### Cifras coherentes
- Ganar, empatar y perder suman siempre 100 y son iguales en todas las pantallas. Antes se redondeaba cada cifra por su lado: 35 de los 141 partidos pendientes sumaban 99 o 101.
- El simulador parte de la misma probabilidad que Inicio y Carrera. Antes variaba hasta un punto por hacer menos simulaciones.
- Lo que no ha salido en ninguna simulación se muestra como «<1 %», no como «0 %», y al revés con «>99 %».
- El calendario muestra también la probabilidad de empate.

### Partidos ajenos realistas
- Solo aparecen resultados con al menos un 25 % de posibilidades, ordenados por lo que de verdad aportan (probabilidad por mejora), con su probabilidad al lado.
- Se dice el resultado completo que conviene («que no gane PEDALOS») en lugar de un «empate» suelto.
- «Peligro al final» exige marcar por encima de la media en ese tramo, y un tramo solo se destaca si gana por dos goles o más.

### Móvil
- Los nombres de los equipos ya no se parten por la mitad.
- Simulador: botones a todo el ancho, primero los cinco próximos partidos y se abre en la jornada que toca.
- Sanciones: primero quién no puede jugar; las cumplidas y los partidos del equipo retirado quedan plegados.
- Comprobado de 320 a 1440 px: sin desbordes, palabras partidas, texto con poco contraste ni botones pequeños.

### Quitado
- Notas del entrenador.

## 2.0.0 (publicada el 22/12/2026)

### Estadística
- Validación anidada por temporadas. Se publica por separado el rendimiento independiente y el obtenido dentro de la muestra.
- Contraste de factores y bootstrap pareado entre modelos.
- Walk-forward por fecha en lugar de por jornada: los partidos aplazados ya no adelantan información.
- El Elo predice todo el día antes de actualizar.
- Incomparecencias según las resoluciones de la Federación: 0-3 y −3 puntos. Doble incomparecencia sin puntos.
- Mismo tratamiento en Python, en el navegador y en las probabilidades de cada partido.
- Semillas estables (crc32) y `MODEL_VERSION`.
- Reconstrucciones sin datos posteriores: parámetros del pliegue honesto, prior coherente e incomparecencias hasta la jornada.
- Rejilla de hiperparámetros ampliada (el óptimo estaba en el borde).
- Desempate por enfrentamiento directo verificado con 94 empates de las clasificaciones oficiales.

### Publicación
- `entes/validate.py`: el flujo no publica datos incoherentes y conserva los últimos válidos.
- Escritura atómica de los JSON.

### Web: rediseño completo
- Cada pantalla responde a una pregunta y el detalle queda plegado. Cifras visibles a 1280 px: Inicio de 178 a 38, Rival/Equipos de 241 a 85, Carrera de 207 a 75, Simulador de 487 a 134 y Jugadores de 1.460 a 77.
- Colores del escudo, modo claro y oscuro, y navegación inferior en el móvil.
- **Inicio:** próximo partido, qué nos jugamos, a quién animar y sancionados. Compartir por WhatsApp y calendario (.ics).
- **Equipos** (antes Rival): ficha de cualquier equipo, con lectura en frases, puesto en la liga comparado con el nuestro, goleadores y minutos. Los enlaces antiguos a `#/rival` siguen funcionando.
- **Carrera:** puntos y ritmo necesarios, partidos clave y probabilidad de acabar por delante de cada rival.
- **Simulador:** recalcula al tocar, compara escenarios guardados, se puede cancelar y avisa si falla.
- **Liga:** tabla oficial, prevista, de forma y de nivel.
- **Jugadores:** destacados, buscador sin tildes y ficha propia con comparación.
- Los partidos ajenos que «nos convienen» solo aparecen si el efecto supera tres veces el error de la simulación.
- «Goles proyectados» en lugar de «goles esperados», con explicación.
- Las ayudas emergentes se pintan como texto (corrige una vía de XSS).
- Código dividido en `core.js` y una vista por fichero en `js/views/`.

### Web: segunda vuelta, para trabajar con el entrenador
- **Selector de equipo propio** (hoja deslizante en el móvil, ventana en el ordenador) con puesto, nombre y racha. Ya no quedan desplegables del sistema.
- **Dorsales** en goleadores, plantillas, sanciones, informes y buscador.
- **Ficha de equipo en cinco pestañas:** Resumen, Cara a cara, Plantilla, Goles y Partidos.
- **Cara a cara** entre dos equipos cualesquiera, minutos en los que coincide que uno marca y el otro encaja, y enfrentamientos de todas las temporadas.
- **Informe de cada partido con acta:** marcador minuto a minuto, goles, alineaciones, tarjetas y cómo cambiaron las opciones de podio.
- **Primer gol, remontadas, goles por parte y jugadores en cada acta** de los 15 equipos.
- El simulador pasa a estar dentro de Carrera. Los cambios se leen como «antes 25 %» en lugar de «pt».
- Estilo nuevo: paneles suaves, barra flotante en el móvil y fundido entre pantallas.

### Datos
- **Actualización diaria, y cada hora los domingos.** Cada comprobación queda anotada aunque no haya novedades.
- Los goles de los jugadores coinciden con la lista oficial (430 goles, 125 goleadores). Antes faltaban 3, de un partido jugado y después dado por perdido.
- «Partidos jugados de…» cuenta solo las actas con alineación.
- Los nombres de los árbitros ya no se publican: ninguna pantalla los usaba.

### Pruebas
- De 11 a 35, con pruebas del horario, las remontadas y los goles oficiales.
- `tests/test_web.py`: pinta todas las pantallas con los datos reales y comprueba que los textos externos salen escapados.
- Nuevas: coherencia Python–JavaScript, ausencia de información futura, invariantes Monte Carlo, incomparecencias, reproducibilidad y validación previa.

### Documentación
- `AUDIT.md`, `VALIDATION.md`, `SECURITY.md`, `ROADMAP.md`.

## 1.x
- La Federación pasa a ser la única fuente: actas, goleadores, tarjetas, sanciones y clasificación.
- Sección de jugadores y escudo.
- Publicación en GitHub Pages con actualización programada.
