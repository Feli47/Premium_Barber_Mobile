# Premium Barber Móvil · 1.5.1

Fecha: 24 de noviembre de 2026.

## Corrección autorizada

Se corrigió el cambio de cuenta cuando el servidor acepta un nuevo inicio de sesión y la conexión falla durante su verificación posterior. Antes, podían permanecer visibles la identidad y los turnos de la cuenta anterior.

Ahora la app retira la identidad anterior y todos sus datos antes de verificar la nueva sesión. Cancela las consultas anteriores y pausa las recargas en segundo plano durante la verificación. Solo muestra la nueva cuenta después de comprobar su identidad, rol y estado activo. Si falla la comprobación, termina la carga, explica que no pudo confirmar la sesión y permite volver a ingresar.

Las contraseñas incorrectas y los fallos anteriores a la aceptación del acceso mantienen la sesión existente que el servidor no cambió. Un acceso rechazado por rol no recupera los datos de la cuenta anterior, incluso si falla su cierre de sesión.

## Archivos modificados

| Archivo | Cambio |
| --- | --- |
| `src/agenda/context.tsx` | Retiro de datos anteriores, cancelación de lecturas obsoletas, pausa de recargas durante la verificación y mensaje de error recuperable. |
| `tests/session.test.mjs` | 17 pruebas permanentes del componente real de sesión. |
| `tests/helpers/session.mjs` | Transporte controlado y montaje del componente para reproducir interrupciones sin usar cuentas reales. |
| `package.json` y `package-lock.json` | Versión 1.5.1 y dos dependencias de desarrollo para las pruebas: esbuild y react-test-renderer. No se actualizaron las dependencias existentes. |
| `app.json` | Versión 1.5.1. |
| `README.md` | Descripción de la corrección y de su validación. |
| `CAMBIOS_1.5.1.md` | Este registro de cambios. |

## Pruebas realizadas

- Se comprobó que la nueva prueba de regresión detecta el defecto en el código original 1.5.0 y lo supera con la corrección.
- Las 68 pruebas del proyecto aprobaron: 51 existentes y 17 nuevas de sesión.
- Los siete escenarios adicionales de sesión de la auditoría aprobaron en tres repeticiones.
- El cliente móvil superó 66 controles contra una API ASP.NET real en dos ejecuciones, con datos ficticios aislados. Incluyen permisos, reservas, modificaciones y cancelaciones.
- Se verificó la instalación limpia con `npm ci` desde el ZIP, y se repitieron las 68 pruebas, TypeScript y lint en esa copia extraída.
- Se exportaron los bundles de Android, iOS y web.

La web mantiene la visibilidad pública que decidió el propietario. Esta entrega no cambia el código web, la API, la base SQL del usuario ni las credenciales de conexión. No se enviaron correos reales.

## Ejecutar

Descomprimí el ZIP en una carpeta nueva, abrí `Premium_Barber_Movil` en VS Code y ejecutá, en este orden:

```powershell
npm ci
npm run probar:lan
```

Para repetir la batería automática: `npm test`. Para comprobar tipos y estilo: `npm run typecheck` y `npm run lint`.

La validación automática no reemplaza la prueba en tu teléfono con Expo Go: no hubo acceso a un dispositivo físico en esta revisión. Los permisos del sistema, las cookies nativas después de cerrar completamente Expo Go y los cambios reales de Wi-Fi quedan por comprobar allí.
