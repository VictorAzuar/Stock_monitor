# Guía de despliegue y conexión del administrador

Si la instancia ya está desplegada, sigue el [acceso desde un dispositivo nuevo](README.md#acceso-desde-un-dispositivo-nuevo): no repitas el despliegue. Para instalar una instancia nueva solo necesitas las interfaces web de GitHub, Cloudflare y los dos proveedores. Puedes activar **Sitio para ordenadores** en Chrome si una pantalla oculta las opciones avanzadas.

## 1. Publicar la interfaz

1. Abre [Settings → Pages del repositorio](https://github.com/VictorAzuar/Stock_monitor/settings/pages).
2. En **Build and deployment → Source** elige **Deploy from a branch**.
3. En **Branch** selecciona **main** y **/docs**. Pulsa **Save**.
4. Espera al despliegue en [Actions](https://github.com/VictorAzuar/Stock_monitor/actions). Cuando **Settings → Pages** indique que la página está publicada, usa **Visit site**. Guarda la URL que confirme GitHub.
5. Comprueba que ves **TensorThal Stock Monitor**, la colección **Artificial Intelligence** y **Conexión pendiente**.

El origen autorizado en el Worker es `https://victorazuar.github.io`. Es el dominio, sin la ruta del repositorio. Si usas un dominio personalizado, cambia `ALLOWED_ORIGIN` en [worker/wrangler.toml](worker/wrangler.toml) desde el editor web de GitHub. Mantén el esquema HTTPS, sin barra final. Guarda en `main`.

## 2. Conectar Cloudflare Workers a GitHub

1. En [Cloudflare](https://dash.cloudflare.com/) entra en tu cuenta y abre **Workers & Pages → Create application**. Selecciona la opción de Worker con **GitHub** o **Import a repository**.
2. Si te lo pide, crea tu subdominio de cuenta para `workers.dev`. Autoriza la aplicación de Cloudflare en GitHub solo para **VictorAzuar/Stock_monitor**. Selecciona el repositorio.
3. En la configuración del proyecto abre los ajustes avanzados y usa estos valores.

| Campo de Cloudflare | Valor |
| --- | --- |
| Worker name / Project name | `stock-monitor-api` |
| Production branch | `main` |
| Root directory | `worker` (carpeta `/worker` del repositorio) |
| Build command | Vacío |
| Deploy command | `npx wrangler deploy` |
| Builds for non-production branches | Desactivados para uso personal |
| Build variables and secrets | Vacío |

4. Pulsa **Save and Deploy** o **Deploy**. Cloudflare instala las dependencias del directorio seleccionado y ejecuta el comando de despliegue. Wrangler encuentra el archivo de configuración y crea el Durable Object SQLite a través de la migración `v1`. No necesitas crear bases de datos a mano.
5. Comprueba **Deployments** y copia el origen HTTPS asignado en **Settings → Domains & Routes → workers.dev**. Debe comenzar por `https://stock-monitor-api.` y terminar en `.workers.dev`. Usa la URL de producción del Worker, sin ruta, barra de API, parámetros ni URL de previsualización.

Si ya has creado un Worker llamado `stock-monitor-api`, abre **Settings → Builds → Connect** en él, vincula GitHub y configura los mismos campos. Los futuros cambios de `main` se desplegarán desde GitHub. Comprueba que el nombre del panel coincide con `name` en Wrangler. No elijas un proyecto de Cloudflare Pages para este backend.

## 3. Guardar los secretos de ejecución

1. Entra en [Twelve Data](https://twelvedata.com/account/api-keys) y en [Finnhub](https://finnhub.io/dashboard). Obtén la clave de cada proveedor en su panel.
2. Genera en tu gestor de contraseñas una cadena aleatoria de 48 letras y números para el acceso personal. Guárdala separada de las claves financieras. Se aceptan entre 32 y 256 caracteres ASCII imprimibles sin espacios.
3. Vuelve a **Workers & Pages → stock-monitor-api → Settings → Variables and Secrets**. Trabaja sobre producción. Pulsa **Add**, elige **Secret**, escribe el nombre exacto y pega directamente el valor. Repite con las tres filas.

| Nombre | Valor que guardas en Cloudflare |
| --- | --- |
| `TWELVE_DATA_API_KEY` | Clave de Twelve Data |
| `FINNHUB_API_KEY` | Clave de Finnhub |
| `APP_ACCESS_TOKEN` | Cadena personal del gestor de contraseñas |

4. Pulsa **Deploy** o **Save and deploy** y espera la nueva versión activa. Si se publican individualmente, completa los tres y comprueba la última versión.

Los tres secretos son de ejecución. Deja vacío **Build variables and secrets**. Evita pegarlos en GitHub, incidencias, capturas, URLs, conversaciones o registros. Si sospechas de una exposición, revoca el valor en el servicio de origen y actualiza el secreto en Cloudflare. El valor de un Secret existente no se puede volver a consultar en el dashboard. Si pierdes el token personal, genera uno nuevo, actualiza el secreto y vuelve a autenticarte. Rotarlo invalida las cookies de propietario e invitados, pero no revoca los códigos de invitación; revócalos desde Configuración → Administración → Invitar compañeros.

## 4. Iniciar y comprobar la sesión

1. En el ordenador o teléfono abre la dirección publicada que proporciona GitHub. Pulsa **Configuración → Acceso de administrador**. Si estás como invitado, cierra sesión y abre [el enlace de administrador](https://victorazuar.github.io/Stock_monitor/#admin).
2. Pega la dirección de producción copiada de tu propio Worker y **solo** el valor personal de `APP_ACCESS_TOKEN`. Comprueba el dominio de tu cuenta antes de confirmar. Pulsa **Conectar y verificar**.
3. La aplicación llama a `GET /v1/diagnostics` con la cabecera de sesión. Cada proveedor se verifica mediante una cotización independiente de AAPL. **Configuración → Administración → Verificar proveedores** repite el diagnóstico respetando la caché. Comprueba las dos filas. Un resultado positivo verifica el acceso a esa consulta concreta.
4. Abre NVIDIA en Nasdaq. Revisa proveedor, divisa, hora, estado y ventana. Cambia a **5 d**, amplía la tarjeta y gira el móvil. Mantén pulsada la gráfica para el cursor, arrastra para desplazarte y pellizca para ampliar. Prueba **Rentabilidad** con dos instrumentos. Las noticias y los próximos resultados dependen del proveedor y del momento.
5. En Chrome pulsa **⋮ → Instalar y crear acceso directo → Instalar**. Algunas versiones muestran **Instalar aplicación** o **Añadir a pantalla de inicio**. Abre la aplicación instalada y vuelve a introducir el token si comienza una sesión nueva.

La URL se conserva en el móvil. Marca **Mantener sesión durante 30 días en este dispositivo** si lo deseas. El Worker emite una cookie de acceso firmada, HttpOnly y particionada; el token original no se guarda en el navegador. Si el navegador bloquea la cookie o no eliges recordarla, el token se pierde al recargar. Cerrar sesión elimina la cookie si hay conexión; cambiar el secreto personal invalida todas las cookies. Utiliza esta opción solo en dispositivos de confianza. Los datos del proveedor no se guardan automáticamente. Si la licencia permite conservarlos durante una hora, activa **Conservar gráficas y precios al recargar la pestaña** en Preferencias; se reutilizan solo dentro de la misma pestaña y se elimina la caché al cerrar sesión o desactivarla.

## Si algo falla

| Indicación | Comprobación |
| --- | --- |
| 404 en el sitio | Verifica rama `main`, carpeta `/docs` y el resultado del despliegue de Pages. |
| Cloudflare no encuentra Wrangler o la configuración | Comprueba directorio `worker`, nombre exacto, despliegue de producción y dependencias de desarrollo habilitadas. |
| `TOKEN_SETUP` | Falta el secreto personal o no cumple la longitud y el formato. |
| `AUTH` | Vuelve a introducir el valor personal de producción. Abrir la URL de la API sin la cabecera no autentica. |
| Error de red o CORS | Confirma el dominio de producción del Worker y el origen de Pages. Desactiva una ruta de previsualización si se eligió por error. |
| `MISSING_KEY` o `PROVIDER_AUTH` | Falta una clave o el proveedor la ha rechazado. Revisa el nombre, el tipo Secret y la versión de producción. |
| `PLAN_OR_PERMISSION`, `NO_COVERAGE` o instrumento distinto | Revisa la suscripción, la bolsa y el símbolo. El diagnóstico de AAPL no acredita acceso a Europa o Asia. |
| `RATE_LIMIT` | Espera el intervalo indicado. Reduce las tarjetas o la frecuencia de actualización. |
| `DAILY_LIMIT` | El contador diario de Twelve Data se restablece a medianoche UTC. |
| Sin titulares o resultados | Puede no existir cobertura, una mención o un evento dentro de la ventana. Usa los registros manuales cuando corresponda. |

## Documentación oficial

[Publicación de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [Configuración de compilación](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Secretos de ejecución](https://developers.cloudflare.com/workers/configuration/secrets/) · [Instalación en Chrome Android](https://support.google.com/chrome/answer/9658361?hl=es&co=GENIE.Platform%3DAndroid)

