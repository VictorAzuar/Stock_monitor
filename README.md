# TensorThal Stock Monitor

**v0.1.0** · Monitor bursátil personal para móvil y escritorio, instalable como PWA. Funciona con HTML, CSS y módulos JavaScript estáticos en GitHub Pages. Un Worker privado de Cloudflare consulta Twelve Data y Finnhub. El código y la interfaz son públicos. La API exige el token del propietario o un código de invitación individual autorizado.

[Guía de despliegue](DEPLOYMENT.md) · [Arquitectura y contrato de datos](ARCHITECTURE.md) · [Cambios](CHANGELOG.md) · [Licencia](LICENSE)

## Manual de usuario administrador

Este manual está dirigido al propietario del monitor. Incluye el uso habitual de la aplicación y la administración de la infraestructura; no es un manual para invitados. El repositorio es público: aquí se documentan enlaces y nombres de secretos, nunca sus valores.

- [Acceso desde un dispositivo nuevo](#acceso-desde-un-dispositivo-nuevo)
- [Credenciales y paneles de administración](#credenciales-y-paneles-de-administración)
- [Instalación inicial](#instalación-inicial)
- [Invitaciones privadas](#invitaciones-privadas-opcional)
- [Uso del panel](#uso-del-panel)
- [Cobertura y costes](#cobertura-y-costes)
- [Diagnóstico y recuperación](#diagnóstico-y-recuperación)
- [Mantenimiento](#mantenimiento)

## Acceso desde un dispositivo nuevo

Si el monitor ya funciona en otro dispositivo, el Worker y las claves de los proveedores ya están configurados. **No necesitas crear otro Worker, registrar nuevas cuentas ni introducir las API keys financieras en la aplicación.**

1. Abre [TensorThal Stock Monitor](https://victorazuar.github.io/Stock_monitor/) en el ordenador o móvil.
2. En **Configuración → Acceso de administrador** introduce el origen HTTPS de tu Worker (formato `https://stock-monitor-api.<cuenta>.workers.dev`, sin rutas ni parámetros). Puedes consultarlo en Cloudflare, en **Workers & Pages → stock-monitor-api → Settings → Domains & Routes**.
3. En **Token de administrador** pega el valor original de `APP_ACCESS_TOKEN` guardado en tu gestor de contraseñas. No es la clave API de Cloudflare ni una clave de proveedor.
4. Si el dispositivo es de confianza, marca **Mantener sesión durante 30 días en este dispositivo** y pulsa **Conectar y verificar**.
5. Comprueba que Configuración indica **Administrador** y que en **Administración → Verificar proveedores** aparecen las dos comprobaciones.

Si has usado ese navegador como invitado, cierra su sesión y abre el [acceso específico de administrador](https://victorazuar.github.io/Stock_monitor/#admin). El enlace no autentica por sí solo: sigue exigiendo el token válido. Cerrar sesión en un dispositivo no cierra la sesión de los demás ni borra tus dashboards locales.

### Instalación como aplicación

En Android o en un navegador de escritorio compatible (Chrome o Edge), abre el sitio y utiliza la opción de instalar la aplicación o añadirla a la pantalla de inicio si aparece. También puedes utilizar el modo **Pantalla completa** de Visualización. El monitor funciona igualmente en una pestaña normal.

Los dashboards, estilos y preferencias se guardan en el navegador; no se sincronizan automáticamente entre móvil y ordenador. Usa **Importar y exportar → Descargar panel JSON** en el dispositivo de origen y **Restaurar panel JSON** en el destino. El archivo no incluye credenciales. Comprueba el contenido antes de importarlo, porque sustituye el panel local.

## Credenciales y paneles de administración

### Enlaces directos

| Servicio | Dónde acceder | Secreto de ejecución | Dónde se introduce |
| --- | --- | --- | --- |
| Twelve Data | [API Keys](https://twelvedata.com/account/api-keys) · [Documentación](https://twelvedata.com/docs) | `TWELVE_DATA_API_KEY` | Cloudflare únicamente |
| Finnhub | [Dashboard / API Key](https://finnhub.io/dashboard) · [Documentación](https://finnhub.io/docs/api) | `FINNHUB_API_KEY` | Cloudflare únicamente |
| Cloudflare | [Dashboard](https://dash.cloudflare.com/) · [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/) | `APP_ACCESS_TOKEN` | Cloudflare y formulario de acceso de administrador |
| GitHub | [Repositorio](https://github.com/VictorAzuar/Stock_monitor) · [Pages](https://github.com/VictorAzuar/Stock_monitor/settings/pages) · [Actions](https://github.com/VictorAzuar/Stock_monitor/actions) | No requiere un token adicional para acceder al monitor | Publicación y mantenimiento |

Los dos paneles de proveedores requieren iniciar sesión en la cuenta con la que se obtuvo cada clave. No necesitas generar una nueva para cada ordenador.

### Configurar o recuperar el token de administrador

`APP_ACCESS_TOKEN` es un secreto que genera el propietario, no una API key emitida por Cloudflare. Guarda una cadena aleatoria de 48 caracteres alfanuméricos en un gestor de contraseñas (el Worker admite entre 32 y 256 caracteres ASCII imprimibles sin espacios). Usa el mismo valor en el Worker y en el formulario de administrador.

Los secretos de tipo **Secret** no muestran su valor después de guardarlos en Cloudflare. Si no conservas el token original, no intentes extraerlo de una sesión del móvil ni modificar código para revelarlo:

1. Genera un token nuevo en tu gestor de contraseñas.
2. En [Cloudflare](https://dash.cloudflare.com/) abre **Workers & Pages → stock-monitor-api → Settings → Variables and Secrets**.
3. Edita el secreto de producción `APP_ACCESS_TOKEN`, pega el nuevo valor, guarda y despliega.
4. Vuelve a autenticarte con el token nuevo en cada dispositivo. La rotación invalida el token antiguo y todas las cookies firmadas con él (incluidas las de invitados). Las invitaciones no revocadas siguen siendo válidas y pueden utilizarse para volver a entrar.
5. Si sospechas de la exposición de una invitación, revócala desde la administración: rotar el token del propietario no revoca los códigos individuales.

No se necesita una **Cloudflare API Token** de cuenta para iniciar sesión. Conserva los tres secretos fuera del repositorio, las capturas, los enlaces públicos y los registros. No compartas el token de propietario.

## Instalación inicial

Solo para desplegar una instancia nueva:

1. Activa GitHub Pages desde la rama `main` y el directorio `/docs`.
2. Conecta `worker/` a Workers Builds con el nombre `stock-monitor-api`.
3. Añade los tres secretos de ejecución como tipo **Secret** en producción. Configura `ALLOWED_ORIGIN` con el origen exacto del frontend (para Pages, `https://victorazuar.github.io`, sin ruta).
4. Espera al despliegue y accede como administrador siguiendo los pasos anteriores.

La [guía de despliegue completa](DEPLOYMENT.md) incluye los parámetros de compilación, rutas y configuración de Cloudflare. No es necesario aprovisionar manualmente una base de datos: el Worker utiliza un Durable Object configurado en Wrangler.

Sin credenciales puedes organizar el panel y registrar noticias y eventos propios. Las tarjetas muestran que falta conectar. No hay un modo de simulación. La página puede abrirse sin conexión tras la primera carga. Para consultar mercado se necesita red y una sesión válida.

## Invitaciones privadas (opcional)

En Configuración → Administración → Invitar compañeros, el propietario puede crear hasta 20 códigos individuales mediante un alias, sin correo electrónico. Copia el enlace al crearlo y envíalo de forma privada: contiene una credencial reutilizable hasta que se revoque. El invitado abre el enlace y pulsa Acceder; puede recordar su sesión durante 30 días. No compartas tu token de propietario. Los invitados tienen configuración de usuario y cierre de sesión; no ven campos del Worker, credenciales, diagnóstico ni gestión de invitados. Para volver a entrar tras cerrar sesión deben abrir su enlace privado. El propietario puede recuperar la pantalla de conexión de administrador desde la URL de la aplicación con el fragmento `#admin` tras cerrar sesión; siempre requiere el token válido.

El acceso compartido está **desactivado por defecto**. Habilítalo solamente si tus licencias permiten mostrar datos a terceros (los planes personales normalmente no lo permiten). Puedes preparar códigos sin habilitar datos, revocar un invitado o desactivar el acceso compartido completo. Las claves de proveedor siguen en Cloudflare; se almacenan únicamente hashes de los códigos y alias, con límites por invitado de 40 peticiones/minuto y 400/día más los presupuestos globales existentes. Los paneles y preferencias siguen locales a cada navegador. No hay registro público ni recuperación por correo.

## Uso del panel

- **Colecciones.** Pulsa el título o el menú. Hay siete colecciones iniciales. Crea una colección con un nombre y varios activos seleccionados a la vez; puedes cambiar la búsqueda sin perder la selección. Guardar como nueva colección, en el menú de colecciones o Visualización, copia todos los activos guardados y activa la copia sin modificar la composición actual de la original. Gestionar colección permite renombrar, borrar y cambiar el orden.
- **Añadir activo.** El botón **+** de la cabecera y las celdas vacías de la última fila (también en móvil) buscan por nombre y ticker en el catálogo estadounidense. Con el Worker conectado puedes ampliar la búsqueda a Twelve Data; al seleccionar un símbolo se comprueba su histórico antes de añadirlo y se reutiliza el resultado. Puedes vincularlo a un emisor existente. El MIC distingue `XNAS:NVDA` de `XETR:NVD`. Las tarjetas identifican ADR y ETF. La × junto al botón de ampliar quita el instrumento solo de la colección activa, sin borrar su ficha ni sus otras colecciones. SPY, QQQ y FEZ representan índices mediante fondos y SOXX es un ETF.
- **Escritorio.** Abre o cierra la barra lateral desde el menú de la cabecera; el estado se recuerda en el dispositivo. Contiene colecciones, accesos a Visualización y configuración. La barra lateral ocupa el alto disponible debajo de la cabecera. La cuadrícula elige filas y columnas según el número de activos, la proporción de la ventana y los mínimos de legibilidad. Reparte el ancho y alto disponible entre las filas reales (hasta 7 columnas y 3 filas visibles en un monitor amplio; scroll vertical cuando no caben). Cuatro activos pueden ocupar la pantalla en 2 × 2, sin celdas de relleno. Solo los huecos de la última fila muestran botones para añadir activos, sin consultas adicionales. Pulsa Eventos o Noticias para abrir un panel flotante con el detalle, sin cambiar el tamaño de las tarjetas. Al salir con el ratón del panel y la tarjeta, o pulsar Escape, se cierra. En móvil se conservan las columnas responsivas y los gestos táctiles, con tarjetas más compactas y dos botones de detalle independientes que abren un diálogo desplazable. La información técnica se puede consultar desde ⋯ → Estado de los datos, sin nuevas peticiones.
- **Estilo y presets.** En Visualización → Estilo y presets puedes elegir fondo claro/oscuro, acento, texto y colores de subida y bajada. Los seis estilos incluidos y hasta 40 presets personales se guardan en el panel y se incluyen en su exportación. Cambia cualquier color con el selector o el campo hexadecimal y pulsa Guardar y aplicar; si editas un preset personal conserva su identidad. La interfaz ajusta el contraste cuando un color no es legible.
- **Calendario.** En Visualización → Calendario, consulta los resultados de emisores de la colección activa (sin pedir precios, históricos ni noticias). Empieza en el mes actual con agenda vertical comprimida. Despliega un mes o semana para ver todos los días y desplaza horizontalmente entre periodos; vuelve a comprimir para recuperar la agenda. Semanas ISO numeradas, hoy destacado, cambio de escala sin perder la fecha y zoom por gesto de pinza. Solo se representan fechas reales de Finnhub o entradas manuales; el zoom no hace nuevas peticiones.
- **Pantalla completa.** Visualización → Pantalla completa usa la API del navegador cuando está disponible. Si no está soportada, instala la PWA desde Chrome para ocultar la barra de navegación. La instalación no requiere repetirla con cada cambio: el service worker descarga las nuevas versiones al actualizar o abrir la aplicación; puede ser necesario volver a abrirla una vez.
- **Eventos y noticias.** Usa el menú para registrar material propio o gestionar entidades y vínculos. En cada tarjeta, **⋯** cambia las entidades relacionadas o recupera las relaciones del emisor. Los titulares muestran fuente, fecha y procedencia directa o relacionada. Pulsa el titular para ir al original cuando exista enlace y **Resumen** para ampliar el texto disponible. El calendario automático de Finnhub consulta resultados empresariales hasta 90 días (30 si se rechaza la cobertura); un 0 significa respuesta válida sin eventos publicados, mientras que — indica calendario no disponible o no aplicable. No se estiman fechas.
- **Orden de tarjetas.** Por defecto, mayor caída en la ventana elegida; también mayor subida u orden manual. El antiguo orden por defecto se migra una vez; las preferencias posteriores se conservan. Se mantiene la secuencia personalizada y los activos sin datos quedan al final.
- **Tiempo.** Las 24 horas naturales, la última sesión y el cambio sobre el cierre anterior tienen significados distintos. El periodo controla la gráfica y su selector permanece fijo al desplazarse. El botón rápido alterna Tarjetas y la última visualización secundaria elegida (Calendario por defecto), incluso después de recargar. En modos de comparación la divisa, la media y la explicación del cálculo están en Visualización. La variación junto al precio muestra el cambio absoluto en divisa y porcentual frente al cierre anterior; el porcentaje sobre la gráfica corresponde a su ventana. En Visualización, Detalles de ejes añade la divisa a las etiquetas del eje de precio y la referencia de tiempo al pie. Amplía la tarjeta y desliza el dedo para ver precio y fecha; con ratón, salir por arriba fija el cursor y salir por un lateral o por abajo lo borra; pulsa Zoom si quieres pellizcar o mover el gráfico. El selector temporal de la vista ampliada consulta únicamente ese activo, sin cambiar el periodo de la colección. Mientras está ampliado, las actualizaciones periódicas se centran en ese activo. Los ejes de tiempo y precio se mantienen visibles.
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

## Diagnóstico y recuperación

Desde **Configuración → Administración → Verificar proveedores**, comprueba el estado de Twelve Data y Finnhub. El diagnóstico consulta una cotización de AAPL por proveedor y respeta la caché; no garantiza acceso a todos los mercados o series.

| Síntoma | Qué comprobar |
| --- | --- |
| No aparece Administración | Verifica que la sesión corresponde al propietario. Si estás como invitado, cierra esa sesión y abre el acceso `#admin`. |
| `AUTH` o credencial incorrecta | Comprueba que introdujiste `APP_ACCESS_TOKEN` y no una API key financiera. Si has rotado el secreto, usa el nuevo valor. |
| `TOKEN_SETUP` | Comprueba que el secreto está definido en el Worker de producción y cumple el formato. |
| `MISSING_KEY` / `PROVIDER_AUTH` | Comprueba los nombres exactos y los valores en los paneles de los proveedores. Actualiza únicamente el secreto afectado y despliega. |
| Error de red o CORS | Comprueba el origen de producción del Worker, `ALLOWED_ORIGIN` y la conectividad. |
| `RATE_LIMIT` / `DAILY_LIMIT` | Espera al reinicio de la cuota; reduce la frecuencia de actualización o el número de activos consultados. |
| `PLAN_OR_PERMISSION` / `NO_COVERAGE` | Revisa la cobertura y los derechos de mercado del plan; el diagnóstico de AAPL no acredita acceso a Europa o Asia. |
| Versión antigua de la interfaz | Recarga o cierra y vuelve a abrir la PWA. Revisa [Actions](https://github.com/VictorAzuar/Stock_monitor/actions) y el estado de Pages. |
| Fallo del backend | Revisa **Workers & Pages → stock-monitor-api → Deployments / Observability** en Cloudflare. No incluyas secretos ni códigos en capturas o informes. |

El diagnóstico no modifica las claves. Los cambios de documentación no requieren regenerar credenciales. Para detener el acceso compartido, deshabilita la compartición o revoca el invitado correspondiente.

## Mantenimiento

El frontend no requiere compilación. `docs/vendor` incluye la versión fijada de [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) y su licencia Apache 2.0. El módulo se sirve desde el mismo origen. Las marcas identificativas se documentan en [BRANDS.md](BRANDS.md).

La comprobación de desarrollo usa Node 24, las dependencias bloqueadas de raíz y de `worker/` y Chromium. `npm test` cubre cálculos y contratos. `npm run check:worker` genera el paquete local mediante Wrangler. `npm run test:browser` verifica el frontend bajo `/Stock_monitor/` y ejecuta ese paquete en workerd, sin claves de proveedores. Estas tareas son para mantenimiento. El despliegue se realiza íntegramente en los paneles web.

Cuando cambies el frontend, actualiza el identificador de caché y el inventario de archivos de `docs/sw.js`. El script `npm run vendor` copia el módulo de gráficas y su licencia desde la versión bloqueada.

