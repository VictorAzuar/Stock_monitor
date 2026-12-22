# Cambios

## Matriz adaptable y paridad móvil · 22 de diciembre de 2026

- El tamaño de la matriz de escritorio depende de los activos reales y de la proporción de la ventana, sin reservar filas vacías. Hasta siete columnas y tres filas visibles; desplazamiento vertical después del límite de espacio.
- Añadir activo desde los huecos de la última fila también en móvil. Eventos y noticias como botones independientes, con diálogo táctil y panel flotante de escritorio.
- Tarjetas móviles más compactas, con fechas, proveedor, calidad e incidencias accesibles en Estado de los datos sin nuevas peticiones.
- En gráficas con cursor, el puntero de ratón conserva la etiqueta al salir por arriba y la borra al salir por los otros bordes. Se mantiene la selección táctil.

## Gestión rápida de tarjetas · 22 de diciembre de 2026

- Quitar activos desde la cabecera de la tarjeta y guardar la colección activa como una copia independiente, manteniendo el resto de datos en memoria.
- Mayor caída como orden inicial; migración del antiguo valor por defecto y conservación de futuras preferencias.
- Cambio absoluto y porcentual respecto al cierre anterior etiquetado; opción persistente para mostrar unidades en el eje de precios y referencia temporal.

## Ajuste adaptable del monitor · 22 de diciembre de 2026

- Alto de fila calculado a partir del espacio real disponible, sin límite máximo: tres filas y desplazamiento cuando se alcanza el mínimo legible. Cabecera y barra lateral encajadas en la ventana.
- Celdas vacías interactivas para añadir instrumentos y selección múltiple con búsqueda al crear colecciones.
- Selector temporal independiente en el gráfico ampliado; solo consulta el instrumento enfocado, conservando el periodo del dashboard.
- Las invitaciones también se abren al navegar a un enlace dentro de la misma página.

## Monitor de escritorio · 22 de diciembre de 2026

- Barra lateral plegable y estado local persistente, con colecciones, controles de visualización y configuración. Se conserva el botón original de Visualización.
- Cuadrícula de escritorio de altura uniforme, optimizada para tres filas y siete columnas en un monitor de 2560 × 1440 con barra cerrada. Noticias y eventos en contadores separados con detalle flotante, enlaces interactivos y cierre al salir de tarjeta y panel o pulsar Escape.
- Se mantiene la interfaz táctil y se actualiza la caché PWA.

## Configuración por perfil · 18 de diciembre de 2026

- Configuración de usuario invitado sin campos de conexión, credenciales ni herramientas de administración. Conserva preferencias, datos del panel y cierre de sesión.
- Administración exclusiva del propietario verificado; acceso por invitación sin campos ocultos de credencial en el formulario. La presentación de invitado se conserva tras cerrar sesión o recargar.

## Calendario desplegable e invitaciones privadas · 18 de diciembre de 2026

- Agenda vertical comprimida; detalle mensual/semanal horizontal con fechas y tickers, semana ISO y día actual. El foco de fecha se conserva al cambiar la resolución; entrar en Calendario abre el mes actual.
- Invitaciones privadas por alias con credencial aleatoria, sesiones revocables, gestión exclusiva del propietario y límites por invitado. Compartición desactivada inicialmente y habilitación explícita solo con licencia adecuada.

## Navegación con memoria y calendario agregado · 18 de diciembre de 2026

- Tarjetas como vista principal; botón rápido recuerda la última vista secundaria, Calendario por defecto.
- Calendario agregado por mes o semana, con agenda de eventos y zoom al detalle diario de lunes a domingo.
- Selector temporal fijo al hacer scroll; cabecera principal desplazable.

## Calendario interactivo y estilos persistentes · 18 de diciembre de 2026

- Eventos primero en tarjetas normales, compactas y detalles.
- Nueva vista Calendario con zoom por escala (cuatro meses / cuatro semanas / siete días), navegación y gesto de pinza; muestra fechas y tickers de eventos reales, con estados de cobertura. Reutiliza el endpoint de resultados, sin consultar históricos ni noticias.
- Guardar y aplicar en un único paso, nombres opcionales, edición del preset personal por ID, campos hexadecimales sincronizados y confirmación de persistencia.
- Control de pantalla completa en Visualización con alternativa de instalación PWA.

## Presets de color y calendario · 18 de diciembre de 2026

- Seis estilos iniciales (Original, TensorThal azul, TensorThal verde bursátil, Midnight, Slate claro y Sand claro), con fondo, color de interfaz, texto y subida/bajada configurables. Vista previa, aplicación y presets personales persistentes; contraste automático y redibujado sin nuevas consultas.
- Divisa, media y explicación de las comparativas trasladadas a Visualización. Se mantienen los cursores, la escala y las series.
- Calendario de resultados de Finnhub ampliado a 90 días, con fallback a 30 ante rechazo de cobertura; se diferencia respuesta vacía, consulta pendiente, calendario no aplicable y fallo. Sin fechas inventadas.

## Panel compacto y cursor a pantalla completa · 18 de diciembre de 2026

- Cabecera única con selector de dashboard, añadir activo, actualización y acceso a configuración. El selector temporal queda encima de las tarjetas; los controles de orden, densidad y comparación se agrupan en Visualización.
- Pantalla completa con cursor de precio y fecha por deslizamiento; ambos ejes permanecen visibles. Zoom y desplazamiento se activan de forma explícita.
- Catálogo y tarjetas limitados provisionalmente a cotizaciones estadounidenses en USD (Nasdaq, NYSE y otros MIC estadounidenses compatibles). Se conservan las listas internacionales previas sin consultarlas.
- Verificación del histórico al seleccionar un activo conectado, sin barridos masivos ni cambios en credenciales o límites. Las tarjetas sin cotización ni histórico y con rechazo explícito de cobertura se ocultan durante la ventana actual; actualizar vuelve a comprobarlas. Los fallos temporales no eliminan datos del usuario.

## Orden por rentabilidad · 18 de diciembre de 2026

- Tarjetas ordenadas por mayor subida de forma predeterminada, con opciones de mayor caída y orden manual persistente. El cálculo usa el porcentaje de la ventana temporal seleccionada, sin convertir divisas ni confundir datos ausentes con cero.
- La clasificación completa consulta únicamente históricos de tarjetas fuera de pantalla de forma gradual y acepta esperas de cuota; no vuelve a pedir precios ni noticias por ordenar.

## Caché de pestaña y avisos compactos · 18 de diciembre de 2026

- Caché de precios y series opcional, con reutilización tras recargar la misma pestaña, TTL de frescura y conservación temporal de muestras anteriores cuando falla la actualización.
- Cotización con mercado cerrado explícito: 15 minutos de reutilización. No se infiere cierre en cotizaciones sin ese dato.
- Avisos de cuota y cobertura compactos, con detalle desplegable y marcas de datos anteriores.

## Sesión recordada · 18 de diciembre de 2026

- Opción de mantener la sesión durante 30 días con una cookie firmada, HttpOnly, Secure y Partitioned. No se persiste el token personal en JavaScript.
- Restauración sin consumir créditos de proveedores, cierre de sesión y caducidad; la rotación del secreto personal invalida las cookies.

## Cursor y ahorro de créditos · 18 de diciembre de 2026

- Valor y divisa destacados sobre la gráfica al desplazar el cursor, con fecha en una segunda línea.
- Finnhub sirve las cotizaciones estadounidenses y Twelve Data los históricos y cotizaciones restantes; alternativa identificada cuando falla Finnhub.
- Caché por instrumento de las cotizaciones, reutilización de las dos vistas de 5 minutos, TTL coherente para históricos diarios y reintentos parciales.
- Pausa por proveedor ante un 429 externo, sin aumentar límites de cuota.

## Mejoras de visualización · 17 de diciembre de 2026

- Ejes de precio y tiempo en todas las gráficas, etiquetas adaptadas al ancho y a la escala temporal, y cursor táctil con valor y fecha de cada muestra.
- Modo compacto de dos columnas en móvil, con resúmenes de noticias y eventos y acceso a sus detalles. La preferencia se conserva en el panel y el cambio reutiliza los datos disponibles.

## Hotfix 0.1.0 · 17 de diciembre de 2026

- Corregida la llamada a `fetch` nativa en Cloudflare Workers para evitar errores de contexto de ejecución en ambos proveedores.
- Activada la compatibilidad con `redirect: error` para rechazar redirecciones salientes sin enviar credenciales a otros destinos.
- Habilitada la observabilidad persistente del Worker y añadidos logs estructurados de proveedor, estado HTTP, duración, reintentos y diagnóstico, sin credenciales ni datos de respuesta.

## 0.1.0 · 17 de diciembre de 2026

- Primera versión del monitor personal en español, instalable en Android, con tema oscuro y claro.
- Siete colecciones editables, búsqueda local y remota, filtros de mercado y cotizaciones independientes por MIC.
- Ventanas desde 24 horas hasta cinco años, última sesión, rentabilidad normalizada, delta y media móvil.
- Worker autenticado, diagnóstico, límites, caché temporal, Twelve Data y Finnhub.
- Noticias y eventos con fuentes, entidades privadas, vínculos editables y aportaciones manuales.
- Panel persistente, importación y exportación JSON y extracción privada de series CSV.
- Pruebas financieras, de seguridad, integración local del Worker y navegación táctil.


