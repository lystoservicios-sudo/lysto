# Presupuestos y adicionales

La calculadora está en `/admin/calculadora`, accesible desde Precios. El cliente consulta y acepta en `/app/presupuestos`; el profesional encuentra sus propuestas en `/pro/presupuestos`. Las pantallas demostrativas preexistentes conviven con los nuevos registros reales.

## Operación

Este es el circuito tradicional de revisión y asignación. El nuevo flujo de **Pedir** prepara automáticamente el presupuesto y asigna un técnico elegible antes del pago, cuando existen tarifas y un alcance inicial aprobados. Conserva el circuito de adicionales de la visita: nunca suma un costo nuevo al presupuesto que el cliente ya aceptó.

1. El cliente informa síntoma, equipo, domicilio, accesos y horario. Guarda una estimación para revisión; no se registra un pago.
2. Operaciones abre el presupuesto, confirma el alcance técnico y recalcula una nueva versión con materiales, repuestos y traslado. Puede incorporar varios materiales. El original queda conservado.
3. Finanzas y Owner actualizan las bases de mano de obra en `/admin/precios`: siete servicios y seis tramos de capacidad de instalación. La pantalla muestra la base guardada, permite ingresar el nuevo importe en ARS con punto o coma decimal (sin separadores de miles) y exige un motivo de al menos 15 caracteres. Conserva los demás parámetros, la fuente y la vigencia; si el factor de mano de obra es distinto de 1, muestra el importe resultante. Guardar crea una nueva versión y registra la decisión; ante una edición simultánea, es necesario cargar explícitamente las tarifas vigentes. Las tarifas sin aprobación permanecen pendientes; una aprobación vencida requiere revisar primero su vigencia en la calculadora. La fuente, vigencia y los parámetros avanzados se mantienen en `/admin/calculadora`. La imagen CAIM es una referencia de mano de obra; los valores iniciales necesitan validación comercial. No existe una conexión implementada a CAIM ni a un proveedor de repuestos. No se actualizan precios históricos.
4. Operaciones verifica el alcance y documenta su revisión. Un presupuesto incompleto, vencido o fuera de cobertura no se ofrece. El cliente acepta la versión guardada sin enviar importes desde su navegador.
5. Operaciones propone el trabajo a un profesional aprobado. Este ve el desglose y puede aceptar o rechazar; el rechazo devuelve el trabajo a asignación. La asignación es secuencial, sin difusión automática a múltiples técnicos ni envío de mensajes.
6. Durante la visita, el profesional registra otra falla, alcance e importe. El cliente acepta o rechaza. Cada adicional tiene comisión y recargo de Lysto iguales a cero: el 100% corresponde al profesional antes de cargos de Mercado Pago. La aceptación no confirma cobro. El presupuesto inicial no cambia.

## Cálculo

`(mano de obra + dificultad/prioridad + materiales + traslado ida/vuelta) × 1,30`

El 30% se aplica una sola vez, incluso sobre materiales y traslado. Del total presupuestado, **18% corresponde a Lysto y 82% bruto al técnico**, según lo confirmado por el usuario. Con esa combinación el técnico recibe el 106,6% del subtotal. No se reserva un porcentaje estimado para Mercado Pago ni se resta del cálculo para bloquear un presupuesto. Los cargos reales observados del proveedor se registran por separado, sin alterar el presupuesto ni su reparto congelado. Los importes brutos no equivalen a ganancia neta después de todos los gastos.

La antigüedad del síntoma no encarece por sí sola el servicio. Los síntomas no constituyen diagnósticos: operaciones confirma el procedimiento. Un compresor sin precio de repuesto compatible exige cotización técnica; el sistema no inventa ese importe. Un alcance no cubierto por el catálogo debe incorporarse con costos verificados antes de ofrecerse.

Google aporta kilómetros, duración y peajes disponibles; Lysto calcula el costo con su propia tarifa. No es una tarifa de Uber. Se consulta ida y vuelta; el circuito tradicional conserva su duración histórica de dos horas, mientras que Pedir usa la duración del alcance inicial aprobado para estimar la salida del regreso. La base debe estar en CABA; la cobertura admite CABA y provincia de Buenos Aires con hasta 180 minutos de ida. Operaciones puede cargar un trayecto verificado para el domicilio y horario concretos. Las rutas de simulación nunca se aprueban.

## Activación por ambiente

- En un entorno nuevo, instalar los prerrequisitos de presupuestos y Pedir mediante el flujo revisado de migraciones. El estado actual de producción y QA, con las migraciones propias aplicadas y verificadas, está documentado en `docs/plans/2026-10-14-pedir-gross-split-completion.md`; no ejecutar un `db push` indiscriminado.
- Configurar las credenciales existentes de Supabase y `SUPABASE_SERVICE_ROLE_KEY` solamente en el servidor. Los clientes usan sesión real, RLS y funciones con comprobación de rol. El modo demo no puede guardar propuestas como si fueran reales.
- La instalación de Lysto usa `OPENROUTESERVICE_API_KEY` exclusivamente en el servidor. La búsqueda complementaria utiliza [Photon](https://ask.openrouteservice.org/t/deprecating-geocoding-service-pelias-in-favour-of-photon/8276) y la ida y vuelta se calculan por separado mediante [HeiGIT Directions](https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912/). Se rechazan los centros de localidad y las coordenadas ambiguas.
- En Pedir se utiliza el origen del profesional elegible y rige el plazo mínimo de 30 horas. La calculadora tradicional usa tres días hábiles. Para cotizar desde una base fija, configurar `LYSTO_ROUTING_ORIGIN` con su dirección verificada en CABA. Sin base fija, administración debe verificar el viaje antes de ofrecer el presupuesto. Un viaje sin verificar nunca se considera gratuito.
- Validar costos de mano de obra, movilidad, peajes y repuestos con el negocio. Completar fuente y vigencia de tarifas. El reparto 18%/82% ya está aprobado; no hay una provisión de cobro estimada que deba aprobarse.
- La pasarela split y la carga privada de fotos de Pedir están implementadas; consultar `docs/mercadopago-split.md` y `docs/design/customer-request-payment-review.md` para la evidencia y los requisitos restantes. No se generan pagos ficticios ni se da por cobrado un adicional.

La antigua ruta `/api/service-request/preview` devuelve 410. La antigua función de creación con importes del cliente perdió permisos de ejecución; no se debe reabrir como alternativa. El cálculo anterior queda únicamente para pruebas y simulaciones heredadas.

## Validación

- `npm test -- --maxWorkers=2 --minWorkers=1`: pruebas de dominio y componentes.
- `npm run typecheck`, `npm run lint`, `npm run build`.
- `supabase/checks/customer_request_contract_rollback.sql`: comprobación manual con la infraestructura Owner existente, dentro de ROLLBACK y sin Docker; no pertenece a la colección pgTAP automática de una base vacía. La concurrencia separada usa únicamente el QA explícito y manifiestos propios.
- `node --experimental-strip-types scripts/pricing-simulation.ts`: genera el informe, resumen y matriz CSV en `output/pricing/`.

La comparación recorre 301.056 combinaciones con el mismo destino y el mismo traslado sintético. El informe explicita las hipótesis y los costos pendientes. No constituye una lista de precios finales aptos para cobrar.
