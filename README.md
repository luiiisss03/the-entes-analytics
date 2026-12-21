# THE ENTES ANALYTICS

Centro de inteligencia deportiva de **THE ENTES** (Fútbol 7 · Liga Senior Domingos Mañana · Grupo A · Fuenlabrada).
Web estática + motor estadístico en Python, actualizada cada hora por GitHub Actions y publicada en GitHub Pages.
No necesita ningún ordenador encendido.

## Arquitectura

```
GitHub Actions (cada hora, minuto 17)
  └─ python -m entes.pipeline
       1. ayto.py      descarga la web pública de Deportes del Ayuntamiento (6-8 peticiones, 1,5 s entre ellas)
       2. ffm.py       lee las exportaciones .xls de la Federación dejadas en imports/ffm/
       3. league.py    normaliza nombres, etiqueta partidos (disputado / administrativo / anulado / fijo / pendiente)
       4. ¿cambió algo? (hash de los datos)  ── no ──> fin (≈40 s, sin commit)
       5. backtest.py  validación walk-forward y selección de hiperparámetros
       6. model.py     Poisson-Gamma con contracción bayesiana · Elo de contraste
       7. simulate.py  60.000 temporadas (numpy, ≈4 s)
       8. analysis.py  forma, rachas, niveles, dificultad de calendario, rival, rivales directos, alertas
       9. reports.py   6 informes PDF verticales para WhatsApp
      10. JSON en site/data/ + históricos en data/history/
  └─ commit de los cambios + despliegue de site/ en GitHub Pages
```

| Carpeta | Contenido |
|---|---|
| `config/config.json` | equipo, competición, temporadas históricas, alias de nombres, desempates, número de simulaciones, colores |
| `entes/` | código Python |
| `site/` | la web (HTML + CSS + JS sin dependencias ni compilación); `site/data/*.json` lo genera el pipeline |
| `imports/ffm/` | exportaciones manuales de la Federación (`Calendario*.xls`, `Clasificacion*.xls`, `TablaCruzada*.xls`) |
| `data/history/` | histórico de predicciones, registro de pronósticos por partido, cambios detectados, errores |
| `data/model_selection.json` | resultado de la última validación del modelo |
| `tests/` | pruebas (se ejecutan antes de cada actualización) |

## Auditoría de fuentes (21-12-2026)

| Dato | Fuente | Estado |
|---|---|---|
| Clasificación actual y tras cada jornada | Ayuntamiento (`deporte.php`, `cargaclasificacion.php`) | ✅ automático |
| Resultados, fechas, horas y campos | Ayuntamiento (`resul.php`, `deporte.php`) | ✅ automático |
| Calendario completo (30 jornadas) | Federación, exportación `Calendario.xls` | ✅ manual (no cambia en la temporada) |
| Sanciones a clubes (alineación indebida, incomparecencia…) | Ayuntamiento (`sancionados.php`) | ✅ automático |
| Incomparecencias | Federación (nota en `Clasificacion_Excel.xls`) + sanciones de club | ✅ |
| Retiradas de equipos y resultados administrativos | Ayuntamiento («(BAJA)») + Federación | ✅ |
| Deportividad (desempate) | Ayuntamiento (`deportividad.php`) | ✅ automático |
| Temporadas anteriores (2023/24 – 2025/26) | Ayuntamiento (mismas páginas con otro código) | ✅ automático, refresco mensual |
| Actas | Ayuntamiento (`detallepartido.php`) | ⚠ solo fecha, hora y campo: anotadores, sancionados y árbitro vacíos |
| Goleadores, tarjetas, plantillas, dorsales, alineaciones | Ayuntamiento (`estadisticas.php`, `equipo.php`) | ❌ «No se encuentran datos» / tablas vacías |
| Sanciones individuales | Ayuntamiento | ❌ sin registros publicados (se revisa cada hora) |
| Todo lo anterior, versión federativa | Federación (Novanet) | 🔒 requiere login; `robots.txt` = `Disallow: /` → no se automatiza |
| Reglamento y criterios de desempate | — | ❌ no localizado; se aplican los criterios habituales (configurable) |

No se usa ninguna API privada ni se guardan credenciales.

**Discrepancias detectadas entre fuentes** (la web las muestra en *Liga → Clasificación*):
- Lortu: el Ayuntamiento computa su 14-0 de la J1 ante el equipo retirado; la Federación lo deja en 3-0 (GF 64 vs 53).
- Bubbles Ham: la Federación le descuenta 3 puntos que el Ayuntamiento no aplica (9 vs 6 pts).

Para las predicciones se usa la clasificación del Ayuntamiento, que es la que se puede actualizar sola.

## Modelo estadístico

- Goles de cada equipo: `log λ = μ + ataque − defensa_rival` (+ ventaja local solo si es significativa: **no lo es**, todos los partidos se juegan en los mismos campos municipales).
- Estimación por máxima verosimilitud penalizada (MAP): el prior parte de la fuerza de la temporada anterior (arrastre) y contrae hacia la media (controla la incertidumbre de muestras pequeñas). Ponderación temporal exponencial para el rendimiento reciente.
- Distribución Poisson-Gamma (sobredispersión: goleadas típicas del F7 amateur) y factor de empate (Poisson sobreestimaba los empates).
- Solo se estiman fuerzas con resultados deportivos; los administrativos cuentan en la tabla pero no en el modelo.
- Probabilidad de incomparecencia por equipo (Beta-binomial con el historial reciente).
- Simulación: 60.000 temporadas; en cada una se muestrean también los parámetros (incertidumbre), se juegan todos los partidos pendientes, se aplican los 3-0 ante el equipo retirado y los desempates configurados (mini-liga de enfrentamiento directo incluida).
- **Validación** walk-forward (cada jornada se predice solo con datos anteriores) sobre 433 partidos de 2024/25, 2025/26 y 2026/27:
  RPS Poisson 0,150 · Elo 0,152 · base ingenua 0,249 · acierto 1X2 73 %. Se elige automáticamente entre 72 configuraciones.
- El simulador del navegador (`site/js/simcore.js`) replica el de Python; ambos se han contrastado con el cálculo analítico partido a partido.
- Cada pronóstico se guarda antes del partido y se puntúa al conocer el resultado (`data/history/match_predictions.json`).

## Puesta en marcha (una sola vez)

1. Crear un repositorio **público** en GitHub (GitHub Pages gratuito requiere repositorio público), p. ej. `the-entes-analytics`.
2. Subir este proyecto a la rama `main`.
3. En el repositorio: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
4. *Actions → Actualizar datos y web → Run workflow* (marcar «Recalcular») para la primera publicación.
5. La web queda en `https://<usuario>.github.io/the-entes-analytics/`.

GitHub desactiva los flujos programados tras 60 días sin actividad en el repositorio; los commits automáticos de datos (al menos cada 6 h por el estado) lo evitan.

## Operación y mantenimiento

| Tarea | Cómo |
|---|---|
| Forzar una actualización | *Actions → Run workflow* (con «Recalcular») |
| Ejecutar en local | `pip install -r requirements.txt` y `python -m entes.pipeline` (`--force`, `--offline`, `--no-reports`) |
| Ver la web en local | `python -m http.server 8765 --directory site` y abrir http://127.0.0.1:8765 |
| Añadir exportaciones de la Federación | descargar los .xls y subirlos a `imports/ffm/` (se usa el más reciente de cada tipo) |
| Escudo oficial | subir `site/assets/escudo.png` (cuadrado, fondo transparente) |
| Colores del equipo | `colors.primary` en `config/config.json` |
| Criterios de desempate | `tiebreak.order` y `tiebreak.confirmed` en `config/config.json` |
| Partido anulado que se va a repetir | `overrides.match_status`, p. ej. `"2:A.D.N. VERSALLES-LORANCA:BUBBLES HAM": {"status": "scheduled"}` |
| Nuevo nombre de equipo en alguna fuente | añadir el alias en `aliases` |
| Nueva temporada | cambiar `competition.code`/`season`, añadir la temporada saliente a `history`, exportar el nuevo calendario |
| Errores | *Modelo → Estado* en la web, `data/history/errors.json` y los registros de Actions |

Si la fuente no responde se conserva y se muestra la última copia válida (indicador ámbar en la cabecera).

## Privacidad

Solo se publican datos de equipos que ya son públicos. No hay datos personales ni credenciales en el repositorio.
Si en el futuro se incorporan datos individuales o disciplinarios de jugadores, no deben subirse a este repositorio
público: mantenerlos en un repositorio privado o fuera de `site/`.

## Limitaciones conocidas

- Sin datos individuales: scouting de jugadores, goleadores, sancionados y bajas quedan como «no disponible».
- Reglamento de desempates no confirmado (indicado en la web).
- El acceso desde los servidores de GitHub (EE. UU.) a la web del Ayuntamiento se comprueba en el primer despliegue.
