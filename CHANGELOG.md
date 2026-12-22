# Cambios

## 2.0.0 (rama `mejora/entes-2.0`, sin desplegar)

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

### Web
- «Goles proyectados» en lugar de «goles esperados», con explicación.
- Las ayudas emergentes se pintan como texto (corrige una vía de XSS).

### Pruebas
- De 11 a 25.
- Nuevas: coherencia Python–JavaScript, ausencia de información futura, invariantes Monte Carlo, incomparecencias, reproducibilidad y validación previa.

### Documentación
- `AUDIT.md`, `VALIDATION.md`, `SECURITY.md`, `ROADMAP.md`.

## 1.x
- La Federación pasa a ser la única fuente: actas, goleadores, tarjetas, sanciones y clasificación.
- Sección de jugadores y escudo.
- Publicación en GitHub Pages con actualización programada.
