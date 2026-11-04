# Verificación real de guardado y cálculo — 2026-11-04

Se comprobó el recorrido desde el admin autenticado del sitio productivo `https://lystohogar.com`, usando exclusivamente el navegador interno ya autenticado. No se restauraron cookies, no se abrieron navegadores del sistema y no se crearon cuentas.

## Hallazgo y corrección aplicada

El guardado original versionaba correctamente la tarifa, pero no trasladaba la referencia del contrato de solicitudes de clientes. La calculadora administrativa leía el precio nuevo, mientras que las solicitudes de clientes habrían quedado bloqueadas con `initial_scope_unavailable`. Se detectó antes de la primera modificación real de precio.

Se reprodujo el fallo llamando a la RPC administrativa real en una transacción de prueba que se revirtió. La migración `20261104163842_sync_customer_contract_on_base_price_change.sql` corrige la vinculación de forma atómica para cambios exclusivamente de bases (o republicación idéntica), siempre que el contrato anterior esté habilitado, vigente y alineado. Conserva alcances, vencimiento y aprobador originales; crea historial nuevo y atribuye el cambio de precios al editor real. No renueva contratos vencidos, no habilita contratos desactivados y no aprueba cambios avanzados de tarifas.

La revisión independiente no encontró problemas bloqueantes. La migración se aplicó y quedó registrada en producción; las 21 comprobaciones de regresión pasaron también contra la función instalada, dentro de una transacción que se revirtió. Los advisors conservaron los 71 WARN previos y no agregaron avisos. El cambio solo afecta la función existente; no agrega tablas, permisos ni endpoints.

Código de la corrección: `f290950cbacb81b32a9824d688a4a08df0339b78`, rama `codex/service-base-prices-production-20261104`. El runtime web sigue siendo `069f3f3cf9cca02748e8d3efe6c29604b9254beb`; no hizo falta desplegar otra aplicación porque la corrección es una migración de base de datos.

## Prueba en la interfaz real

Se usó mantenimiento convencional de 3.000 frigorías, prioridad flexible, sin materiales ni adicionales, con un trayecto manual de prueba de cero kilómetros/minutos/peajes. La tarifa de traslado mínimo real es ARS 10.000. Se calculó mediante el botón del servidor, sin guardar ni ofrecer presupuestos.

| Paso | Base de mano de obra | Resultado |
| --- | ---: | --- |
| Cálculo inicial confirmado por el servidor | ARS 140.000 | ARS 195.000 |
| Guardado desde Admin → Precios | ARS 140.001 | Mensaje de éxito; lectura SQL independiente confirma revisión 2 |
| Recarga de Admin → Precios | ARS 140.001 | El importe persiste |
| Presupuesto nuevo confirmado por el servidor | ARS 140.001 | ARS 195.001,30 |
| Restauración desde el editor avanzado, eliminando el override temporal | ARS 140.000 | Guardado correcto; revisión 3, `laborOverrides = {}` |
| Recarga y nuevo cálculo confirmado por el servidor tras restaurar | ARS 140.000 | ARS 195.000 |

El incremento de ARS 1 en la base produjo ARS 1,30 en el total, coherente con `(140.001 + 10.000) × 1,30`.

## Estado final independiente en la base

- Base restaurada a ARS 140.000 y todos los campos de la política original idénticos, excepto el identificador de versión que registra la actualización/restauración.
- Contrato de solicitudes en versión 4, vinculado a la tarifa vigente; alcance, vencimiento y aprobador originales preservados.
- Se conservan las versiones históricas del cambio a ARS 140.001 y de su restauración, con sus motivos administrativos.
- Cero presupuestos guardados y cero trabajos creados en la fecha de la prueba; los conteos iniciales también eran cero.
- Cero usuarios de la fixture de regresión persistidos.

Evidencia no secreta en `output/base-price-verification/`: política original, copia recuperable de la función previa, regresión instalada, advisors antes/después, lectura del guardado real, `final-database-verification.json`, `browser-e2e.json` y capturas `restored-prices.png` / `restored-calculator.png`.
