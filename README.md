# Catálogo digital de joyería

Catálogo público y panel privado para registrar joyas desde el celular. La administradora toma una foto, **Gemini** sugiere sus características y **Higgsfield** genera dos fotografías publicitarias. Los visitantes ven el catálogo y consultan cada pieza por WhatsApp.

| Pieza | Tecnología |
|---|---|
| Framework | Astro 7 + TypeScript (adaptador `@astrojs/node`, servidor independiente) |
| Autenticación | Firebase Authentication (correo y contraseña, una administradora) |
| Base de datos | Firebase Realtime Database |
| Fotografías | Cloudflare R2 (sustituye a Firebase Storage: no requiere plan Blaze) |
| Análisis de fotos | Gemini API (`generateContent`, salida JSON con esquema) |
| Imágenes publicitarias | Higgsfield API (asíncrona, con estimación de costo) |
| Hosting | Render (Web Service, Node 22) |

> **Cambio respecto al plan original:** las fotos se guardan en Cloudflare R2 en lugar de Firebase Storage. Así el proyecto de Firebase puede quedarse en el plan gratuito Spark. Las reglas de seguridad de los archivos se sustituyen por endpoints que validan a la administradora antes de emitir URLs de subida firmadas.

---

## 1. Arquitectura

```
Navegador (catálogo)  ──SSR──▶  Astro (Node) en Render  ──Admin SDK──▶  RTDB  catalog/
Navegador (admin)     ──Bearer ID token──▶  /api/*  ──▶  Gemini · Higgsfield · R2 · RTDB products/
Navegador (admin)     ──PUT con URL firmada──▶  R2 (foto original)
Navegador (admin)     ──SDK cliente (solo lectura)──▶  RTDB products/  (reglas: claim admin)
```

- **Páginas públicas** (`/`, `/producto/[id]`): se renderizan en el servidor con `Cache-Control: s-maxage=60, stale-while-revalidate=600`, que aprovecha cualquier CDN que pongas delante, como Cloudflare. Tienen metadatos SEO, Open Graph y JSON-LD para que se vean bien al compartirse por WhatsApp.
- **Panel `/admin`**: HTML estático (pre-renderizado). La sesión se valida en el navegador y **en cada endpoint**.
- **Endpoints `/api/*`**: los únicos que conocen las claves de Gemini, Higgsfield, R2 y Firebase Admin.

### Estructura

```
src/
  pages/
    index.astro                 Catálogo (SSR)
    producto/[id].astro         Detalle de producto (SSR)
    admin/                      Login, dashboard, lista, alta y edición (estáticas)
    api/
      products/index.ts         POST  crea borrador + URL de subida
      products/[id].ts          PATCH edita/publica · DELETE elimina
      ai/analyze-jewelry.ts     POST  análisis con Gemini
      ai/generate-jewelry-images.ts  POST  estimación o envío a Higgsfield
      ai/generation-status.ts   GET   avance + guardado de resultados en R2
  services/
    firebase/  firebase-admin.service.ts · firebase-client.service.ts
    auth/      auth.service.ts            (requireAdmin)
    storage/   r2.service.ts
    products/  product.service.ts · catalog.service.ts
    ai/        gemini.service.ts · higgsfield.service.ts · jewelry-prompts.ts · generation.service.ts
  client/      sesión, cámara, compresión de imágenes, utilidades del panel
  components/  catalog/ · products/ · ui/
  layouts/     BaseLayout (SEO) · AdminLayout
  lib/         http, validación, formato, WhatsApp, imágenes
  types/       product.ts
firebase/database.rules.json
scripts/       set-admin · test-r2 · compare-higgsfield-models
```

### Modelo de datos (Realtime Database)

```
products/{id}        Registro completo. Solo lo lee y escribe la administradora.
  code               "JOY-000001"  (consecutivo, inmutable)
  name, category, price, description, apparentMaterial, colors[], stone, style, shape, features[]
  availability       available | sold_out
  status             draft | published | archived
  images/original    { key, url, width, height, contentType }
  images/generated/{product|lifestyle}  { key, url, type, model, createdAt }
  ai/analysisStatus  pending | analyzing | completed | failed
  ai/analysis        sugerencia original de Gemini (para consulta)
  ai/generationStatus  idle | generating | completed | failed
  ai/generationJobs/{product|lifestyle}  { requestId, statusUrl, status, model, estimatedCostUsd, error, submittedAt, completedAt }
  ai/generationAttempts, ai/lastGeneratedAt
  createdAt, updatedAt, publishedAt

catalog/{id}         Proyección pública (solo productos publicados con precio).
                     Sin datos de IA, costos ni estados internos.

counters/productCode Contador del código. Solo el servidor.

settings/drop        { enabled, name, startsAt, endsAt }  Drop de temporada. Solo el servidor.
coupons/{código}     { percent, note, createdAt, expiresAt, state, order: { token, until } }  Cupón impreso. Solo el servidor.
hunt                 { round, enabled, icon, percent, total, spots, claims }  Íconos escondidos, dinámica vigente. Solo el servidor.
huntRounds/{id}      { name, icon, percent, total, startedAt, endedAt, people/{tel} }  Historial de lanzamientos. Solo el servidor.
rosca/round          Lanzamiento más reciente de la Rosca de Reyes. Solo el servidor.
roscaRounds/{id}     { name, prizes[], monito: { percent, chance, max }, monitos, startsAt, closesAt, validUntil, endedAt, people/{tel} }  Sus lanzamientos. Solo el servidor.
goal/round           Lanzamiento más reciente de "Meta entre todas". Solo el servidor.
goalRounds/{id}      { name, target, percent, consolation, closesAt, keepOpen, startedAt, reachedAt, endedAt, people/{tel} }  Sus lanzamientos. Solo el servidor.
quiz                 { round, content, styles/{id} }  "¿Qué joya eres?": lanzamiento más reciente, textos y estilos de cada joya. Solo el servidor.
quizRounds/{id}      { name, percent, bonus, startedAt, endedAt, people/{tel} }  Sus lanzamientos. Solo el servidor.
content/{id}         { theme, title, model, createdAt, images[3] }  Imágenes para historias: diseño, texto, estado y fondo en R2. Solo el servidor.
holds/{id}           { token, until, ordered }  Apartado temporal. Solo el servidor; vence por fecha, sin tareas programadas.
```

En R2 los archivos quedan así: `products/{id}/original/original-<timestamp>.jpg` y `products/{id}/generated/{product|lifestyle}-<timestamp>.png`. Los fondos de las historias van en `content/{id}/{n}-{intento}.webp`. Nunca se sobrescribe un archivo existente y la foto original se conserva siempre.

---

## 2. Requisitos

- Node **22.23.4 o superior**, que es lo que exigen Astro 7 y `firebase-admin` 14. Con nvm: `nvm install 22 && nvm use` (el repositorio incluye `.nvmrc`).
- Una cuenta de Firebase y un proyecto en plan Spark (gratuito).
- Una cuenta de Cloudflare con R2 activado.
- Una API key de Gemini ([Google AI Studio](https://aistudio.google.com/)).
- Una API key de Higgsfield con saldo, en formato `<key-id>:<key-secret>` ([documentación](https://docs.higgsfield.ai/docs/api-reference/overview)).
- Una cuenta de Render para desplegar (Web Service Starter o superior).

```bash
npm install
cp .env.example .env   # y completa los valores (ver sección 9)
```

---

## 3. Firebase

El proyecto actual es `catalogo-joyeria-32gh3`. Para crear uno desde cero:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest projects:create <id> --display-name "Catalogo Joyeria"
npx -y firebase-tools@latest apps:create WEB "Catalogo Joyeria Web" --project <id>
npx -y firebase-tools@latest apps:sdkconfig WEB <appId> --project <id>   # valores PUBLIC_FIREBASE_*
```

Actualiza `.firebaserc` con el ID del proyecto.

### 3.1 Realtime Database
La primera instancia solo se puede crear desde la consola: **Compilación → Realtime Database → Crear base de datos**, ubicación `us-central1`, **modo bloqueado**. La URL resultante va en `PUBLIC_FIREBASE_DATABASE_URL`.

### 3.2 Authentication
**Compilación → Authentication → Método de acceso → Correo electrónico/contraseña → Habilitar.**

El registro público no existe en la app. Además, aunque alguien creara una cuenta, no tendría el permiso `admin`.

### 3.3 Cuenta administradora
1. En **Authentication → Usuarios → Agregar usuario**, crea el correo y la contraseña de la administradora.
2. En **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**, descarga el JSON. Guárdalo **fuera del repositorio** (por ejemplo en `~/secrets/`).
3. Ejecuta:
   ```bash
   npm run set-admin -- ~/secrets/service-account.json correo@ejemplo.com
   ```
   El script:
   - asigna el custom claim `admin: true`;
   - agrega el UID a `ADMIN_UIDS`;
   - escribe `FIREBASE_SERVICE_ACCOUNT_BASE64` en `.env` (no imprime el secreto).
4. La administradora cierra sesión y vuelve a entrar.

Los endpoints exigen ambas cosas: el claim `admin` **y** que el UID esté en `ADMIN_UIDS`.

### 3.4 Reglas de seguridad
`firebase/database.rules.json`:
- Todo está cerrado por defecto.
- `catalog/`: lectura pública. Escritura solo con el claim `admin` (en la práctica escribe el servidor).
- `products/`: lectura y escritura solo con el claim `admin`.
- `counters/`: cerrado (solo Admin SDK).

Para desplegarlas:
```bash
npm run deploy:rules
```

Para verificarlas sin sesión:
```bash
curl "$PUBLIC_FIREBASE_DATABASE_URL/products.json"   # → Permission denied
curl "$PUBLIC_FIREBASE_DATABASE_URL/catalog.json"    # → datos públicos o null
```

---

## 4. Cloudflare R2

1. Crea el bucket `joyeria`.
2. **Settings → Public access**: activa el dominio `r2.dev` o conecta un dominio propio (recomendado en producción). Esa URL va en `R2_PUBLIC_BASE_URL`.
3. **R2 → Manage R2 API Tokens → Create API token**, con permiso *Object Read & Write* limitado al bucket. Copia el Access Key ID y el Secret Access Key.
4. **Settings → CORS policy**:
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:4321", "https://tu-servicio.onrender.com"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["Content-Type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
5. Prueba real: `npm run test:r2`. Sube un archivo con URL firmada, lo lee por la URL pública y lo borra.

---

## 5. Gemini

- Variables: `GEMINI_API_KEY` y `GEMINI_MODEL` (por defecto `gemini-3.6-flash`, estable). Puedes cambiarlo por otro modelo vigente de [la lista oficial](https://aistudio.google.com/docs/models) sin tocar código. Si el principal está saturado, tarda más de 25 s o agotó su cuota diaria, el análisis usa `GEMINI_FALLBACK_MODEL` (por defecto `gemini-3.5-flash-lite`, responde en 1–2 s).
- Llamada: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` con el header `x-goog-api-key`, la imagen en `inlineData` y `responseMimeType: application/json` + `responseJsonSchema`.
- El prompt de sistema prohíbe afirmar materiales, quilataje, pureza, autenticidad, piedras naturales o preciosas y marcas. Además, `sanitize()` valida tipos y longitudes de la respuesta.
- La sugerencia se guarda en `ai/analysis` y solo **rellena campos vacíos**. Nunca pisa lo que la administradora ya editó, y nada se publica sin que ella lo guarde.

---

## 6. Higgsfield

Documentación usada: <https://docs.higgsfield.ai>.

| Concepto | Valor oficial |
|---|---|
| Base URL | `https://api.higgsfield.ai` |
| Autenticación | `Authorization: Key <key-id>:<key-secret>` |
| Envío | `POST /{endpoint-id}`, respuesta `{ status, request_id, status_url, cancel_url }` |
| Estado | `GET /requests/{id}/status`, con estados `queued`, `in_progress`, `completed`, `failed`, `nsfw` y `canceled`; las imágenes llegan en `images[].url` |
| Costo previo | `POST /estimate/{endpoint-id}` con el mismo cuerpo, respuesta `{ "usd": "..." }` |
| Duplicados | header `Idempotency-Key` |
| Límites | `429` con `Retry-After` (cola llena). Lo fallido, `nsfw` o cancelado **no se cobra** |
| Retención | los resultados se borran en 7 días; por eso se copian a R2 |

### Modelos soportados (`HIGGSFIELD_MODEL`)

| Modelo | Por qué | Parámetros enviados |
|---|---|---|
| `marketing-studio/image` (por defecto) | Pensado para fotografía de producto; acepta la foto como referencia | `image_urls:[original]`, `enhance_prompt:false`, `quality:high`, `resolution:2k`, `aspect_ratio:1:1` |
| `alibaba/qwen-image-3/edit` | Modelo de *edición*: modifica la escena partiendo de la imagen | `image_urls:[original]`, `prompt_extend:false`, `enable_thinking:false`, `negative_prompt`, `resolution:2k` |

La documentación de Higgsfield **no garantiza** la fidelidad exacta del producto en ningún modelo. Por eso:
- el prompt (`jewelry-prompts.ts`) exige conservar forma, piedras, proporciones y colores, y cambiar solo fondo, luz y composición;
- se desactiva la reescritura automática del prompt.

Para comparar el costo antes de decidir:
```bash
npm run hf:estimate -- https://<R2_PUBLIC_BASE_URL>/products/<id>/original/<archivo>.jpg
```
Lo recomendable es generar 2 o 3 joyas reales con cada modelo y comparar la fidelidad antes de procesar las 100.

### Flujo y control de costos
1. **Generar imágenes con IA** llama a `/api/ai/generate-jewelry-images` con `estimateOnly: true` y muestra el costo oficial.
2. **Confirmar y generar**:
   - una transacción en RTDB bloquea el producto, lo que impide envíos dobles por doble clic o varias pestañas;
   - se envían 2 solicitudes, de forma secuencial y con `Idempotency-Key = {id}-{tipo}-{intento}`.
3. El panel consulta `/api/ai/generation-status` con espera progresiva (4 a 10 s, máximo 15 min). Esa consulta:
   - descarga cada resultado terminado;
   - valida los *magic bytes* de la imagen;
   - la sube a R2 y actualiza RTDB y el catálogo.
4. **Reintentos ante errores de Higgsfield**: como máximo 3, con espera progresiva y respetando `Retry-After`. Nunca son indefinidos.
5. **Reintentar fallidas** regenera solo las imágenes que fallaron. **Volver a generar** rehace las dos; la imagen anterior se borra de R2 solo cuando la nueva ya está guardada.
6. **Lotes**: en **Joyas** aparece un aviso con las piezas sin imágenes.
   - Se procesan **5 por lote, una a la vez**.
   - El costo total se muestra antes de confirmar.
   - Si Higgsfield responde `429`, el lote espera 30 s.
7. Se registran el modelo, el costo estimado y la fecha de generación de cada trabajo.

---

## 7. Flujo de la administradora

1. Entra a `/admin/login`.
2. Va a **Agregar**, y ahí elige **Tomar foto** (cámara trasera con `getUserMedia`, con cambio de cámara) o **Elegir de la galería**. Si el navegador no permite la cámara, se abre la cámara nativa con `<input capture>`.
3. Ve la vista previa y elige **Repetir** o **Usar esta foto**.
4. La foto se corrige de orientación, se reduce a un máximo de 2048 px y se convierte a JPEG al 86 %.
5. La app crea un borrador con código `JOY-…` y obtiene una URL firmada (10 min). La foto se sube directo a R2.
6. Gemini analiza la foto y la app abre la ficha con los datos sugeridos. Si el análisis falla, la joya y la foto no se pierden: se puede reintentar desde la ficha.
7. La administradora escribe el precio y corrige lo que haga falta.
8. Genera las imágenes con IA (con el costo previo) y elige **Guardar y publicar**.
9. Desde la ficha puede editar, marcar como agotada, ocultar, archivar o eliminar. Eliminar borra el producto, su entrada del catálogo y sus archivos en R2.

---

## 7.1 Bolsa y pedidos por WhatsApp

- Cada joya es una **pieza única**: en el detalle, **Agregar a la bolsa** (también en cada tarjeta del catálogo) la agrega una sola vez. Si ya está en la bolsa, el botón cambia a "En tu bolsa · Ver mi bolsa".
- Al agregar una joya aparece un aviso con dos mensajes: que es pieza única y cuánto falta para el **envío gratis**. El mínimo se configura con `PUBLIC_FREE_SHIPPING_MIN` (por defecto 500; con 0 se desactiva).
- El detalle muestra un aviso real de urgencia: "Pieza única: solo hay una disponible".
- La bolsa no tiene cantidades. Cada pieza lleva la etiqueta "Pieza única" y un enlace para quitarla, y arriba hay una barra de progreso hacia el envío gratis.
- La bolsa vive solo en el navegador del cliente (`localStorage`, `src/client/cart.ts`). No guarda datos personales en el servidor ni procesa pagos.
- **Realizar pedido** abre `wa.me/<PUBLIC_WHATSAPP_NUMBER>` con el pedido ya escrito: nombre, código, precio y enlace de cada pieza, el total y, si aplica, la nota de envío gratis. El cliente solo toca *Enviar*.
- Las joyas agotadas no se pueden agregar.
- Al agregar una pieza, el servidor la **aparta 5 minutos** para esa visitante y las demás la ven como "Apartada 3:01" en el catálogo, con el tiempo que falta para que se libere. Al tocar *Realizar pedido* el apartado se amplía **una sola vez a 30 minutos**; si no se marca como agotada en ese tiempo, vuelve a estar disponible.
- Las reglas del apartado están en `src/lib/utils/holds.ts` y se prueban con `npm run test:holds`.

## 7.2 Drop de temporada

En **Admin → Ajustes** se definen el nombre y las fechas de apertura y cierre (en la hora del dispositivo). **Encendido, la tienda solo muestra joyas entre la apertura y el cierre**: antes y después aparece una página de espera (`ComingSoon.astro`) sin joyas ni menú, los enlaces de cada joya llevan a ella y no se puede apartar nada. Apagado, el catálogo se ve siempre. Mientras está abierto, la tienda muestra un aviso de entrada (una vez por visita) y una barra con la cuenta regresiva. Las reglas están en `src/lib/utils/drop.ts`.

## 7.3 Cupones impresos

- En **Admin → Cupones**, **＋** genera uno o varios códigos únicos con su porcentaje. Se eligen y se imprimen (o se guardan como PDF) en hojas carta de 8, con un QR que abre la tienda con el código puesto y, para quien no sepa escanearlo, la dirección de la tienda escrita. El QR y la dirección usan `PUBLIC_SITE_URL` o, si falta, el dominio desde el que se imprime.
- Cada cupón sirve **una vez**, en **cualquier drop abierto**. No vence, salvo los de la Rosca de Reyes, que tienen fecha límite.
- El descuento aplica a toda la bolsa y el envío gratis se calcula sobre el total rebajado. Al tocar *Realizar pedido* el cupón pasa solo a **Usado**; esa clienta puede volver a abrir su pedido con descuento durante 30 minutos. Si la venta no se concreta, la administradora lo regresa a **Disponible**. Los usados y cancelados se pueden eliminar.
- Con el cupón activo, cada joya muestra su precio original tachado y el precio con descuento (tarjetas, detalle, favoritas y aviso de agregada). Es **solo visual** (`src/client/price-tag.ts`): la bolsa guarda el precio original y descuenta una sola vez, sobre el subtotal.
- En cada cupón disponible, el botón de compartir crea un PDF solo de ese cupón, con el nombre de la nota ("Un regalo para…"), y al tocarlo abre la tienda con el código puesto. En celular abre el menú de compartir para elegir WhatsApp; en computadora descarga el PDF y abre WhatsApp para adjuntarlo. El diseño está en `src/client/coupon-pdf.ts`.
- Las reglas están en `src/lib/utils/coupons.ts` y se prueban con `npm run test:coupons`.

## 7.4 Favoritas

- El corazón de cada joya la guarda en el navegador de la clienta (`localStorage`, `src/client/favorites.ts`, máximo 50). Al guardarla aparece un aviso breve abajo a la derecha. El corazón del encabezado abre la lista, con precio y disponibilidad al día.
- **Compartir por WhatsApp** envía una liga como `/favoritos/12-15-20`: los números son los de los códigos `JOY-…`, así que no se guarda nada en el servidor ni vence. La liga muestra lo que había en la lista al compartirla. Con el drop cerrado lleva a la página de espera.
- La conversión entre códigos y liga está en `src/lib/utils/favorites.ts` y se prueba con `npm run test:favorites`.

## 7.5 Dinámicas: íconos escondidos

- **Admin → Dinámicas** reúne todas las dinámicas, primero las que están en curso. Para sumar otra: su página en `src/pages/admin/dynamics/` y su entrada en `src/services/dynamics/dynamics.service.ts`.
- En **Admin → Dinámicas → Íconos escondidos** se elige el ícono (mariposa, corona, estrella o cupido), cuántos cupones hay y el descuento. Al encenderla, los íconos se reparten al azar sobre la primera foto del **detalle** de las joyas disponibles: uno por cupón y, como máximo, en una de cada tres joyas a la vez.
- El ícono es una capa sobre la foto; nunca se genera dentro de la imagen. Su lugar se pregunta al servidor al abrir la joya, así que no aparece en el código de la página.
- Quien lo toca deja su nombre y teléfono, puede aceptar novedades (casilla opcional, sin marcar) y recibe un cupón de un solo uso, igual a los de **Admin → Cupones**, ya puesto en su bolsa.
- Un cupón por teléfono y por navegador en cada lanzamiento. Al encontrarse, o si la joya se agota, el ícono pasa a otra. Con el último cupón se apaga sola; encenderla otra vez empieza un lanzamiento nuevo.
- El **historial** guarda cada lanzamiento por separado, con su nombre, fechas y la lista de personas que dejaron sus datos. Se puede eliminar un lanzamiento terminado o todos a la vez; el activo no se borra y los cupones entregados siguen sirviendo.
- Las reglas están en `src/lib/utils/hunt.ts` y se prueban con `npm run test:hunt`.

## 7.6 Dinámicas: meta entre todas

- En **Admin → Dinámicas → Meta entre todas** se elige la meta de registros, la fecha de cierre, el descuento si se llega y el premio menor si no (0 = sin premio). Al encenderla aparece una barra con el avance en la tienda y en la página de espera del drop.
- La clienta deja su nombre y WhatsApp. Cuenta un registro por número y por navegador en cada lanzamiento.
- Al llegar a la meta se cierra y cada registrada recibe un cupón de un solo uso, igual a los de **Admin → Cupones**. Con **Seguir abierta después de llegar**, quien se registre antes del cierre también gana.
- La clienta ve su cupón al volver desde el mismo navegador; la administradora puede enviárselo por WhatsApp desde el historial.
- El cierre no usa tareas programadas: se resuelve, y se crean los cupones, en la primera visita posterior a la fecha.
- Las reglas están en `src/lib/utils/goal.ts` y se prueban con `npm run test:goal`. El historial del panel es común a todas las dinámicas (`src/client/round-history.ts`).

## 7.7 Dinámicas: ¿Qué joya eres?

- En **Admin → Dinámicas → ¿Qué joya eres?** se enciende el juego y se eligen dos porcentajes: el de **jugar** y el **extra por compartir** (0 = sin extra). Cambiarlos solo afecta a los cupones nuevos. La invitación aparece como barra y como tarjeta en la portada, y en la página de espera del drop. Con la barra de "Meta entre todas" a la vista, solo queda la tarjeta.
- La clienta contesta cuatro preguntas, ve su resultado (perla, corazón, mariposa o diamante) con hasta cuatro joyas disponibles de ese estilo, y al final deja sus datos para recibir un cupón de un solo uso. Las tres primeras preguntas definen el resultado; la cuarta dice para quién compra. Un cupón por teléfono y por navegador en cada lanzamiento. La liga `/?juego` abre directo el juego.
- **Compartir en Instagram:** la tienda crea en el navegador una imagen de 1080 × 1920 (`src/client/quiz-story.ts`; los dijes están en `src/lib/utils/quiz-art.ts`). En celular abre el menú de compartir y copia la etiqueta de `PUBLIC_INSTAGRAM_USER`; si no se puede, se guarda la imagen. Una página web no puede publicar la historia ni saber si se publicó: cuando la administradora ve la mención, busca a la clienta en el historial y toca **Sí compartió**. Su mismo cupón sube al descuento prometido y se puede deshacer mientras no se use.
- Desde la misma página se cambian las preguntas y los resultados, se ven las imágenes y se marca el estilo de cada joya (máximo dos). Mientras no se marque, se usa una propuesta según su nombre y descripción.
- Las reglas están en `src/lib/utils/quiz.ts` y se prueban con `npm run test:quiz`.

## 7.8 Dinámicas: Rosca de Reyes

- En **Admin → Dinámicas → Rosca de Reyes** se eligen los premios (de 1 a 6 descuentos y a cuántas de cada 100 clientas les toca cada uno), el **monito** (premio mayor, con un máximo) y las fechas: cuándo empieza, cuándo termina y hasta cuándo sirven los cupones. Las cantidades deben sumar 100; el panel dice cuánto se regala en promedio. Encendida antes de su fecha, queda programada y aparece sola.
- **Probar la rosca** la abre con los premios escritos en ese momento, sin guardar datos ni crear cupones.
- La clienta deja su nombre y WhatsApp, elige una de ocho rebanadas y recibe su cupón. **El premio lo saca el servidor al azar**, no depende de la rebanada; las demás no se muestran. Al acabarse los monitos, su parte se reparte entre los otros premios. La liga `/?rosca` la abre directo.
- Una rebanada por teléfono y por navegador en cada lanzamiento. El navegador se revisa dos veces: con la cookie de la tienda y con un candado ligero en `localStorage` (`joyeria-rosca-v1`), que se quita borrando los datos del sitio.
- Sus cupones **sí vencen** (`expiresAt`), a diferencia de los demás. Como todos, solo descuentan con un drop abierto: el panel avisa si no hay ninguno en esas fechas.
- La rosca, el plato, el cuchillo y el monito son imágenes en `public/rosca/`; el corte está en `src/client/rosca-board.ts` y la imagen para historias en `src/client/rosca-story.ts`. En celular se comparte a Instagram desde el menú del teléfono y se copia la etiqueta de `PUBLIC_INSTAGRAM_USER`; en computadora se guarda la imagen.
- Las reglas están en `src/lib/utils/rosca.ts` y se prueban con `npm run test:rosca`.

## 7.9 Contenido para historias

- En **Admin → Contenido** se elige una temática (lanzamiento, una de las dinámicas o invitación a la página) y se generan **3 imágenes** verticales de 1080 × 1920, cada una con foto, texto y diseño distintos. La siguiente vez que se pide la misma temática no se repiten ni las escenas ni los textos.
- **La IA solo crea la foto de fondo.** El logo, los textos y la dirección de la tienda los pone el navegador (`src/client/content-story.ts`): así siempre salen bien escritos y con los colores y letras de la tienda. Las joyas de esas fotos son ilustrativas, no son piezas del catálogo.
- Con una dinámica encendida, el texto dice su descuento (y la meta) reales; apagada, solo menciona "un cupón de descuento".
- Las imágenes se ven en grande, se descargan y, en celular, se comparten. Si una falla se reintenta sola esa; Higgsfield no cobra las fallidas. **Eliminar** borra las tres, también de R2.
- El modelo se elige con `HIGGSFIELD_CONTENT_MODEL`: `meta/muse-image-2.0/text-to-image` (por defecto, crea la escena desde cero en vertical) o `marketing-studio/image`. Usa la misma `HIGGSFIELD_API_KEY`.
- Las temáticas, escenas y textos están en `src/lib/utils/content.ts` y se prueban con `npm run test:content`. Al sumar una dinámica nueva, agrega ahí su temática.

## 8. Endpoints

Los endpoints `/api/*` requieren `Authorization: Bearer <Firebase ID token>` de la administradora, salvo `/api/favorites`, `/api/holds`, `/api/coupons/check`, `/api/hunt`, `/api/goal`, `/api/quiz`, `/api/rosca` y `/api/membership/apply`, que son públicos. Las respuestas de error tienen la forma `{ error, code }`.

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/api/products` | `{ contentType, size, width?, height? }` | `201 { product, upload: { url, contentType } }` |
| PATCH | `/api/products/:id` | campos editables y/o `status`, `availability` | `{ product }` |
| DELETE | `/api/products/:id` | — | `{ ok: true }` |
| POST | `/api/ai/analyze-jewelry` | `{ productId }` | `{ product, analysis }` |
| POST | `/api/ai/generate-jewelry-images` | `{ productId, types?, estimateOnly? }` | `{ estimate }` o `202 { product, jobs }` |
| GET | `/api/ai/generation-status?productId=` | — | `{ generationStatus, jobs, images, lastGeneratedAt }` |
| GET · PUT | `/api/drop` | PUT: `{ enabled, name, startsAt, endsAt }` | `{ settings }` |
| GET | `/api/holds` | — | `{ now, holds }` (público) |
| POST | `/api/holds` | `{ id }` | `{ now, hold }` o `409` (público) |
| PUT · DELETE | `/api/holds` | `{ ids[] }` | `{ ok: true }` (público) |
| GET · POST · PATCH · DELETE | `/api/coupons/admin` | POST: `{ percent, count, note? }` · PATCH: `{ code, state?, note? }` · DELETE: `{ code }` | `{ coupons }` · `201 { codes }` · `{ ok }` |
| POST · PUT | `/api/coupons/check` | `{ code }` | `{ now, code, percent, phase, changesAt, expiresAt }`, `404` o `409` (público) |
| GET · POST | `/api/hunt` | GET: `?product=` · POST: `{ product, name, phone, news }` | `{ hunt }` · `201 { code, percent }` o `409` (público) |
| GET · POST | `/api/goal` | POST: `{ name, phone, news }` | `{ goal }` · `201 { goal }` o `409` (público) |
| GET · PUT · DELETE | `/api/goal/admin` | PUT: `{ round, enabled, name, target, percent, consolation, closesAt, keepOpen }` · DELETE: `{ round, phone }`, `{ round }` o `{ all: true }` | `{ rounds }` · `{ rounds }` · `{ ok }` |
| GET · POST | `/api/quiz` | GET: `?picks=perla` (opcional) · POST: `{ answers, name, phone, instagram, news }` | `{ quiz }` o `{ picks }` · `201 { quiz }` o `409` (público) |
| GET · PUT · PATCH · DELETE | `/api/quiz/admin` | PUT: `{ round, enabled, name, percent, bonus }` · PATCH: `{ content }`, `{ product, styles }` o `{ round, phone, shared }` · DELETE: `{ round, phone }`, `{ round }` o `{ all: true }` | `{ rounds, content, items }` · `{ rounds }` · `{ ok }` · `{ ok }` |
| GET · POST | `/api/rosca` | POST: `{ name, phone, news }` para revisar si puede jugar, y con `slice` (0 a 7) para partirla | `{ rosca }` · `201 { rosca }` o `409` (público) |
| GET · PUT · DELETE | `/api/rosca/admin` | PUT: `{ round, enabled, name, prizes, monito, startsAt, closesAt, validUntil }` · DELETE: `{ round, phone }`, `{ round }` o `{ all: true }` | `{ rounds, drop }` · `{ rounds }` · `{ ok }` |
| GET · POST · PATCH · DELETE | `/api/content` | GET: `?themes=1` o `?estimate=1` (opcionales) · POST: `{ theme }` · PATCH: `{ batch, image }` · DELETE: `{ batch }` | `{ batches, themes? }` o `{ usd }` · `201 { batch }` · `{ batches }` · `{ ok }` |
| GET | `/api/dynamics` | — | `{ dynamics }` |
| GET · PUT · DELETE | `/api/hunt/admin` | PUT: `{ enabled, name, icon, total, percent }` · DELETE: `{ round, phone }`, `{ round }` o `{ all: true }` | `{ hunt, rounds }` · `{ hunt }` · `{ ok }` |

Códigos HTTP:
- `401`: sin sesión o sesión expirada (`session_expired`).
- `403`: la cuenta no es administradora.
- `409`: ya hay un proceso en curso.
- `413`: la solicitud es demasiado grande.
- `429`: se alcanzó el límite del proveedor.
- `502/504`: error o *timeout* de Gemini o Higgsfield.
- `503`: falta una clave en el servidor.

Ejemplo de prueba con `curl`. Copia el token de la pestaña *Network* de las herramientas de desarrollo: está en el header `Authorization` de cualquier llamada a `/api`, y dura 1 hora.
```bash
curl -X POST http://localhost:4321/api/ai/generate-jewelry-images \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"productId":"<id>","estimateOnly":true}'
```

---

## 9. Variables de entorno

Ver `.env.example`. El esquema se valida con `astro:env` (`astro.config.mjs`): si falta una variable obligatoria, la app lo indica al arrancar.

| Variable | Dónde se usa | Secreta |
|---|---|---|
| `PUBLIC_FIREBASE_*` | Cliente y servidor | No (identifican el proyecto) |
| `PUBLIC_STORE_NAME`, `PUBLIC_STORE_TAGLINE`, `PUBLIC_WHATSAPP_NUMBER`, `PUBLIC_INSTAGRAM_USER`, `PUBLIC_CURRENCY`, `PUBLIC_SITE_URL` | UI y SEO | No |
| `FIREBASE_SERVICE_ACCOUNT_BASE64`, `ADMIN_UIDS` | Servidor | **Sí** |
| `R2_*` | Servidor | **Sí** (excepto la URL pública) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Servidor | **Sí** |
| `HIGGSFIELD_API_KEY` (`<key-id>:<key-secret>`), `HIGGSFIELD_MODEL`, `HIGGSFIELD_CONTENT_MODEL` | Servidor | **Sí** |

`PUBLIC_WHATSAPP_NUMBER` va en formato internacional sin `+` ni espacios. Ejemplo para México: `5215512345678`.

---

## 10. Desarrollo, compilación y despliegue

```bash
npm run dev       # http://localhost:4321
npm run check     # tipos
npm run build     # check + build (dist/)
npm start         # arranca el servidor compilado (usa HOST y PORT)
```

> En Astro 7, `astro dev` queda en segundo plano. Para detenerlo usa `npx astro dev stop`, y para ver el registro, `npx astro dev logs`.

### Render
1. **New → Web Service** y conecta el repositorio de GitHub.
2. Configuración:
   | Campo | Valor |
   |---|---|
   | Root Directory | *(vacío)* |
   | Runtime | Node |
   | Build Command | `npm ci && npm run build` |
   | Start Command | `npm start` |
   | Instance Type | Starter o superior. El plan gratuito se apaga tras unos minutos sin visitas |
3. **Environment → Add from .env**: pega todas las variables. `NODE_VERSION=22.23.5` y `HOST=0.0.0.0` son obligatorias; Render define `PORT` solo.
   - `FIREBASE_SERVICE_ACCOUNT_BASE64` va tal cual, en una sola línea.
   - Las variables `PUBLIC_*` se fijan **al compilar**: si cambias alguna, vuelve a desplegar.
4. Después del primer despliegue:
   - pon `PUBLIC_SITE_URL` con tu dominio (en producción, `https://joyeriayuls.com`) y vuelve a desplegar: es la dirección que llevan los cupones, favoritos, dinámicas, imágenes y pedidos que se comparten;
   - agrega ese dominio a la política CORS de R2;
   - en Firebase Console, agrégalo en **Authentication → Configuración → Dominios autorizados**.
5. Cada commit a `main` despliega automáticamente.

### Imágenes
Las imágenes generadas se guardan ya optimizadas en R2: un WebP de hasta 1600 px para el detalle y una miniatura de 600 px para tarjetas y bolsa. Por eso no hace falta un servicio de imágenes del hosting. Para convertir imágenes antiguas en PNG:
```bash
npm run images:optimize            # vista previa
npm run images:optimize -- --apply # convierte (conserva los originales)
```

---

## 11. Pruebas de cada integración

| Integración | Cómo probarla |
|---|---|
| Reglas de RTDB | `curl` anónimo a `products.json` (debe responder *Permission denied*) y a `catalog.json` (debe responder) |
| R2 | `npm run test:r2` |
| Login y permisos | Entra con la administradora; prueba con otra cuenta sin claim (debe rechazarla); borra el token del navegador y llama a un endpoint (debe responder `401`) |
| Gemini | `npm run test:gemini -- foto.jpg` (mismo prompt y esquema que la app). Luego agrega una joya: la ficha muestra datos sugeridos y `ai/analysisModel` queda registrado |
| Higgsfield | `npm run hf:estimate` (no gasta saldo). Luego genera las imágenes de una joya y revisa que queden en R2 bajo `generated/` |
| Catálogo | Publica la joya, abre `/` en una ventana privada, entra al detalle y toca **Consultar por WhatsApp** |

---

## 12. Solución de errores frecuentes

| Síntoma | Causa y solución |
|---|---|
| `EnvInvalidVariables … is missing` | Falta una variable en `.env` o en Render |
| Login: "Esa cuenta no tiene permisos" | Ejecuta `npm run set-admin` y vuelve a iniciar sesión |
| `403 forbidden` en endpoints | El UID no está en `ADMIN_UIDS` en el entorno donde corre el servidor (local o Render) |
| La subida de la foto falla en el navegador | CORS de R2 sin el origen actual, o URL firmada vencida (dura 10 min) |
| Fotos rotas en el catálogo | `R2_PUBLIC_BASE_URL` incorrecta o acceso público del bucket desactivado |
| Fotos HEIC de iPhone no se leen | El navegador no decodifica HEIC: usa **Tomar foto** o exporta a JPG |
| La cámara no abre | Requiere HTTPS (o `localhost`) y permiso del navegador; si no, se usa la cámara nativa |
| Gemini `400/403` | API key inválida o modelo no disponible: revisa `GEMINI_MODEL` |
| Higgsfield `403` | Saldo insuficiente o clave deshabilitada |
| Higgsfield `429` | Cola de la cuenta llena: espera y reintenta (el lote ya lo hace) |
| Generación "en curso" para siempre | Abre la ficha para retomar la consulta. A los 45 min se permite reiniciarla |
| Node `EBADENGINE` | Usa Node 22.23.4 o superior (`nvm use`) |
