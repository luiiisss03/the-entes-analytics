# Hoja de ruta

## Necesita tu decisión
1. **Privacidad** (`SECURITY.md`). Recomendación: Cloudflare Pages + Access y repositorio privado. Implica cambiar el alojamiento.
2. **Actualización realmente horaria.** Un disparador externo gratuito que llame a `workflow_dispatch`. Hay que crear un token de GitHub con permiso solo de Actions sobre este repositorio.
3. **Desplegar la 2.0.** Fusionar `mejora/entes-2.0` en main. La primera ejecución recalcula el modelo y rehace las reconstrucciones.

## Siguiente (fase 4: experiencia)
- Rediseño por tareas:
  - **Inicio**, «esta semana»: próximo partido, qué nos jugamos y alertas;
  - **Rival**, preparación del partido;
  - **Carrera**, objetivos de puntos y probabilidad de quedar por delante de cada rival;
  - **Simulador**, escenarios guardados, comparación y reinicio;
  - **Liga**, tabla oficial, proyectada y de forma;
  - **Jugadores**.
- Modo claro y oscuro revisado.
- WCAG 2.2 AA en 320–1440 px.
- Simulador: botón de cancelar y gestión de errores del Worker.
- Medir Lighthouse, LCP, INP y CLS antes y después (aún no medido).

## Después (fase 5: inteligencia)
- Informe previo y posterior al partido, compartible por WhatsApp.
- Partidos más decisivos: ya se calcula el impacto por partido; falta mostrarlo.
- Calendario ICS.
- Historial de aciertos en vivo frente a reconstruidos.
- Escenarios matemáticos de alirón o descenso.

## Técnico
- Actualizar las acciones de GitHub. Verificadas: checkout v7, setup-python v7, cache v6, configure-pages v6, upload-pages-artifact v5, deploy-pages v5. Probar primero en un despliegue controlado.
- Modularizar `app.js`: núcleo, vistas, componentes y datos, de forma incremental.
- Revisar la calibración: exceso de empates previstos. Probar `draw` ≤ 0,6 y `k = 0` cuando haya otra temporada de datos.
