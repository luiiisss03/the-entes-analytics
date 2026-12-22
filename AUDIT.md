# Auditoría THE ENTES ANALYTICS — versión 2.0

Fecha: 22/12/2026 · Rama: `mejora/entes-2.0` · Base auditada: `b4919ad` (main)

Cada hallazgo se ha comprobado en el código o con los datos reales de la Federación (caché local de 256
peticiones, 4 temporadas). Prioridades: **P0** crítico · **P1** alto · **P2** medio · **P3** menor.
Estado: ✅ corregido en esta rama · ⏸ requiere autorización · 📝 documentado / pendiente.

## Línea base medida

| Elemento | Valor |
|---|---|
| Código | 3.895 líneas (Python 2.546 · JS 853 · CSS 282) |
| Datos publicados | league 169 KB · players 152 KB · history 83 KB · analysis 72 KB · predictions 64 KB · model 40 KB |
| Pruebas | 11 (pytest) → **37** |
| Tabla calculada vs oficial (2026/27) | 15/15 equipos idénticos (puntos, PJ, G/E/P, GF, GC) |
| Selección del modelo | 2,4 s → 37 s (validación anidada completa) |
| Simulador en el navegador | 60.000 simulaciones en 1,0 s (Web Worker) |
| Ejecuciones programadas reales | 2 en ~13 h (cron «horario» de GitHub) |

## Hallazgos

### P0

| # | Hallazgo | Evidencia | Impacto | Solución | Estado |
|---|---|---|---|---|---|
| P0-1 | **La web y todos sus datos son públicos.** `players.json` (219 jugadores de los 15 equipos: nombre, dorsal, goles, tarjetas, sanciones) se sirve sin autenticación. El repositorio también es público, con los JSON en el historial desde `e9b6797`. | `curl …/data/players.json` → 200. `noindex` y `robots.txt` no protegen: solo piden a los buscadores que no indexen. | Datos personales de terceros (otros equipos) accesibles a cualquiera con la URL. | Alternativas reales en `SECURITY.md`. **Decisión del equipo (22/12/2026): se mantiene pública.** | Riesgo aceptado |

### P1

| # | Hallazgo | Evidencia | Impacto | Solución | Estado |
|---|---|---|---|---|---|
| P1-1 | **El rendimiento publicado del modelo estaba sesgado.** `backtest.select()` elegía 72×16 configuraciones y publicaba el RPS de la mejor, medido con los mismos partidos. | `backtest.py` (versión anterior): `res.sort(key=rps)` y `chosen = res[0]` | 0,1461 se presentaba como validación. Es una cifra dentro de la muestra. | Validación anidada por temporadas: para evaluar una temporada, los parámetros se eligen solo con las anteriores. Además, contraste de cada factor y bootstrap pareado. | ✅ |
| P1-2 | **Fuga temporal por jornada.** El walk-forward entrenaba con `round < r`: un partido aplazado de la J2 jugado en febrero entraba al predecir la J3 de octubre. | `poisson_walk`: `train = A["rnd"] < r` | Predicciones pasadas con información futura. | Corte por fecha: solo partidos de días anteriores. El Elo predice todo el día antes de actualizar. Pruebas `test_postponed_match_not_used_before_its_date` y `test_walk_forward_uses_no_future_information`. | ✅ |
| P1-3 | **Las reconstrucciones usaban datos posteriores.** `retro_round` y el registro «reconstruido» usaban los hiperparámetros elegidos con toda la temporada y la tasa de incomparecencias de la temporada completa. | `pipeline.py`: `retro_round(..., forfeit, ...)` con `forfeit_probs(seasons[-2:])` | La evolución de probabilidades parecía más acertada de lo que habría sido. | Hiperparámetros del pliegue que excluye la temporada (`honest_hyper`), prior con esos parámetros e incomparecencias hasta la jornada r. Se marcan `kind: reconstruida` y `model_version`, y se rehacen al cambiar de versión. Las ejecuciones «en vivo» se conservan. | ✅ |
| P1-4 | **Incomparecencias mal simuladas.** No se aplicaba el descuento de 3 puntos. La doble incomparecencia se repartía al 50 %. Python y JS diferían (Python: excluyentes; JS: secuenciales). | Resoluciones de la Federación: «Pérdida del partido (3-0) y descuento de tres puntos… por incomparecencia» (4 casos esta temporada). | Puntos proyectados sobrestimados para equipos con riesgo de no presentarse. | Faltas independientes, 0-3 y −3 puntos, doble incomparecencia sin puntos y con −3 para ambos. Igual en `simulate.py`, `simcore.js` y `model.match_forecast`. | ✅ |
| P1-5 | **Semilla no reproducible.** `match_forecast` usaba `hash((home, away))`, que cambia en cada proceso (PYTHONHASHSEED). | `model.py` | Las mismas entradas daban probabilidades distintas en cada ejecución. | `zlib.crc32`. Prueba en 3 procesos con distinta PYTHONHASHSEED. | ✅ |
| P1-6 | **Sin validación previa a publicar.** El flujo hacía commit y desplegaba lo que hubiera en `site/data`. Además, `write_json` escribía directamente: un fallo podía dejar un JSON a medias. | `update.yml`, `common.write_json` | Publicación parcial o incoherente. | `entes/validate.py` (clasificación, marcadores, probabilidades, dimensiones). Si falla, el flujo descarta los datos nuevos, no publica y termina en rojo. La web muestra los últimos válidos con su fecha. Escritura atómica (`os.replace`). | ✅ |
| P1-7 | **La automatización no es horaria.** El cron `17 * * * *` solo se ejecutó 2 veces en ~13 h. | `gh run list` | Datos con horas de retraso tras cada jornada. | GitHub no garantiza los cron. Alternativa: un disparador externo gratuito que llame a `workflow_dispatch`, con un token de permisos mínimos. Requiere crear un token. El equipo lo deja para el final. | ⏸ |

### P2

| # | Hallazgo | Evidencia | Solución | Estado |
|---|---|---|---|---|
| P2-1 | No había prueba automática de que el simulador del navegador replica al de Python. | — | `test_python_and_browser_engines_agree`: 40.000 simulaciones en cada motor con incomparecencias, resultado fijo y enfrentamientos previos; todas las probabilidades de posición dentro de 5 errores típicos. Comprobado que falla si se rompe el descuento en JS. | ✅ |
| P2-2 | Reglamento de desempates no localizado. | Búsqueda pública sin resultado. | Verificación empírica con 94 empates a puntos de las clasificaciones oficiales: el enfrentamiento directo decide en 15 de 15 casos con directo no empatado y prevalece sobre la diferencia general en 8. El orden posterior sigue siendo provisional y la web lo avisa. | ✅ parcial |
| P2-3 | Se llamaba «goles esperados» a la proyección del modelo (se confunde con xG). | `app.js`, `analysis.py` | «Goles proyectados», con una explicación de que no es un xG porque no hay datos de tiros. | ✅ |
| P2-4 | XSS: la ayuda emergente hacía `innerHTML` del atributo `data-tip`, que el navegador ya ha desescapado. | `charts.js` | Se pinta como texto (solo `<br>`). Comprobado con `<img onerror>`: no se ejecuta. | ✅ |
| P2-5 | Rejilla de hiperparámetros con el óptimo en el borde (xi 0,01; sigma 0,45; arrastre 0,6). | `poisson_top` | Rejilla ampliada; el óptimo pasa a arrastre 0,85. Legítimo porque la evaluación es anidada. | ✅ |
| P2-6 | El modelo prevé un 10 % de empates frente al 5,6 % observado, e infravalora al favorito en el tramo 0,6–0,7 (66 % previsto, 79 % real). | `calibration` | Candidatos: empate más bajo y menos sobredispersión. El contraste anidado indica que `k=0` mejora el RPS 0,0008 (no significativo). Pendiente de más datos. | 📝 |
| P2-7 | Acciones de GitHub con runtime Node 20 (avisos de obsolescencia). | Registros del flujo | Últimas versiones verificadas: checkout v7, setup-python v7, cache v6, configure-pages v6, upload-pages-artifact v5, deploy-pages v5. No se han subido a ciegas: son varios saltos de versión mayor y el despliegue solo se prueba en main. | 📝 |
| P2-8 | Discrepancias históricas: 2025/26 NARANJITOS (18 frente a 15 puntos), 2023/24 DALLAS (PJ 29 frente a 30). | Comparación tabla calculada / oficial | Son partidos contra equipos retirados a mitad de temporada. Solo afectan a temporadas pasadas (prior). | 📝 |

### P3

| # | Hallazgo | Estado |
|---|---|---|
| P3-1 | Rendimiento (Lighthouse/LCP/INP/CLS) **no medido** todavía. No se publican cifras inventadas. | 📝 |
| P3-2 | `app.js` era un único fichero de 553 líneas. Dividido en `core.js` y una vista por pantalla. | ✅ |
| P3-3 | Condiciones de reutilización de datos de la Federación **no verificadas**: revisar su aviso legal antes de ampliar la difusión. | 📝 |

## Seguridad verificada

- No hay credenciales en el código ni en el historial (búsqueda de `NPass=` y `FFM_PASS=` con valor: 0 resultados).
- Secretos solo en GitHub Actions (`FFM_USER` y `FFM_PASS`).
- La caché bruta de la Federación se cifra (AES-256-GCM) y está fuera del repositorio (`data/raw/` en `.gitignore`).
- Historial: `data/raw/009373_actas.json` (commit inicial) no contiene nombres (0 goleadores, 0 tarjetas, 0 árbitros). Los `.xls` de `imports/` son clasificación y calendario de equipos.
