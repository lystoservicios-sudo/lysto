# Administración de precios base

Diseño aprobado por el usuario el 2026-11-04.

## Alcance

Reemplazar la calculadora en `/admin/precios` por un catálogo sencillo de precios base de mano de obra en ARS: siete servicios y seis tramos de capacidad de instalación. Compresores conservan la cotización técnica manual. Mantener el enlace a `/admin/calculadora`.

Editar únicamente las bases. Mostrar el precio guardado y el importe propuesto, con el efecto del factor de mano de obra vigente si no es 1. Explicar que el total incorpora dificultad/prioridad, materiales, traslado y margen de seguridad. Ningún otro parámetro financiero se modifica.

## Persistencia y permisos

Usar GET/PUT `/api/pricing/policy`, conservando todos los campos de la política salvo las bases editadas y su identificador de versión. Finanzas y Owner pueden acceder. El guardado exige un motivo, usa la revisión vigente para detectar concurrencia y conserva el historial y la auditoría existentes. No requiere cambios de esquema.

Las tarifas sin aprobación siguen en ese estado: editar una base no aprueba ni renueva tarifas. La función existente rechaza guardar con aprobación vencida; en ese caso, mostrar una explicación y acceso a la revisión de vigencia en la calculadora, bloqueando el guardado. La política real consultada tiene vigencia hasta 2027-10-14. Los presupuestos aceptados conservan sus importes; los pendientes necesitan recalcularse.

## Estados y comprobación

No permitir editar ni guardar mientras carga, al fallar la consulta o durante un guardado. Mostrar errores de carga con reintento; mantener los cambios ante errores de guardado y permitir recargar explícitamente ante conflictos. Validar importes positivos de hasta dos decimales y motivo de al menos 15 caracteres. Resumir cuántos precios se actualizarán y permitir descartar.

Probar cobertura del catálogo, cálculo de instalación y mantenimiento, aislamiento de parámetros, permisos, carga, guardado, errores y concurrencia. Revisar presentación en escritorio y móvil.
