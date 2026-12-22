# Validación del modelo

Datos: 4 temporadas de la Federación (2023/24 a 2026/27), solo partidos jugados. Las incomparecencias y los
resultados administrativos no cuentan como fútbol jugado.
Métrica principal: **RPS**, Ranked Probability Score sobre 1X2 (menor es mejor). 0,25 es aproximadamente
lo que se obtiene sin información.

## Metodología

1. **Walk-forward por fecha.** Para predecir los partidos de un día solo se usan los partidos de días
   anteriores. La primera jornada de cada temporada no se evalúa.
2. **Prior** de cada temporada: las fuerzas finales de la anterior, ya terminada, con un arrastre parcial.
3. **Tres usos separados:**
   - **Producción:** se eligen los parámetros con todas las temporadas evaluables. Su RPS es *dentro de muestra*, es decir, optimista.
   - **Evaluación independiente (anidada):** para evaluar la temporada k, los parámetros se eligen solo con las temporadas anteriores a k.
     - Pliegue 1: se elige con 2024/25 y se evalúa en 2025/26.
     - Pliegue 2: se elige con 2024/25 y 2025/26 y se evalúa en 2026/27.
   - **Contraste de factores:** la misma evaluación anidada, quitando un factor cada vez.
4. Las diferencias entre modelos se comparan con **bootstrap pareado** sobre los mismos partidos (intervalo del 90 %).

## Resultados (22/12/2026)

| | n | RPS | Log-loss | Brier | Acierto 1X2 |
|---|---|---|---|---|---|
| Antes: cifra publicada (dentro de muestra, sesgada) | 445 | 0,1461 | 0,657 | 0,369 | 74,4 % |
| **Poisson-Gamma, independiente** | 213 | **0,1426** | 0,612 | 0,340 | 77,5 % |
| Elo, independiente | 213 | 0,1473 | 0,620 | 0,348 | 75,6 % |
| Combinado Poisson + Elo, independiente | 213 | 0,1422 | 0,608 | 0,338 | 77,0 % |
| Referencia ingenua (frecuencias 1X2) | 213 | 0,2498 | 0,880 | 0,554 | 47,9 % |

Las dos filas de «antes» e «independiente» no miden lo mismo (distintos partidos y distinto método).
La segunda es la honesta.

Por temporada (independiente):

| Temporada | Poisson | Elo | Referencia |
|---|---|---|---|
| 2025/26 | 0,1353 | 0,1352 | 0,2501 |
| 2026/27 (58 partidos) | 0,1648 | 0,1797 | 0,2491 |

**Comparaciones (bootstrap del 90 %):**
- Poisson frente a Elo: −0,0047, intervalo [−0,0130, +0,0033]. **No significativa.**
- Combinado frente a Poisson: −0,0004, intervalo [−0,0034, +0,0026]. **No significativa.** No se añade la combinación a producción.
- Poisson frente a referencia: −0,107, intervalo [−0,128, −0,086]. **Significativa.**

**Contraste de factores** (variación del RPS independiente al quitar cada factor; positivo = el factor ayuda):

| Factor | Variación RPS | Variación log-loss | Decisión |
|---|---|---|---|
| Arrastre de la temporada anterior | +0,0045 | +0,0086 | Se mantiene |
| Decaimiento temporal | +0,0007 | +0,0023 | Se mantiene |
| Corrección de empates | +0,0001 | +0,0023 | Se mantiene (mejora log-loss) |
| Ventaja local | 0,0000 | 0,0000 | Ya desactivada: no hay evidencia (en Fuenlabrada se juega en campos municipales neutrales) |
| Sobredispersión (Gamma) | −0,0008 | +0,0019 | Neutra; candidata a revisión con más datos |

**Calibración** (probabilidad prevista frente a frecuencia real, por quintiles):

| Previsto | 5 % | 22 % | 43 % | 66 % | 90 % |
|---|---|---|---|---|---|
| Real | 8 % | 14 % | 47 % | 79 % | 88 % |

- Empates: previstos 10,0 %, observados 5,6 %.
- Se sobrestiman los empates y se infravalora algo al favorito claro.

## Monte Carlo

- 60.000 simulaciones. Error típico de una probabilidad p: √(p(1−p)/60000), es decir, ±0,07 pp para p = 3 % y ±0,20 pp para p = 42 %. Suficiente para lo que muestra la web (enteros de %).
- Invariantes con prueba automática:
  - cada simulación es una permutación de posiciones;
  - las filas y columnas de posiciones suman 1;
  - los puntos quedan entre base − 3·pendientes y base + 3·pendientes;
  - con la misma semilla se obtiene el mismo resultado.
- El navegador y Python coinciden: probabilidades de posición dentro de 5 errores típicos, con 40.000 simulaciones por motor.

## Reproducibilidad

- Semilla de la simulación: el hash de los datos. Semilla de cada pronóstico: crc32 de los equipos.
- `MODEL_VERSION` (2.0.0) queda guardado en cada pronóstico. Las reconstrucciones se rehacen al cambiar de versión.
- Los pronósticos **en vivo**, guardados antes del partido, se conservan y se miden aparte (`rps_live`) de los **reconstruidos**.
