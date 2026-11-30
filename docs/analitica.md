# Analítica y visibilidad

**Tarjeta:** `[E6-E8] Atender y medir` · **Sprint:** 4 (18 – 23 nov 2026)
**Sitio:** https://tienda-kmizs.vercel.app
**Responsable:** Jesús Bohorques · **Revisor:** Horacio Campillo

> Lo que se mide, dónde se ve y qué falta. Nada de esto envía datos personales: los eventos llevan nombre de producto, cantidad y valor, nunca correo, teléfono o dirección.

---

## 1. Herramientas

| Herramienta           | Para qué                                          | Estado                                                        |
| --------------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| Google Analytics 4    | Visitas, eventos del embudo y atribución por UTM  | Activo desde el 30 de noviembre de 2026                        |
| Vercel Web Analytics  | Visitas, páginas vistas y referidores             | Activo (plan Hobby: solo páginas, sin eventos personalizados)  |
| Pixel de Meta         | Campañas y público de remarketing                 | Instalado, apagado sin ID                                     |
| Google Search Console | Indexación y consultas de búsqueda                | Verificación pendiente                                        |
| JSON-LD de producto   | Precio y disponibilidad en resultados de búsqueda | Activo                                                        |

Vercel y Google Analytics cumplen papeles distintos, no se duplican:

- **Vercel** cuenta visitas y páginas sin cookies y sin pedir consentimiento.
- **Google Analytics 4** mide el embudo (`view_item`, `add_to_cart`, `initiate_checkout`, `purchase`,
  `whatsapp_click`) y la campaña de origen. Solo se carga si la persona acepta el aviso.

Los **eventos personalizados de Vercel son una función de los planes Pro y Enterprise**. En el plan
Hobby la API de consulta responde `402 payment_required` con el mensaje *"Accessing Analytics custom
events requires an Enterprise or Pro plan"*, así que el embudo no se puede leer en el panel de Vercel.
Por eso se implementó GA4, que sí los mide en el plan gratuito.

---

## 2. Vercel Web Analytics

Se monta una sola vez en `app/layout.tsx` con `<Analytics />` de `@vercel/analytics/next`. No usa
cookies y no requiere consentimiento porque no identifica personas.

Mide:

- Visitas y páginas vistas por ruta.
- Referidores, países, dispositivo y navegador.

**No mide** eventos personalizados en el plan Hobby ni Core Web Vitals: las métricas de rendimiento
las aporta Speed Insights, que no está instalado.

Dónde verlo: panel de Vercel → proyecto `tienda-kmizs` → **Analytics** →
<https://vercel.com/dream-team-509f/tienda-kmizs/analytics>. El panel exige iniciar sesión con la
cuenta del equipo. Por consola, con la sesión iniciada:

```sh
vercel metrics vercel.analytics.page_view.count --scope dream-team-509f --project tienda-kmizs --since 7d --granularity 1d --json
```

El script de Vercel descarta navegadores automatizados (`navigator.webdriver` o *Headless* en el
user-agent), así que las pruebas con automatización no suman visitas. Para ver cifras hace falta una
visita desde un navegador normal.

---

## 3. Google Analytics 4

El código vive en `components/analytics/GoogleAnalytics.tsx` y se activa con la variable
`NEXT_PUBLIC_GA_ID` (formato `G-XXXXXXXXXX`). Se carga **solo con consentimiento**: si la persona
rechaza el aviso, no se descarga ningún recurso de `googletagmanager.com` y `lib/analytics.ts`
descarta los eventos.

En `app/layout.tsx` se define el stub de `gtag` con `strategy="beforeInteractive"` cuando existe el
ID. Eso deja los eventos en `dataLayer` aunque ocurran al montar la página —por ejemplo `view_item`
en una carga directa de la ficha— y evita que se pierdan antes de que llegue el script de Google.

### Nombres en GA4

| Evento propio       | Nombre en GA4     |
| ------------------- | ----------------- |
| `view_item`         | `view_item`       |
| `add_to_cart`       | `add_to_cart`     |
| `initiate_checkout` | `begin_checkout`  |
| `purchase`          | `purchase`        |
| `whatsapp_click`    | `whatsapp_click`  |

`purchase` envía `transaction_id` (el código `KM-…`) y `items` con `item_id`, `quantity` y `price`,
así que GA4 no cuenta dos veces la misma compra si se recarga la página de gracias.

### Dónde verlo

- **Tiempo real:** GA4 → Informes → Tiempo real. Los eventos aparecen a los pocos segundos.
- **Embudo:** GA4 → Explorar → Crear exploración → Embudo, con los cinco eventos en orden.
- **Campañas:** GA4 → Adquisición → Adquisición de tráfico, agrupado por `session_source` y
  `session_campaign`. GA4 toma los `utm_*` de la URL de entrada.

**Estado:** activo en producción desde el 30 de noviembre de 2026. El ID de la propiedad se guarda
en Vercel como `NEXT_PUBLIC_GA_ID` (producción, preview y desarrollo); si la variable falta —por
ejemplo en un fork—, el componente no se renderiza y no se envía nada a Google.

### Verificación con ID de prueba

Con `NEXT_PUBLIC_GA_ID=G-TEST000000` y consentimiento aceptado, en el build de producción local:

- `window.dataLayer` recibe `view_item` en la carga directa de `/productos/basica-tinta`.
- `add_to_cart` se encola al agregar una talla con stock.
- `whatsapp_click` se encola al pulsar el botón flotante.
- `purchase` se encola en `/checkout/gracias` con el código del pedido.
- Las peticiones `POST https://www.google-analytics.com/g/collect` llevan `en=page_view`,
  `en=add_to_cart`, etc.; la URL de la página viaja en `dl` con sus `utm_*`.
- Sin consentimiento, `dataLayer` no recibe eventos y no se inserta el script de Google.

En producción, desde el 30 de noviembre, el script carga con el ID real, `config` apunta a la
propiedad y las peticiones `collect` de `page_view`, `view_item`, `add_to_cart`, `whatsapp_click` y
`purchase` responden `204`.

---

## 4. Eventos del embudo

| Evento              | Cuándo se dispara                                     | Archivo                                       | Datos                                                          |
| ------------------- | ----------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------- |
| `view_item`         | Al abrir una ficha de producto                        | `components/analytics/ProductViewTracker.tsx` | `content_ids` (slug), `content_name`, `value` (precio)          |
| `add_to_cart`       | Al agregar una talla con stock al carrito             | `components/cart/AddToCart.tsx`               | `content_ids`, `content_name`, `value`, `num_items`             |
| `initiate_checkout` | Al enviar el formulario de checkout con datos válidos | `components/checkout/CheckoutForm.tsx`        | valor del pedido, prendas y `contents` (slug, cantidad, precio) |
| `purchase`          | Al ver la página de gracias con un pedido en la URL   | `components/checkout/OrderThankYou.tsx`       | `transaction_id`, `value`, `contents`, `num_items`              |
| `whatsapp_click`    | Al pulsar el botón flotante de WhatsApp               | `components/layout/WhatsAppButton.tsx`        | `content_name` (`boton_flotante`); la sesión conserva los `utm_*` de la URL de entrada |

`lib/analytics.ts` envía cada evento a `gtag` (GA4) y a `fbq` (Meta) si están disponibles y hay
consentimiento, y a `va` (Vercel) cuando existe. El clic de WhatsApp se registra en Meta con el nombre
estándar `Contact`.

### Compra contada una sola vez

`purchase` guarda una marca en `sessionStorage` con el código del pedido (`kmizs:compra-contada:KM-…`).
Recargar la página de gracias no vuelve a contar la misma compra. Si el navegador bloquea el
almacenamiento, se cuenta una vez por montaje y se acepta. Además, GA4 recibe `transaction_id`, que
también deduplica del lado de Google.

---

## 4.1 Convención de UTMs

Todos los enlaces que publique el equipo siguen esta tabla. Se escriben siempre en minúsculas, con
guion bajo en lugar de espacios y con los mismos valores para toda una campaña.

| Parámetro      | Valores aceptados                                          | Para qué sirve                          |
| -------------- | ---------------------------------------------------------- | --------------------------------------- |
| `utm_source`   | `web`, `instagram`, `tiktok`, `whatsapp`, `email`           | Quién trae la visita                    |
| `utm_medium`   | `referral`, `social`, `paid_social`, `email`                | Tipo de canal                           |
| `utm_campaign` | `contacto`, `lanzamiento_s4`, `primera_compra`, `prueba_qa` | Iniciativa a la que pertenece el enlace |
| `utm_content`  | `boton_flotante`, `bio`, `historia`, `reel`, `checkout`     | Pieza o ubicación exacta dentro del canal |
| `utm_term`     | Solo cuando haya una palabra clave concreta                | Opcional; no se usa en enlaces orgánicos |

### Enlaces de referencia

```
# Botón flotante de WhatsApp (en components/layout/WhatsAppButton.tsx)
https://wa.me/573150196386?text=...&utm_source=web&utm_medium=referral&utm_campaign=contacto&utm_content=boton_flotante

# Bio de Instagram
https://tienda-kmizs.vercel.app/?utm_source=instagram&utm_medium=social&utm_campaign=lanzamiento_s4&utm_content=bio

# Historia de TikTok con el cupón de primera compra
https://tienda-kmizs.vercel.app/?utm_source=tiktok&utm_medium=social&utm_campaign=primera_compra&utm_content=historia

# Bio del perfil de TikTok (@kmizs5)
https://tienda-kmizs.vercel.app/?utm_source=tiktok&utm_medium=social&utm_campaign=lanzamiento_s4&utm_content=bio
```

El perfil publicado es <https://www.tiktok.com/@kmizs5>. La bio debe llevar el enlace con
`utm_source=tiktok`, no el dominio pelado, para que la visita se pueda atribuir.

`wa.me` está fuera del sitio, así que esos parámetros no aparecen como pageview. Por eso el botón
dispara el evento `whatsapp_click` con `content_name=boton_flotante` y sus propios UTMs
(`web`/`referral`/`contacto`/`boton_flotante`) en el enlace y en el payload de Meta y Vercel. En GA4,
la campaña de la visita se atribuye por la URL de entrada: todos los eventos de la sesión quedan
asociados a ese origen, aunque el clic lleve los UTMs fijos del botón.

---

## 5. Consentimiento

El aviso aparece en la primera visita y ofrece dos opciones: **Aceptar** o **Solo lo necesario**.

- La decisión se guarda en `localStorage` con la llave `kmizs-consent-v1`.
- Google Analytics y el pixel de Meta **solo se descargan** si la decisión es `granted`. Sin
  aceptación no se pide ningún recurso a `googletagmanager.com` ni a `connect.facebook.net`.
- Vercel Web Analytics se mantiene activo porque no usa cookies ni identifica personas.
- En el pie hay **Preferencias de cookies**, que borra la decisión y vuelve a mostrar el aviso.

El estado vive en `components/analytics/consent-store.ts` y se lee con `useSyncExternalStore`, así el
aviso, GA4 y el pixel cambian al mismo tiempo. La política de privacidad (`data/policies.ts`) describe
las tres herramientas y cómo retirar el permiso.

---

## 6. Pixel de Meta

El código está listo en `components/analytics/MetaPixel.tsx` y se activa con la variable
`NEXT_PUBLIC_META_PIXEL_ID`.

**Hoy está apagado**: falta el identificador del pixel del proyecto. Mientras no exista, el componente
no se renderiza y no se envía nada a Meta. Cuando se cree el pixel en Business Manager:

1. Guardar el ID en Vercel (producción y preview) como `NEXT_PUBLIC_META_PIXEL_ID`.
2. Volver a desplegar.
3. Verificar con la extensión **Meta Pixel Helper** que `PageView`, `ViewContent`, `AddToCart`,
   `InitiateCheckout` y `Purchase` lleguen.

El evento propio `view_item` se traduce a `ViewContent` en el pixel; `add_to_cart` a `AddToCart`;
`initiate_checkout` a `InitiateCheckout`; `purchase` a `Purchase`; y `whatsapp_click` a `Contact`.

---

## 7. SEO

### Sitemap y robots

- `app/sitemap.ts` genera `/sitemap.xml` con la portada, el catálogo, las políticas, las preguntas
  frecuentes y una entrada por producto. Las rutas de cuenta, carrito, checkout y API quedan fuera.
- `app/robots.ts` genera `/robots.txt` y bloquea `/api/`, `/cuenta/`, `/checkout/` y `/carrito`.

```
User-Agent: *
Allow: /
Disallow: /api/
Disallow: /cuenta/
Disallow: /checkout/
Disallow: /carrito

Host: https://tienda-kmizs.vercel.app
Sitemap: https://tienda-kmizs.vercel.app/sitemap.xml
```

### Datos estructurados

Cada ficha de producto incluye JSON-LD `Product` con nombre, descripción, imagen, marca, SKU (slug),
precio en COP y disponibilidad según el stock real de la base. Es lo que permite que Google muestre
precio y «disponible» en el resultado.

### Search Console

1. Agregar la propiedad de tipo **Prefijo de URL**: `https://tienda-kmizs.vercel.app/`.
2. Verificar con la etiqueta HTML: guardar el código en `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` y
   desplegar.
3. Enviar `https://tienda-kmizs.vercel.app/sitemap.xml`.
4. Revisar en una semana: páginas indexadas, consultas y errores de cobertura.

**Estado:** pendiente de acceso a la cuenta de Search Console del equipo.

### SEM

No se ejecutaron campañas pagas: no hay presupuesto ni cuenta publicitaria en el proyecto académico.
La convención UTM del apartado 4.1 deja la medición preparada para el día en que exista una campaña,
pero hoy no hay clics ni conversiones de anuncios que reportar. Esta limitación se declara también en
[`entrega-final.md`](entrega-final.md).

---

## 8. Qué revisar cada semana

| Pregunta                                    | Dónde                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------- |
| ¿Cuántas visitas y de dónde llegan?         | Vercel Analytics → Visits, o GA4 → Adquisición                        |
| ¿Qué productos se ven y cuáles se agregan?  | GA4 → Tiempo real o exploración (`view_item`, `add_to_cart`)           |
| ¿Cuántos carritos llegan al checkout?       | GA4 (`begin_checkout`)                                                |
| ¿Cuántas compras se cierran?                | GA4 (`purchase`, con `transaction_id`) y tabla `orders`               |
| ¿Cuántos contactos por WhatsApp se generan? | GA4 (`whatsapp_click`), filtrable por `utm_content`                   |
| ¿Qué campaña trae cada visita?              | GA4 → Adquisición de tráfico, por `session_source` y `session_campaign` |
| ¿Qué cupón se está usando?                  | SQL en `docs/base-de-datos.md`, sección 5                             |
| ¿Qué páginas indexó Google?                 | Search Console → Indexación                                           |

La tasa de conversión del embudo se calcula con los eventos, no con pedidos inventados:
`purchase / begin_checkout` y `add_to_cart / view_item`.

---

## 9. Límites conocidos

- **Vercel Hobby no mide eventos.** Solo páginas y referidores; el embudo depende de GA4.
- **GA4 depende de la variable.** Si `NEXT_PUBLIC_GA_ID` falta en un entorno (por ejemplo un fork),
  ese entorno no envía nada a Google. El ID es público, como cualquier `NEXT_PUBLIC_*`.
- **Sin eventos de servidor.** Si alguien bloquea JavaScript o un bloqueador de anuncios, la visita no
  se cuenta. Los pedidos sí quedan en la base.
- **Pixel apagado.** Sin `NEXT_PUBLIC_META_PIXEL_ID` no hay datos de Meta; el resto de la medición
  funciona igual.
- **Muestra pequeña.** Con tráfico de prueba, los porcentajes se mueven mucho; se leen como tendencia,
  no como verdad estadística.
- **Atribución hasta la visita, no hasta el pedido.** GA4 atribuye la sesión, pero los `utm_*` no se
  guardan en `orders`. Para campañas pagas habría que persistirlos en la fila del pedido y cerrar así
  el círculo.
- **Los UTMs del botón viven en `wa.me`.** El enlace los lleva para que el mensaje sea trazable; el
  conteo real se hace con el evento `whatsapp_click`.

---

## 10. Evidencia

Las comprobaciones de este sprint están en [`docs/evidencias/e6/pruebas.md`](evidencias/e6/pruebas.md):
enlace del botón con UTMs, eventos capturados y verificación de GA4 en local y en producción.
