# 📦 Lapticon · Portal de encomiendas

Aplicación web para registrar, filtrar y seguir encomiendas entre ciudades. Interfaz en HTML, CSS y JavaScript puro que consume una API REST y autentica con Firebase.

**Demo:** https://juan113-web.github.io/lapticon/ — pulsa **"Probar modo demo (sin cuenta)"** (los datos se guardan solo en tu navegador).

## Funcionalidades
- **Autenticación** con Firebase (correo y contraseña), sesión que se mantiene al recargar y cierre de sesión.
- **Panel con estadísticas:** total, disponibles, en curso y completadas, más el valor de los envíos activos por moneda (USD/COP).
- **Crear encomiendas** con ciudades agrupadas por país, botón para intercambiar origen y destino, y validación en línea con foco en el campo con error.
- **Listado con búsqueda, filtros por estado y ordenamiento** (valor, destino).
- **Detalle con línea de tiempo** (disponible → en curso → entregada → recibida) y **cancelación con doble confirmación**.
- **Exportación a CSV** del listado filtrado.
- **Modo oscuro** (automático o manual), diseño responsive y accesible (etiquetas, foco visible, `dialog` nativo, `aria-live`).
- **Manejo de errores:** tiempo máximo de espera, aviso cuando el servidor gratuito despierta, sesión expirada y fallos de conexión.
- **Modo demo** con datos simulados y avance de estados (`demo.js`).
- **Ciudades de respaldo:** si el servidor no responde, los selects se llenan con ciudades de ejemplo y aparece un aviso con acceso directo al modo demo.

## Tecnologías
HTML5, CSS3 (variables, grid, `color-mix`), JavaScript (fetch, async/await, AbortController, Blob), Firebase Auth (REST) y una API en Node alojada en Render.

## Estructura
```
index.html   Estructura y diálogo de detalle
style.css    Estilos, tema claro/oscuro y responsive
script.js    Lógica: sesión, ciudades, encomiendas, filtros, detalle y CSV
demo.js      Servidor simulado para el modo demo
```

## Ejecutar en local
Abre `index.html` en el navegador o usa Live Server. El servidor de Render puede tardar unos segundos en despertar la primera vez.

## Notas de diseño
- La API solo admite los estados `disponible`, `tomada`, `vencida`, `entregada` y `recibida`; por eso "cancelar" usa `vencida`.
- La clave de Firebase del código es una clave pública de cliente (no es un secreto).
