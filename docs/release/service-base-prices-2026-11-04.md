# Publicación de precios base — 2026-11-04

Publicado en https://lystohogar.com/admin/precios por solicitud explícita del usuario.

## Artefacto y alcance

- Runtime publicado: `069f3f3cf9cca02748e8d3efe6c29604b9254beb`.
- Deployment Vercel: `dpl_8SnDv3umfpxKHmRJ2zich5ZUZj8M`, estado `READY`, entorno `production`.
- Proyecto: `lysto-demo` / `prj_nggGpeRYxmcrXDni6Xt98OWwVJg7`; equipo `team_jS4gRIVTCEYyCNBjbGLeflWY`.
- Base productiva preservada: `6b92eb26fb442598d0b0b496795c2358d2ad9e2d` / `dpl_9KnjvFnnzmcuH4kjMDNYgVtHbFBi`.
- Copia aislada: `.worktrees/service-base-prices-production-20261104`, rama `codex/service-base-prices-production-20261104`.

La carpeta principal sigue sobre una base anterior con cambios previos. No debe publicarse completa sobre este runtime. Se portaron únicamente el editor de 13 bases, la autorización de Owner/Finanzas de la página, los valores compartidos de instalación y sus pruebas/documentación. Se preservaron OpenRouteService, Zod 4, la lógica productiva de pagos y el lockfile. No hubo migraciones ni cambios de tarifas, cuentas o datos productivos.

## Verificación

- 91/91 pruebas focales sobre la base productiva; TypeScript y ESLint focal sin errores. Revisión independiente sin hallazgos bloqueantes.
- Compilación remota correcta con Next 15.5.28: 118 páginas, lint y tipos incluidos; `/admin/precios` incluido en el artefacto.
- Se preparó un despliegue Production sin asignar dominios. La protección de Vercel impidió comprobar la aplicación en esa URL antes de la promoción.
- Antes de promover se verificó que `lystohogar.com` todavía apuntaba a la base productiva original y que el candidato `READY` correspondía al commit esperado.
- Promoción correcta del mismo artefacto. El alias `lystohogar.com` quedó asociado al deployment publicado.
- Navegador sobre el dominio público: `/api/health/live` HTTP 200 y runtime exacto; `/api/health/ready` HTTP 200, `ready`, `production`, solicitudes/checkouts habilitados, sin advertencias y sin pagos pendientes de revisión o en cola.
- `/admin/precios` sin sesión redirige a `/equipo/login` y no expone campos de precios.
- Consulta acotada de logs de error del deployment, últimos diez minutos, límite 20: cero registros.

En la comprobación inicial de publicación no se ejercieron la vista autenticada ni un guardado real porque el puente del navegador interno no estaba disponible. Posteriormente se recuperó el acceso interno y se completó la [verificación real del guardado y cálculo](service-base-prices-verification-2026-11-04.md), incluida una corrección de la vinculación con los presupuestos de clientes y la restauración exacta del precio original. No se restauraron sesiones en navegadores externos.

Evidencia no secreta en `.worktrees/service-base-prices-production-20261104/output/`: `deployment-created.json`, `candidate-browser-smoke.json`, `public-browser-smoke.json` y `runtime-errors.jsonl`.
