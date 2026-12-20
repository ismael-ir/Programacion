# Guía TV · Movistar Plus+ y DAZN

PWA sencilla (sin dependencias) con la programación de **todos los canales de Movistar Plus+** (deportes, cine, series, documentales, infantil, música, noticias y TDT) y **DAZN España**, con favoritos.

## Publicarla en GitHub Pages

1. Crea un repositorio nuevo y sube **todo el contenido de esta carpeta** (incluidas las carpetas ocultas `.github` y el archivo `.nojekyll`).
2. **Settings → Pages**: *Source* = `Deploy from a branch`, rama `main`, carpeta `/ (root)`.
3. **Settings → Actions → General → Workflow permissions**: marca *Read and write permissions*.
4. Pestaña **Actions** → *Actualizar guía* → **Run workflow** para la primera actualización. Después se actualiza sola cada 4 horas.
5. En el iPhone abre la web en Safari → Compartir → **Añadir a pantalla de inicio**.

## Cómo funciona

- `scripts/build.py` descarga la guía XMLTV pública de [EPG dobleM](https://github.com/davidmuma/EPG_dobleM), se queda solo con los canales de `scripts/channels.py` y genera un JSON por día en `data/`.
- La app lee esos JSON, los guarda en caché y funciona sin conexión.
- Los favoritos (canales con ⭐ y equipos/series/competiciones que sigues) se guardan en el propio móvil (`localStorage`).

## Personalizar canales

Edita `scripts/channels.py` (id de la guía, nombre, categoría, plataforma) y lanza el workflow. Para probar en local:

```bash
python3 scripts/build.py
python3 -m http.server 8000   # y abre http://localhost:8000
```

Los datos dependen de esa fuente comunitaria: si algún canal sale vacío es porque la fuente no tiene su programación en ese momento.
