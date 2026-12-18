# Arquitectura · v0.1.0

## Flujo y límites de confianza

1. GitHub Pages entrega la interfaz de `docs/`. No ejecuta lógica privada ni recibe claves financieras. El servicio de instalación almacena únicamente una lista cerrada de recursos de la aplicación en su propio ámbito.
2. El cliente conserva el token personal en memoria y lo envía por HTTPS mediante `Authorization: Bearer`. Al elegir recordar sesión, el Worker emite una cookie de 30 días firmada por HMAC-SHA-256, con Secure, HttpOnly, SameSite=None y Partitioned; no contiene el token personal. La cookie se acepta solo con el origen permitido. El cliente conserva únicamente el origen recordado y comprueba la sesión sin consumir créditos de proveedor. Rechaza redirecciones y URL con usuario, contraseña, parámetros o rutas. La URL debe corresponder al subdominio de producción del Worker del propietario. Comprueba el nombre de la cuenta al pegarla.
3. El Worker comprueba método, origen, token, operación y parámetros. El preflight de CORS no consume datos. La comparación del token recorre dos resúmenes SHA-256 de longitud fija. Las respuestas HTTP son privadas y llevan `no-store`. No se imprimen cabeceras, credenciales ni cuerpos de error externos.
4. Un Durable Object SQLite llamado `MarketGate` centraliza contadores de uso para la cuenta personal. Las operaciones de lectura y escritura de contadores son síncronas. La caché y las promesas compartidas permanecen en la memoria del objeto. Una expulsión de memoria pierde la caché pero conserva los contadores.
5. Cada adaptador usa una lista fija de dominios y rutas HTTPS. Twelve Data recibe su cabecera `Authorization` con el esquema `apikey`. Finnhub recibe `X-Finnhub-Token`. Se desactivan las redirecciones y se seleccionan campos concretos para la respuesta.
6. La PWA alinea y transforma las muestras localmente. Datos, metadatos de calidad y procedencia se pueden exportar por acción explícita. Los registros de proveedores no se escriben en la base de datos del Worker. Si el usuario autoriza la caché temporal privada de la pestaña, se reutilizan precios e históricos durante un máximo de una hora, con TTL de frescura independiente, sin guardar credenciales ni noticias. Las muestras anteriores se etiquetan si la actualización falla; la caché se purga al acceder/actualizar, desactivar o cerrar sesión y no se incluye en exportaciones del panel.

El origen de Pages abarca también otros proyectos publicados en el mismo dominio. La autenticación sigue siendo obligatoria, por token o cookie. Otros proyectos del mismo origen podrían realizar peticiones autenticadas mientras la cookie sea válida. Protege la cuenta GitHub, los permisos de escritura y el código de todos los proyectos que compartan ese origen. El almacenamiento local del navegador no es una caja fuerte. El propietario puede emitir códigos criptográficos individuales de invitación, que se almacenan por SHA-256 en el Durable Object existente junto con un alias. Las sesiones de invitados incluyen el identificador firmado y verifican revocación, habilitación y límites en el servidor; no pueden gestionar invitaciones. El registro es cerrado y la compartición está desactivada inicialmente por licencias. Cerrar sesión elimina la cookie del navegador si hay conexión; cambiar el token personal invalida todas las cookies emitidas, y revocar un código bloquea su uso y el de sus cookies en nuevas peticiones. El código de invitación es reutilizable hasta revocación; no hay recuperación de código. Su fragmento URL se elimina al abrir el enlace. Las respuestas ya recibidas pueden permanecer en la caché local hasta su vencimiento.

## API de lectura

Todas las rutas se atienden mediante `GET` autenticado. La respuesta incluye `schemaVersion: 1` y `data` o `error`. El error contiene código, proveedor y segundos de espera cuando proceda. Los lotes y el diagnóstico admiten errores por elemento. Los símbolos se envían mediante `URLSearchParams`.

| Ruta | Parámetros | Contenido |
| --- | --- | --- |
| `/v1/diagnostics` | Ninguno | Resultado independiente de una consulta real a AAPL por proveedor, sin valores de las claves. |
| `/v1/search` | `q` | Catálogo de Twelve Data, hasta 50 coincidencias con mercado, zona y moneda. |
| `/v1/metadata` | `asset` | Coincidencia exacta mediante el catálogo. |
| `/v1/quotes` | `assets` | Lista de hasta cuatro identificadores del mismo MIC, separados por comas. Precio, cierre previo, tiempo, estado si existe, advertencia de alternativa y procedencia. |
| `/v1/series` | `asset`, `window` | Serie OHLC de Twelve Data con volumen cuando exista. |
| `/v1/fx` | `pair`, `window` | Histórico del par en el mismo intervalo, por ejemplo `USD/EUR`. |
| `/v1/news` | `asset` | Noticias de empresa de Finnhub, últimos siete días. |
| `/v1/headlines` | Ninguno | Titulares generales para búsqueda literal de nombres sin cobertura directa. |
| `/v1/events` | `asset` | Calendario de resultados de los próximos 30 días. |

`asset` es `MIC:TICKER`. Se usa el MIC operativo XNAS para los segmentos Nasdaq XNGS, XNMS y XNCM. Se verifica el símbolo y MIC de la respuesta de Twelve Data antes de usarla. Las cotizaciones de EE. UU. con símbolo compatible se consultan primero en Finnhub para liberar créditos de históricos de Twelve Data. Si falla, se consulta Twelve Data y se indica el fallo original. No se sustituye una cotización extranjera por una estadounidense. Las noticias y resultados se vinculan al emisor. Una cotización extranjera puede compartir noticias con una cotización de EE. UU. sin compartir su precio.

## Carga y calidad

- El orden automático de tarjetas utiliza el retorno porcentual de la primera a la última muestra disponible en la ventana, en divisa local; no es beneficio realizado. El orden manual original no se modifica. Para completar la clasificación se consultan históricos fuera de pantalla de forma secuencial con prioridad inferior a los visibles, pausas ante límites y reutilización de las cachés. El cliente agrupa solicitudes de cotización por mercado. Deduplica las peticiones en curso y limita a cuatro las concurrentes. Prioriza el histórico de las tarjetas visibles y después los precios y las noticias. En comparativas solicita todas las series activas y omite precios y noticias. Los cambios de panel invalidan resultados anteriores.
- La actualización automática se pausa cuando el documento deja de estar visible. Las solicitudes ya iniciadas pueden terminar. Al regresar se reanuda la cola y se respetan las cachés. El botón manual tampoco salta la caché.
- El Worker limita el uso autenticado a 160 operaciones por minuto. Cuenta 8 créditos por minuto y 800 por día UTC para Twelve Data y 60 solicitudes por minuto con una ráfaga máxima de 25 por segundo para Finnhub. Las cotizaciones agrupadas en Twelve Data consumen un crédito por instrumento; Finnhub es preferente en EE. UU. Las llamadas desde otros programas ajenos al monitor también pueden agotar los límites del proveedor.
- En la memoria del Worker, los precios duran 60 segundos, las series intradía 240 segundos, las diarias y noticias 15 minutos, los metadatos una hora y los resultados seis horas. La caché de sesión del navegador también puede reutilizar la última respuesta. El diagnóstico respeta los 60 segundos de cotización. El cliente reutiliza una cotización con estado cerrado explícito hasta 15 minutos; no infiere cierre por horario ni cuando Finnhub devuelve estado desconocido.
- Se reintentan hasta dos veces errores transitorios de proveedor con espera exponencial y variación aleatoria. Ante un 429 externo se comunica el plazo de espera y se suspenden temporalmente nuevas llamadas a ese proveedor, sin bloquear los aciertos de caché. Las tarjetas activas pueden reintentar hasta tres veces las partes afectadas, conservando los resultados exitosos. Si la cuota diaria se agota, se espera al reinicio o a una nueva consulta del usuario.
- Las horas internas se expresan en segundos Unix. Las etiquetas usan la zona local del dispositivo. En precios se utiliza `last_quote_at` cuando existe. Si únicamente existe la apertura de la vela, se etiqueta. El estado abierto o cerrado procede de `is_market_open`. La ausencia de este campo aparece como desconocida.
- La antigüedad es una heurística. Con mercado abierto y hora de muestra disponible, más de 15 minutos indica retraso y más de una hora indica dato obsoleto. Pasados cuatro días se avisa también con el mercado cerrado. Una marca reciente no garantiza derechos de datos en tiempo real.

## Ventanas y comparación

| Ventana | Resolución | Selección |
| --- | --- | --- |
| `24h` | 5 minutos | Últimas 24 horas naturales. En fin de semana sin negociación hoy, o sin muestras en la ventana, se usa y etiqueta la última sesión recibida. |
| `session` | 5 minutos | Fecha de la última sesión según la zona de la bolsa. Puede estar en curso. |
| `5d` | 15 minutos | Cinco días naturales. |
| `1m` | 30 minutos | Un mes de calendario. |
| `3m`, `6m`, `1y`, `5y` | Día | Meses de calendario. El histórico efectivo depende del proveedor y del instrumento. |

No se infieren festivos ni se inventan horarios de apertura. Las velas intradía usan UTC. Una vela diaria es la fecha local de sesión de la bolsa. Se transporta como medianoche UTC y se muestra como fecha sin hora. La comparación diaria alinea fechas, aunque las bolsas cierren en instantes distintos. Cada retorno usa el cierre de vela, sin dividendos reinvertidos, gastos ni impuestos.

- Rentabilidad normalizada = `100 × (P(t) / P(t0) − 1)`, desde la primera muestra positiva y finita de cada serie.
- Delta = `100 × (P(t) / P(t−1) − 1)`. Los intervalos intradía discontinuos no generan deltas. Para barras diarias se comparan sesiones consecutivas observadas. Si los puntos de partida de dos deltas en una misma fecha difieren se omite ese contraste.
- Delta suavizada = media aritmética móvil de 2 a 50 deltas, con ventana completa y reinicio en discontinuidades.
- El alineamiento usa la unión de timestamps. Las ausencias se representan sin valor. La conversión a EUR o USD requiere el cambio histórico del mismo intervalo. La serie de peniques británicos se escala antes de convertir. El monitor omite las muestras sin cambio y lo indica. No se sustituye el cambio histórico por el actual.

## Persistencia y futura integración

El panel `schemaVersion=1` vive en localStorage y tiene una copia en IndexedDB. El importador reconstruye campos admitidos, comprueba identificadores y referencias y descarta configuración de red. La URL se guarda aparte. El JSON del panel permite restauración. El JSON de registros es un formato de análisis independiente.

| Registro | Campos principales |
| --- | --- |
| Entidad | `id`, `name`. Puede no tener instrumentos. |
| Instrumento | `id`, `entity`, `ticker`, `mic`, `exchange`, `currency`, `timezone`, `type`, `symbols.td` y `symbols.fh`. |
| Relación | `from` informa a `to`. Una excepción por instrumento reemplaza su lista de fuentes. |
| Colección | `id`, `name` y `assets` ordenados. |
| Cotización | `price`, `previousClose`, `currency`, `open`, `time`, `timeKind`, `retrievedAt`, `provider`. |
| Histórico | `interval`, `provider`, `retrievedAt`, `timeKind`, `dropped` y muestras con `time`, OHLC y volumen. |
| Noticia o evento | `id`, `entity`, `kind`, `headline`, `summary`, `source`, `url`, `publishedAt`, `eventDate`, `retrievedAt`, `category`, `provider`. Los duplicados conservan `origins`. |
| Exportación de sesión | `schemaVersion`, `exportedAt`, `dashboard`, `entries` con instrumentos, cotizaciones, series, cambios, noticias, acontecimientos y calidad. |

El adaptador `collect` admite otras fuentes que devuelvan estos registros. Para una integración posterior con TensorThal, conserva los registros originales y añade resultados derivados en tablas independientes con referencias a sus entradas, versiones, tiempos de ejecución, permisos y procedencia. Los estudios históricos, logs de análisis, hipótesis, anomalías, LLM y paper trading quedan fuera de esta versión. Los vínculos informativos expresan selección manual, sin inferir causalidad.

## Referencias

[Twelve Data, mercado](https://twelvedata.com/docs/market-data/time-series) · [Cotizaciones](https://twelvedata.com/docs/market-data/quote) · [Consultas por lotes](https://support.twelvedata.com/en/articles/5203360-batch-api-requests) · [Finnhub](https://finnhub.io/docs/api) · [Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) · [Lightweight Charts](https://tradingview.github.io/lightweight-charts/docs)


