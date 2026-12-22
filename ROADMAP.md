# Hoja de ruta

## Decidido (22/12/2026)
- La web y el repositorio siguen siendo públicos.
- La contraseña de la Federación no se cambia.

## Para el final
- **Comprobar la suscripción al calendario** en un iPhone y en Google Calendar cuando la 4.0 esté publicada: en local no se puede.
- **Comprobar el horario en el primer domingo.** Si GitHub se salta demasiadas ejecuciones, añadir un disparador externo gratuito que llame a `workflow_dispatch`, con un token limitado a Actions de este repositorio.

## Siguiente
- Escudos reales de los once rivales que llevan una ilustración nuestra (y de RON BOLA, retirado). Hacen falta las imágenes.
- Confirmar el orden de los desempates con el reglamento.
- Actas de temporadas anteriores (hay 647 enlaces, sin comprobar): goleadores históricos y trayectorias. Publica más datos de jugadores: requiere autorización.
- Informe en PDF.
- Historial de aciertos en vivo frente a reconstruidos.
- Escenarios matemáticos: cuándo se asegura o se pierde un puesto.
- Medir Lighthouse, LCP, INP y CLS (aún no medido).

## Técnico
- Actualizar las acciones de GitHub. Verificadas: checkout v7, setup-python v7, cache v6, configure-pages v6, upload-pages-artifact v5, deploy-pages v5. Probar primero en un despliegue controlado.
- Revisar la calibración: exceso de empates previstos. Probar `draw` ≤ 0,6 y `k = 0` cuando haya otra temporada de datos.
