# RutaMoto — aplicación de ruteo de entregas

Aplicación web estática para ingresar una dirección de partida y múltiples entregas, importarlas desde Excel/CSV, geocodificarlas, optimizar el orden de visita y visualizar el recorrido.

## Publicar en Render

1. Descomprime este ZIP.
2. Sube el contenido de la carpeta a un repositorio nuevo de GitHub.
3. En Render, selecciona **New + → Static Site** y conecta el repositorio.
4. Configura:
   - **Root Directory:** vacío (o `ruteo_moto_electrica` si subiste la carpeta dentro de otro repositorio).
   - **Build Command:** dejar vacío.
   - **Publish Directory:** `.`
5. Pulsa **Create Static Site**. Render publicará una URL `onrender.com`.

También se incluye `render.yaml` para despliegue mediante Blueprint.

## Uso

- Escribe la dirección de partida.
- Pega una dirección por línea o importa Excel/CSV.
- En Excel, se usa la columna `direccion`, `dirección`, `address` o `destino`; si no existe, se toma la primera columna.
- Pulsa **Geocodificar y optimizar ruta**.
- Revisa los marcadores, el orden y descarga el CSV o abre Google Maps.

## Servicios y limitaciones importantes

- Geocodificación: Nominatim / OpenStreetMap.
- Distancias y trazado: OSRM público, perfil `driving`.
- La optimización fija el punto de partida y no regresa al origen; termina en la última entrega.
- El algoritmo usa vecino más cercano y mejora 2-opt sobre distancias viales.
- Se recomienda usar hasta 25 entregas por cálculo; el selector permite probar hasta 40. Divide recorridos mayores.
- Los servicios públicos tienen límites de uso, disponibilidad y políticas de uso. Para uso comercial frecuente o alto volumen, conviene contratar un proveedor de geocodificación/ruteo o desplegar instancias propias.
- El perfil `driving` es una aproximación de conducción en carretera: no modela restricciones específicas de motos, tráfico en vivo, pendientes, consumo eléctrico ni autonomía. No uses la estimación como garantía de tiempo o seguridad.
- Verifica manualmente cada ubicación antes de iniciar las entregas. Direcciones incompletas pueden geocodificarse en un lugar incorrecto.

## Archivos

- `index.html`: interfaz.
- `styles.css`: diseño adaptable.
- `app.js`: importación, geocodificación, optimización y mapa.
- `render.yaml`: configuración opcional de Render.
