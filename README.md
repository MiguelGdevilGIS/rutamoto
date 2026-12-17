# RutaMoto 2.0 — sincronización en la nube

## Despliegue en Render
1. Sube todos los archivos de esta carpeta a la raíz del repositorio GitHub.
2. Crea un **Web Service** nuevo conectado al repositorio.
3. Región: **Oregon** (la misma que PostgreSQL). Runtime: **Node**.
4. Build Command: `npm install`
5. Start Command: `npm start`
6. En Environment agrega `DATABASE_URL` con el valor **Internal Database URL** de `rutamoto-db`. No la pongas en GitHub ni en el código.
7. Deploy. El servidor crea las tablas automáticamente.

El Web Service sirve tanto la página como la API, por lo que el frontend usa rutas relativas `/api`. La web estática anterior puede seguir existiendo, pero para sincronizar usa la URL del nuevo Web Service.

## API y almacenamiento
- `GET /api/health`: estado de API y base de datos.
- `GET/PUT /api/day/:date`: jornada y entregas.
- `GET/PUT /api/history`: cierres diarios.
- Tablas PostgreSQL: `days` y `day_history`.

La app mantiene caché local como respaldo; al conectarse recupera la jornada e historial de PostgreSQL. La sincronización no reemplaza un respaldo independiente.

## Limitaciones
La app es de un solo usuario y todavía no incluye inicio de sesión. No compartas la URL del servicio si no quieres que otros puedan acceder. Para uso real, el siguiente paso será agregar autenticación. Mantiene Nominatim y OSRM públicos, sujetos a sus límites y disponibilidad.
