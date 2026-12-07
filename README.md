# 📦 Portal de Encomiendas Lapticon

Aplicación web para registrar y seguir encomiendas entre ciudades. Interfaz en HTML, CSS y JavaScript puro que consume una API REST.

## Demo
https://juan113-web.github.io/lapticon/ — pulsa **"Probar en modo demo (sin cuenta)"** para usarla sin iniciar sesión (los datos se guardan solo en tu navegador).

## Funcionalidades
- Inicio de sesión con Firebase Authentication (correo y contraseña) y cierre de sesión.
- Catálogo de países y ciudades desde la API, con las ciudades agrupadas por país.
- Crear encomiendas con origen, destino, valor, moneda (USD/COP) y observaciones, con validaciones en el cliente.
- Listado de mis encomiendas con su estado y cancelación (estado `vencida`, porque la API no admite "cancelada").
- Mensajes de carga, error y éxito, y manejo de fallos de conexión.
- Modo demo con datos de ejemplo simulados (`demo.js`).

## Tecnologías
HTML5, CSS3, JavaScript (fetch / async-await), Firebase Auth (REST) y una API en Node alojada en Render.

## Estructura
```
index.html   Estructura de la página
style.css    Estilos
script.js    Lógica: login, ciudades, encomiendas y estados
demo.js      Servidor simulado para el modo demo
```

## Ejecutar en local
Abre `index.html` en el navegador o usa una extensión como Live Server. El servidor de Render puede tardar unos segundos en despertar la primera vez.
