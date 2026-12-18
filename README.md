# TensorThal Stock Monitor

**v0.1.0** · Monitor bursátil personal instalable en Android. Funciona con HTML, CSS y módulos JavaScript estáticos en GitHub Pages. Un Worker privado de Cloudflare consulta Twelve Data y Finnhub. El código y la interfaz son públicos. La API exige el token del propietario o un código de invitación individual autorizado.

[Activación desde Android](DEPLOYMENT.md) · [Arquitectura y contrato de datos](ARCHITECTURE.md) · [Cambios](CHANGELOG.md) · [Licencia](LICENSE)

## Primer uso

1. Activa Pages desde la rama `main` y el directorio `/docs`.
2. Conecta `worker/` a Workers Builds con el nombre `stock-monitor-api`.
3. Añade los tres secretos de ejecución en el Worker. Sigue la [guía paso a paso](DEPLOYMENT.md).
4. Abre la dirección que confirme GitHub Pages, pulsa **Conectar** e introduce la URL del Worker y el token personal. Comprueba los dos resultados del diagnóstico.

Sin credenciales puedes organizar el panel y registrar noticias y eventos propios. Las tarjetas muestran que falta conectar. No hay un modo de simulación. La página puede abrirse sin conexión tras la primera carga. Para consultar mercado se necesita red y una sesión válida.

## Invitaciones privadas (opcional)

En Configuración → Administración → Invitar compañeros, el propietario puede crear hasta 20 códigos individuales mediante un alias, sin correo electrónico. Copia el enlace al crearlo y envíalo de forma privada: contiene una credencial reutilizable hasta que se revoque. El invitado abre el enlace y pulsa Acceder; puede recordar su sesión durante 30 días. No compartas tu token de propietario. Los invitados tienen configuración de usuario y cierre de sesión; no ven campos del Worker, credenciales, diagnóstico ni gestión de invitados. Para volver a entrar tras cerrar sesión deben abrir su enlace privado. El propietario puede recuperar la pantalla de conexión de administrador desde la URL de la aplicación con el fragmento `#admin` tras cerrar sesión; siempre requiere el token válido.

El acceso compartido está **desactivado por defecto**. Habilítalo solamente si tus licencias permiten mostrar datos a terceros (los planes personales normalmente no lo permiten). Puedes preparar códigos sin habilitar datos, revocar un invitado o desactivar el acceso compartido completo. Las claves de proveedor siguen en Cloudflare; se almacenan únicamente hashes de los códigos y alias, con límites por invitado de 40 peticiones/minuto y 400/día más los presupuestos globales existentes. Los paneles y preferencias siguen locales a cada navegador. No hay registro público ni recuperación por correo.

## Uso del panel

- **Colecciones.** Pulsa el título o el menú. Hay siete colecciones iniciales. Los tres puntos junto al título permiten crear, duplicar, renombrar, borrar y cambiar el orden.
- **Añadir activo.** El botón **+** de la cabecera busca por nombre y ticker en el catálogo estadounidense. Con el Worker conectado puedes ampliar la búsqueda a Twelve Data; al seleccionar un símbolo se comprueba su histórico antes de añadirlo y se reutiliza el resultado. Puedes vincularlo a un emisor existente. El MIC distingue `XNAS:NVDA` de `XETR:NVD`. Las tarjetas identifican ADR y ETF. SPY, QQQ y FEZ representan índices mediante fondos y SOXX es un ETF.
- **Estilo y presets.** En Visualización → Estilo y presets puedes elegir fondo claro/oscuro, acento, texto y colores de subida y bajada. Los seis estilos incluidos y hasta 40 presets personales se guardan en el panel y se incluyen en su exportación. Cambia cualquier color con el selector o el campo hexadecimal y pulsa Guardar y aplicar; si editas un preset personal conserva su identidad. La interfaz ajusta el contraste cuando un color no es legible.
- **Calendario.** En Visualización → Calendario, consulta los resultados de emisores de la colección activa (sin pedir precios, históricos ni noticias). Empieza en el mes actual con agenda vertical comprimida. Despliega un mes o semana para ver todos los días y desplaza horizontalmente entre periodos; vuelve a comprimir para recuperar la agenda. Semanas ISO numeradas, hoy destacado, cambio de escala sin perder la fecha y zoom por gesto de pinza. Solo se representan fechas reales de Finnhub o entradas manuales; el zoom no hace nuevas peticiones.
- **Pantalla completa.** Visualización → Pantalla completa usa la API del navegador cuando está disponible. Si no está soportada, instala la PWA desde Chrome para ocultar la barra de navegación. La instalación no requiere repetirla con cada cambio: el service worker descarga las nuevas versiones al actualizar o abrir la aplicación; puede ser necesario volver a abrirla una vez.
- **Eventos y noticias.** Usa el menú para registrar material propio o gestionar entidades y vínculos. En cada tarjeta, **⋯** cambia las entidades relacionadas o recupera las relaciones del emisor. Los titulares muestran fuente, fecha y procedencia directa o relacionada. Pulsa el titular para ir al original cuando exista enlace y **Resumen** para ampliar el texto disponible. El calendario automático de Finnhub consulta resultados empresariales hasta 90 días (30 si se rechaza la cobertura); un 0 significa respuesta válida sin eventos publicados, mientras que — indica calendario no disponible o no aplicable. No se estiman fechas.
- **Orden de tarjetas.** Por defecto, mayor subida en la ventana elegida; también mayor caída u orden manual. Se mantiene la secuencia personalizada y los activos sin datos quedan al final.
- **Tiempo.** Las 24 horas naturales, la última sesión y el cambio sobre el cierre anterior tienen significados distintos. El periodo controla la gráfica y su selector permanece fijo al desplazarse. El botón rápido alterna Tarjetas y la última visualización secundaria elegida (Calendario por defecto), incluso después de recargar. En modos de comparación la divisa, la media y la explicación del cálculo están en Visualización. El dato de cierre anterior se conserva aparte. Amplía la tarjeta y desliza el dedo para ver precio y fecha; pulsa Zoom si quieres pellizcar o mover el gráfico. Los ejes de tiempo y precio se mantienen visibles.
- **Comparación.** En el selector de visualización elige rentabilidad, delta o delta suavizada. Activa y desactiva instrumentos en la leyenda. El selector de moneda permite comparar en divisa local o con tipos de cambio históricos simultáneos en EUR o USD.
- **Actualización.** Por defecto es manual. En Configuración puedes seleccionar 5, 15, 30 o 60 minutos. La caché se respeta también al pulsar actualizar. La opción de conservar gráficas y precios tras recargar reutiliza temporalmente datos en la misma pestaña, solo si el usuario confirma que tiene licencia para almacenarlos.
- **Copias.** Importar y exportar permite guardar el panel JSON. La exportación de registros de sesión y CSV requiere confirmar permisos de almacenamiento. Un panel importado no establece una conexión ni restaura el token.

## Cobertura y costes

El catálogo visible se limita provisionalmente a las cotizaciones estadounidenses en USD; Nasdaq, NYSE y otros mercados estadounidenses compatibles. Los instrumentos internacionales antiguos se conservan en los datos del panel, pero no se consultan. El catálogo no garantiza cobertura del plan; el monitor comprueba el histórico del símbolo seleccionado y oculta temporalmente tarjetas sin histórico ni precio cuando los proveedores rechazan la cobertura. Los errores de cuota, red y credenciales no eliminan ninguna tarjeta. Actualizar vuelve a comprobar las ocultas. Cada plan y mercado determinan el acceso, la resolución y la latencia. El acceso a Nasdaq no garantiza el acceso a Xetra, BME, Londres o Asia. Los ETF pueden diferir de sus índices.

| Proveedor | Uso en el monitor | Límites de referencia comprobados el 17 de diciembre de 2026 |
| --- | --- | --- |
| [Twelve Data](https://twelvedata.com/pricing) | Históricos, búsqueda, cotizaciones no estadounidenses y divisas | Basic anuncia 8 créditos por minuto y 800 al día. Una consulta múltiple de precio consume por símbolo. |
| [Finnhub](https://finnhub.io/pricing) | Cotizaciones de EE. UU., noticias y resultados | Free anuncia 60 llamadas por minuto para uso personal. La cobertura gratuita es principalmente estadounidense. |

Con ocho instrumentos estadounidenses, el histórico consume hasta ocho créditos de Twelve Data y la cotización se solicita a Finnhub primero. El diagnóstico, los históricos adicionales y las cotizaciones no estadounidenses pueden necesitar esperar al siguiente minuto. Finnhub no informa del estado abierto/cerrado; el monitor lo etiqueta como desconocido. La comprobación de conexión usa una cotización de Apple por proveedor si falta en caché. Los límites de la aplicación se aplican incluso con un plan superior. Empieza con una colección pequeña y la actualización manual.

Consulta las condiciones de [Twelve Data](https://twelvedata.com/terms) y [Finnhub](https://finnhub.io/terms-of-service) y los derechos de cada bolsa. Twelve Data describe Basic como uso interno **non-display** en su tabla. Verifica los derechos de visualización para tu caso antes de mostrar los datos. Mantén el token privado. Una suscripción personal no concede automáticamente derechos de redistribución, integración comercial, archivo histórico ni entrenamiento de modelos.

## Mantenimiento

El frontend no requiere compilación. `docs/vendor` incluye la versión fijada de [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) y su licencia Apache 2.0. El módulo se sirve desde el mismo origen. Las marcas identificativas se documentan en [BRANDS.md](BRANDS.md).

La comprobación de desarrollo usa Node 24, las dependencias bloqueadas de raíz y de `worker/` y Chromium. `npm test` cubre cálculos y contratos. `npm run check:worker` genera el paquete local mediante Wrangler. `npm run test:browser` verifica el frontend bajo `/Stock_monitor/` y ejecuta ese paquete en workerd, sin claves de proveedores. Estas tareas son para mantenimiento. El despliegue móvil se realiza íntegramente en los paneles web.

Cuando cambies el frontend, actualiza el identificador de caché y el inventario de archivos de `docs/sw.js`. El script `npm run vendor` copia el módulo de gráficas y su licencia desde la versión bloqueada.

