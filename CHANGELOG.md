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

### Pruebas
- De 11 a 28.
- `tests/test_web.py`: pinta todas las pantallas con los datos reales y comprueba que los textos externos salen escapados.
- Nuevas: coherencia Python–JavaScript, ausencia de información futura, invariantes Monte Carlo, incomparecencias, reproducibilidad y validación previa.

### Documentación
- `AUDIT.md`, `VALIDATION.md`, `SECURITY.md`, `ROADMAP.md`.

## 1.x
- La Federación pasa a ser la única fuente: actas, goleadores, tarjetas, sanciones y clasificación.
- Sección de jugadores y escudo.
- Publicación en GitHub Pages con actualización programada.
