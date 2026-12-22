# Seguridad y privacidad

## Situación actual (verificada)

- La web `luiiisss03.github.io/the-entes-analytics` es **pública**. Cualquiera con la URL puede abrir todas
  las páginas y descargar todos los JSON, incluido `data/players.json`. Este fichero contiene nombre, dorsal,
  goles, tarjetas y sanciones de 219 jugadores de los 15 equipos.
- El **repositorio es público**: los mismos JSON están en `site/data` y en el historial de commits.
- `noindex` y `robots.txt` solo piden a los buscadores que no indexen. **No son protección.**
- Lo que sí está protegido:
  - credenciales de la Federación, solo como secretos de GitHub;
  - caché bruta de la Federación, cifrada y fuera del repositorio.

La decisión de no cifrar los jugadores la tomó el equipo («el usuario y la contraseña la tenemos todos»).
Esa contraseña es la de la Federación, no la de la web: hoy la web no pide ninguna.

## Alternativas para restringir el acceso a los miembros

| Opción | Protección real | Coste | Limitaciones |
|---|---|---|---|
| **A. Cloudflare Pages + Cloudflare Access** (correo con código de un solo uso, lista de correos permitidos) | Sí: el servidor no entrega nada sin autenticación | 0 € (Zero Trust gratis hasta 50 usuarios) | Cambia el alojamiento. Requiere cuenta de Cloudflare. El repositorio debe pasar a **privado**, si no, los datos siguen visibles en GitHub. En privado, Actions tiene 2.000 min/mes gratis: hoy cada ejecución dura unos 2 min más el despliegue; con 24 al día rozaría el límite, así que conviene una cada 2 h, o cada hora solo en fin de semana. |
| **B. Repositorio privado + GitHub Pages** | **No**: Pages en un repositorio privado sigue siendo público (salvo GitHub Enterprise) | 4 $/mes (Pro) | No resuelve el problema. Descartada. |
| **C. Publicar solo datos de equipo** (agregados sin nombres) y dejar los jugadores fuera de la web | Elimina la exposición futura | 0 € | Se pierde la sección Jugadores. El historial conserva los ficheros anteriores salvo que se reescriba. |
| **D. Cifrado en el navegador** con una clave del equipo (era el diseño anterior) | Parcial: los datos cifrados son públicos pero ilegibles sin la clave | 0 € | Hay que compartir una clave. Si se filtra, no se puede revocar a una sola persona. |
| **E. Mantener la situación actual** | No | 0 € | Aceptación explícita del riesgo. |

**Recomendación:** A. Es la única opción gratuita que da privacidad real y control por persona: se añade o se quita un correo y listo.

**Requiere tu autorización** (no se ha hecho nada de esto):
1. cambiar el alojamiento;
2. poner el repositorio en privado;
3. reescribir el historial de Git para borrar los `players.json` publicados (es irreversible y afecta a quien tenga copias).

## Otras medidas

- Cambia la contraseña de la Federación, porque se compartió en un chat. Actualiza después el secreto `FFM_PASS` en GitHub (Settings → Secrets and variables → Actions).
- Los nombres de la Federación se pintan como texto: tooltips sin `innerHTML` y `esc()` en todas las plantillas.
- Revisar el aviso legal de la Federación sobre la reutilización de sus datos antes de difundir la web fuera del equipo.
