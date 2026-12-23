# Revisión operativa de Lysto · 23 de diciembre de 2026

Lysto conecta la contratación de un servicio en el hogar con la agenda de un técnico, el cobro y el seguimiento del trabajo. La web pública explica la oferta. El cliente necesita saber qué contrata, cuánto paga, quién va y cuándo. El técnico necesita un domicilio preciso y una agenda confiable. Administración necesita ver la misma reserva y poder resolver excepciones.

## Impacto y correcciones

| Prioridad | Hallazgo | Resultado esperado y prueba |
| --- | --- | --- |
| Alta | El cierre redirigía a todos al acceso de clientes. Volver atrás podía restaurar una pantalla privada anterior. | El servidor decide el destino según el rol verificado. El navegador reemplaza la pantalla, avisa a las otras pestañas y vuelve a consultar al servidor si restaura una vista privada. Comprobado con los tres roles en Chromium y WebKit. |
| Alta | La primera carga después de renovar una sesión seguía usando la cookie anterior. Un rechazo de perfil podía desconectar otros dispositivos. | El render y el navegador reciben la cookie renovada. Un ingreso rechazado cierra sólo esa sesión. Pruebas de middleware y acciones de acceso. |
| Alta | Inicio y Servicios podían interpretar como impago un cobro administrativo oculto por las políticas de privacidad. El panel de pagos habilitaba acciones durante una consulta fallida o pendiente. | El servidor consulta el estado inicial del trabajo para su titular, sin exponer el reparto de comisiones. Una lectura fallida permite volver a consultar. Se distingue pago de prueba, pago real y visita con horario. Pruebas con cobros simulados. |
| Alta | Una calle podía quedar sin resultados por abreviaturas, altura o confusión entre localidad y provincia. Al salir del campo se podía aceptar involuntariamente una sugerencia. | El usuario elige provincia y dirección. Se validan la identidad oficial, la altura y las coordenadas. Hay aviso de error y reintento. Se mantienen los límites de cobertura comercial. |
| Alta | En la postulación se intentaba guardar texto sin verificar. Al completar el perfil del cliente se podía escribir antes de verificar una dirección vencida. | Se comprueba la selección antes de guardar. Hogar también excluye opciones archivadas u ocupadas. El guardado de perfil y domicilio conserva dos escrituras independientes. |
| Alta | En Clientes, el ID del perfil reemplazaba el del cliente al construir el enlace y el cursor de paginación. | La ficha y la página siguiente usan el identificador de cliente. Se comprueba con dos identificadores distintos. |
| Media | La verificación de seguridad y el ingreso del equipo mostraban navegación comercial. El equipo volvía al acceso de clientes desde recuperación. | Acceso, registro y seguridad usan un marco separado. El logo del panel abre el inicio del rol. La recuperación del equipo vuelve a su acceso. El formulario del equipo rechaza cuentas de cliente. |
| Media | Había enlaces de consultas que abrían garantías, fechas técnicas desplazadas y vencimientos calculados por comparación de texto. | Se dirige a la consulta correspondiente y se preservan las fechas locales. Administración compara instantes y muestra hora argentina. Se ajustó la visibilidad de Reportes según permisos. |

## Comprobaciones y límites

- El código de partida fue `5c2131f`. La publicación de Vercel consultada para `lystohogar.com` es del mismo día y fue creada por CLI sin identificador Git. No se verificó equivalencia exacta de los archivos publicados.
- Compilación de Next.js, ESLint, TypeScript, 174 pruebas de dominio y 2.647 pruebas de Vitest en 276 archivos. La revisión de enlaces internos literales se contrastó con 111 páginas. Los enlaces generados con datos variables requieren pruebas específicas.
- En un servidor local compilado, con Auth y datos de prueba, se ejercitaron ingreso, visitas a páginas privadas, cierre, otra pestaña, Atrás y navegación directa. Se comprobó que ya no quedaran cookies de sesión. Un panel restaurado visualmente por el navegador no demuestra que Supabase haya vuelto a autorizar operaciones.
- Consultas reales de GeoRef para CABA, Quilmes, Berazategui y Córdoba. Se simuló la falta de coincidencias del proveedor de rutas para probar la recuperación de coordenadas oficiales.
- Supabase de producción se consultó en modo lectura. Se verificaron la función de contexto de sesión, la comprobación de sesión activa y los permisos de lectura de las columnas utilizadas. Se comprobó la estructura de la consulta con identificadores ficticios. No hubo migraciones, cobros, correos ni cambios de datos productivos.

## Organización del repositorio

La referencia local de integración es `main`. El punto de partida ya contenía 70 commits posteriores a `origin/main`. La carpeta original de `codex/customer-services` conserva cambios propios y versiones anteriores. Para cualquier publicación se debe identificar el commit probado y evitar mezclar ese directorio con la versión revisada.

Se retiraron siete registros de carpetas inexistentes. Las ramas locales archivadas conservan sus commits en `refs/archive/lysto-20261223/`. Se pueden listar con `git for-each-ref refs/archive/lysto-20261223`. El inventario previo quedó localmente en `.git/lysto-local-20261223/`. No se modificaron referencias remotas.

Quedan cinco ramas fuera del historial de integración. Antes de incorporar su contenido conviene comparar sus diferencias por funcionalidad. Son `codex/admin-request-creation`, `codex/admin-workspace-modernization`, `codex/customer-quote-unblock`, `codex/document-approval-fix` y `codex/readiness-current-20261104`. Las demás carpetas existentes se conservaron para no alterar trabajo en curso.

## Recomendaciones de operación

1. Usar una sola rama de integración y registrar en cada despliegue el commit y el identificador de Vercel. Esto permite determinar qué arreglo está publicado.
2. Mantener una prueba de acceso por perfil con dos pestañas y una prueba de reserva automática junto con otra creada por administración. Separar en los resultados el pago aprobado, el horario de la visita y el envío del correo.
3. Medir búsquedas sin resultados, errores de verificación y abandonos antes del pago sin guardar direcciones en los registros. Una consulta fallida de disponibilidad y una salida voluntaria del cliente son eventos diferentes.
