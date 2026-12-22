# THE ENTES ANALYTICS

Centro de inteligencia deportiva de **THE ENTES** (Fútbol 7 · Liga Senior Domingos Mañana · Grupo A · Fuenlabrada).
Web estática + motor estadístico en Python, actualizada cada día (y cada hora los domingos) por GitHub Actions y publicada en GitHub Pages.
No necesita ningún ordenador encendido.

Documentación: [AUDIT.md](AUDIT.md) · [VALIDATION.md](VALIDATION.md) · [SECURITY.md](SECURITY.md) · [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md)

## Arquitectura

```
GitHub Actions (una vez al día; los domingos, una por hora)
  ├─ entes/schedule.py  decide si toca: GitHub se salta ejecuciones, así que se piden de más y aquí se descartan las que sobran
  └─ python -m entes.pipeline
       1. ffm_web.py   inicia sesión en la Federación (Novanet, Fuenlabrada) con los secretos FFM_USER/FFM_PASS
                       y descarga jornadas, clasificación, actas, goleadores y sanciones (2 s entre peticiones,
                       solo lo que puede haber cambiado; el resto sale de la caché)
       2. players.py   estadísticas de jugadores y agregados por equipo a partir de las actas
       3. league.py    normaliza nombres, etiqueta partidos (disputado / administrativo / anulado / fijo / pendiente)
       4. ¿cambió algo? (hash de los datos)  ── no ──> fin (solo se anota la comprobación)
       5. backtest.py  validación walk-forward y selección de hiperparámetros
       6. model.py     Poisson-Gamma con contracción bayesiana · Elo de contraste
       7. simulate.py  60.000 temporadas (numpy, ≈4 s)
       8. analysis.py  forma, rachas, niveles, dificultad de calendario, rival, rivales directos, alertas
      10. JSON en site/data/ + históricos en data/history/
      11. players.py  datos de jugadores en site/data/players.json
      12. reports.py  informe de cada partido, remontadas y enfrentamientos en site/data/reports.json
  └─ commit de los cambios + despliegue de site/ en GitHub Pages
```

| Carpeta | Contenido |
|---|---|
| `config/config.json` | equipo, competición, temporadas históricas, alias de nombres, desempates, número de simulaciones, colores |
| `entes/` | código Python |
| `site/` | la web (HTML + CSS + JS sin dependencias ni compilación); `site/data/*.json` lo genera el pipeline |
| `data/raw/ffm/` | caché de páginas descargadas de la Federación (fuera de git; en Actions se guarda cifrada) |
| `data/history/` | histórico de predicciones, registro de pronósticos por partido, cambios detectados, errores |
| `data/model_selection.json` | resultado de la última validación del modelo |
| `site/sw.js` | copia para abrir la web sin cobertura (dentro se explica cómo desactivarla) |
| `tests/` | pruebas (se ejecutan antes de cada actualización) |

## Pantallas

Cuatro secciones. Las direcciones de versiones anteriores se traducen en `TE.route` (`site/js/app.js`).

| Sección | Pestañas | Código (`site/js/views/`) |
|---|---|---|
| Inicio `#/` | próximo partido, clasificación, opciones y los cuatro partidos siguientes | `home.js` |
| Partidos `#/partidos` | por jugar, jugados; cada partido (`#/partido/…`) es previa antes de jugar e informe después | `fixtures.js`, `match.js` |
| Liga `#/liga` | equipos, goleadores, jornadas, sanciones | `league.js`, `players.js` |
| — un equipo `#/equipo/…` | resumen (con comparación), plantilla, partidos, goles. THE ENTES, igual que los demás | `teams.js` |
| — un jugador `#/jugadores/…` | una sola pantalla | `players.js` |
| Predicción `#/prediccion` | opciones, objetivo, claves, liga, simulador | `forecast.js`, `sim.js` |

El calendario para suscribirse (`site/data/the-entes.ics`) lo escribe `entes/feed.py` en cada actualización.

Los objetivos (campeones, top 3 y top 5) están en `GOALS` (`entes/simulate.py`) y en `TE.GOALS` (`site/js/core.js`).

## Fuente de datos: Federación de Fútbol de Madrid (única)

Todo sale de https://fuenlabrada.ffmadrid.es/nfg/ con la sesión de la cuenta del club:

| Dato | Página | Frecuencia |
|---|---|---|
| Resultados, fechas, horas, campos, equipos retirados | `NFG_CmpJornada` (una por jornada) | jornada en curso y siguientes: en cada ejecución · cerradas: una vez al día |
| Clasificación oficial tras cada jornada (sanciones de puntos incluidas) | `NFG_VisClasificacion` | igual |
| Actas: alineaciones con dorsal, goles con minuto (y penalti), tarjetas, árbitro | `NFG_CmpPartido` | al publicarse; las de las dos últimas jornadas se revisan en cada ejecución |
| Goleadores oficiales | `NFG_CMP_Goleadores` | en cada ejecución |
| Sanciones a jugadores y a equipos (incomparecencias, partidos por perdidos…) | `NFG_ConsultaSanciones` | jornadas recientes: en cada ejecución |
| Temporadas 2023/24 – 2025/26 | mismas páginas | una vez al mes |

Una actualización hace unas 45 peticiones (medido el 22/12/2026: 44 en 92 s). Si la sesión caduca se vuelve a iniciar; si la Federación no
responde se usa la última copia y la web lo indica. Un marcador adjudicado cuyo acta no registra goles se trata como
resultado administrativo: cuenta en la tabla pero no para estimar fuerzas.

Nota: el `robots.txt` de la Federación pide no automatizar el acceso. La automatización se hace con la cuenta del club, a
petición del club, con muy pocas peticiones y espaciadas. Si la Federación lo pidiera, se desactiva quitando los secretos.

## Modelo estadístico

- Goles de cada equipo: `log λ = μ + ataque − defensa_rival` (+ ventaja local solo si es significativa: **no lo es**, todos los partidos se juegan en los mismos campos municipales).
- Estimación por máxima verosimilitud penalizada (MAP): el prior parte de la fuerza de la temporada anterior (arrastre) y contrae hacia la media (controla la incertidumbre de muestras pequeñas). Ponderación temporal exponencial para el rendimiento reciente.
- Distribución Poisson-Gamma (sobredispersión: goleadas típicas del F7 amateur) y factor de empate (Poisson sobreestimaba los empates).
- Solo se estiman fuerzas con resultados deportivos; los administrativos cuentan en la tabla pero no en el modelo.
- Probabilidad de incomparecencia por equipo (Beta-binomial con el historial reciente). Quien no se presenta pierde 0-3 y sufre un descuento de 3 puntos, como en las resoluciones de la Federación.
- Simulación: 60.000 temporadas; en cada una se muestrean también los parámetros (incertidumbre), se juegan todos los partidos pendientes, se aplican los 3-0 ante el equipo retirado y los desempates configurados (mini-liga de enfrentamiento directo incluida).
- **Validación** walk-forward por fecha y **anidada por temporadas** (los parámetros nunca se eligen con los partidos con que se evalúan):
  RPS independiente Poisson 0,1426 · Elo 0,1473 · referencia ingenua 0,2498 (213 partidos de 2025/26 y 2026/27).
  Detalle, contraste de factores y calibración en [VALIDATION.md](VALIDATION.md).
- El simulador del navegador (`site/js/simcore.js`) replica el de Python: una prueba automática compara ambas distribuciones.
- Lo que la web llama «goles proyectados» es la expectativa del modelo a partir de resultados. **No es un xG**: no hay datos de tiros.
- Cada pronóstico se guarda antes del partido y se puntúa al conocer el resultado (`data/history/match_predictions.json`).

## Puesta en marcha (una sola vez)

1. Crear un repositorio en GitHub (GitHub Pages gratuito requiere repositorio **público**), p. ej. `the-entes-analytics`, y subir el proyecto a `main`.
2. *Settings → Secrets and variables → Actions → New repository secret*, dos secretos:
   - `FFM_USER`: usuario de la Federación.
   - `FFM_PASS`: contraseña de la Federación.
3. *Settings → Pages → Build and deployment → Source: GitHub Actions*.
4. *Actions → Actualizar datos y web → Run workflow* (marcar «Recalcular»).
5. La web queda en `https://<usuario>.github.io/the-entes-analytics/`.

Las credenciales nunca están en el código ni en los registros: solo en los secretos de GitHub (o en variables de entorno en local).
GitHub desactiva los flujos programados tras 60 días sin actividad; los commits automáticos de datos lo evitan.

## Operación y mantenimiento

| Tarea | Cómo |
|---|---|
| Forzar una actualización | *Actions → Run workflow* (con «Recalcular») |
| Ejecutar en local | `pip install -r requirements.txt`; definir `FFM_USER` y `FFM_PASS` en el entorno; `python -m entes.pipeline` (`--force`, `--offline`) |
| Probar el acceso a la Federación | `python -m entes.ffm_web` (pide usuario y contraseña sin mostrarla; no la guarda) |
| Ver la web en local | `python -m http.server 8765 --directory site` y abrir http://127.0.0.1:8765 |
| Escudo | `site/assets/escudo.png` (256 px) y `escudo-512.png`, fondo transparente |
| Escudos de los rivales | `site/assets/escudos/`; las listas `REAL` y `DRAWN` de `site/js/core.js` dicen cuál es el oficial y cuál una ilustración nuestra. Para cambiar uno: guardar la imagen, moverlo de lista, ponerlo en `site/sw.js` y subir `?v=` en `index.html` |
| Colores del equipo | `colors.primary` en `config/config.json` |
| Criterios de desempate | `tiebreak.order` y `tiebreak.confirmed` en `config/config.json` |
| Partido anulado que se va a repetir | `overrides.match_status`, p. ej. `"2:A.D.N. VERSALLES-LORANCA:BUBBLES HAM": {"status": "scheduled"}` |
| Un equipo cambia de nombre entre temporadas | añadir `"NOMBRE ANTIGUO": "NOMBRE ACTUAL"` en `aliases` |
| Nueva temporada | en `ffm.seasons`, añadir la nueva (temporada, competición y grupo de la URL de la Federación) con `current: true` y cambiar `competition.season` |
| Cambiar la contraseña de la Federación | actualizar el secreto `FFM_PASS` |
| Errores | *Modelo → Estado* en la web, `data/history/errors.json` y los registros de Actions |

Si la fuente no responde se conserva y se muestra la última copia válida (indicador ámbar en la cabecera).

## Privacidad

- Decisión del club: todos los datos (también los de jugadores: goles, tarjetas, sanciones) se publican en abierto
  en la web, porque todo el equipo tiene acceso a ellos en la Federación. La web pide a los buscadores que no la
  indexen (`robots.txt` y `noindex`), pero cualquiera con el enlace puede verla. **Eso no es protección**:
  ver las alternativas reales en [SECURITY.md](SECURITY.md).
- La caché de páginas de la intranet no está en git; en GitHub Actions se guarda cifrada con el secreto `FFM_PASS`.
- Credenciales solo en secretos o variables de entorno; el código nunca las escribe ni las muestra.

## Limitaciones conocidas

- Las actas de esta liga no registran suplentes ni cambios: «partidos jugados» = aparecer en el acta, sin minutos.
- La Federación no publica si una sanción ya se ha cumplido: los partidos pendientes son una estimación.
- Reglamento de desempates no localizado. El enfrentamiento directo está verificado con 94 empates oficiales; el resto del orden es provisional (indicado en la web).
- GitHub no garantiza los cron: la actualización «horaria» puede retrasarse horas (ver [ROADMAP.md](ROADMAP.md)).
- El acceso desde los servidores de GitHub a la Federación se comprueba en la primera ejecución.
