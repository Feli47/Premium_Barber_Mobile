# Premium Barber · Móvil

App de Premium Barber para Expo Go (SDK 58), versión **1.5.1**. Desde el menú inferior podés ir a **Inicio**, **Reservar**, **Mis turnos** y **Perfil**. Incluye servicios y precios, productos, registro e inicio de sesión, reservas, reprogramación, cancelación, historial y confirmaciones. Los avisos abren la reserva y podés agregar los turnos al calendario del celular.

Usa la API ASP.NET que ya tenés. SQL Server sigue conectado al servidor; no es necesario recrear la base. Usá un único inicio de sesión en **Perfil**. La API confirma el rol y la app abre la vista correspondiente.

| Rol | Qué podés probar desde el celular |
|---|---|
| Cliente | Consultar catálogo, reservar, reprogramar y cancelar según las reglas de la agenda. |
| Barbero | Ver tu agenda, próximo cliente y pendientes de cierre; agendar clientes presenciales, registrar servicios realizados o ausencias y consultar tus resultados. |
| Admin | Ver la agenda y los pendientes del equipo, filtrar por barbero, crear y quitar bloqueos y consultar ingresos, cancelaciones y reservas por semana o mes. |

Los pendientes aparecen cuando un turno confirmado lleva 30 minutos desde su inicio. Al registrarlo como realizado o ausente sale de Pendientes; solo los servicios realizados suman ingresos.

En el panel de administración, **Pendientes** permite elegir **Todo el equipo** o un barbero y ver el conteo de cada uno. Los turnos se agrupan por fecha, desde el más antiguo. En **Reportes**, las secciones de ingresos, cancelaciones y operaciones muestran primero un resumen; **Ver detalle** abre el desglose del período elegido.

## Iniciar la prueba

1. Conectá tu PC y tu celular a la misma red local. No uses una red de invitados.
2. Si tenés `PremiumBarber.Server` abierto en Visual Studio, **detené la ejecución**. El perfil de Visual Studio usa `localhost`; la prueba lo va a iniciar también en la IP real de tu PC. Si ya tenés Expo abierto en otra terminal, cerralo con Ctrl+C para generar un QR nuevo.
3. Descomprimí el ZIP en una carpeta nueva. Abrí `Premium_Barber_Movil` en Visual Studio Code: tiene que verse `package.json`.
4. Desde la terminal de esa carpeta ejecutá:

   ```powershell
   npm ci
   npm run probar:lan
   ```

   Si PowerShell bloquea los scripts de npm, usá `npm.cmd ci` y `npm.cmd run probar:lan`, o abrí una terminal de Símbolo del sistema en VS Code.

5. Si te pide una ruta, pegá la **carpeta de tu solución de ASP.NET** (la que contiene `Server`), no la carpeta móvil. Si aparecen varias redes, elegí la Wi-Fi o Ethernet por la que conectás la PC al router.
6. Cuando diga **Catálogo conectado**, escaneá el QR en Expo Go. El comando le pasa a la app la dirección real; no tenés que escribirla. Dejá la terminal abierta mientras probás.

En Expo Go, entrá a **Perfil → Iniciar sesión**. El comando de red local habilita **Acceder como admin demo** y **Acceder como barbero demo** en el mismo formulario. Los botones usan las cuentas ficticias que ya existen en la web; no crean cuentas ni cambian permisos. Si esas cuentas no están disponibles en tu API local, podés ingresar manualmente con una cuenta autorizada para cada rol.

Para la prueba en red local usá cuentas y turnos de prueba. El modo de desarrollo abre la API por HTTP en la red local; para un servidor de uso real configurá HTTPS.

La app usa Node.js 22.13 o posterior de la rama 22, o Node.js 24.3 o posterior de la rama 24. La prueba usa el SDK de .NET requerido por tu solución y la conexión `PremiumBarber` de esa instalación, sin copiar credenciales a la app.

También podés indicar la ruta directamente: `npm run probar:lan -- "C:\ruta\a\Premium_Barber"`. Si necesitás seleccionar una interfaz de antemano, poné su IPv4 privada como segundo argumento después de la ruta.

## Probar los recordatorios en Expo Go

1. Iniciá sesión como cliente y abrí **Perfil → Recordatorios de turnos → Activar recordatorios**. Si el celular pide permiso, permití las notificaciones.
2. Tocá **Probar un aviso** y esperá unos cinco segundos. Si tenés un turno próximo, el aviso de prueba lo abre al tocarlo. Si no tenés reservas, usa el ejemplo ficticio «¡Acordate! Mañana a las 14:30 te espero en la barbería. — Mateo» y abre Perfil.
3. Reservá con más de 24 horas de anticipación para programar un aviso con la hora y el barbero reales. Al reprogramar o cancelar desde la app, se actualiza el aviso. Las reservas hechas con menos de 24 horas de anticipación no generan avisos.

Los recordatorios son locales a este celular. Los cambios hechos desde la web o desde otro dispositivo se reflejan cuando volvés a abrir la app y se sincroniza con el servidor. Si desactivás los recordatorios o cerrás sesión, se eliminan los avisos pendientes de este dispositivo.

## Abrir el turno desde el aviso

Tocá una notificación de una reserva para abrir **Mi turno**. La pantalla consulta el estado actual de la API: un turno reprogramado muestra su nueva hora y uno cancelado aparece como cancelado. Podés abrir la misma pantalla desde **Mis turnos → Ver detalle del turno**, desde la confirmación de una reserva o desde **Inicio → Tu próximo turno**.

Si tu sesión terminó, tocá **Iniciar sesión**: después de ingresar volvés a ese turno. Un aviso de otra cuenta no permite ver sus datos. Los botones de reprogramación y cancelación respetan las mismas reglas de la agenda.

## Agregar al calendario del celular

1. Abrí el detalle de un turno futuro confirmado o la pantalla que aparece después de reservar.
2. Tocá **Agregar al calendario** y permití el acceso al calendario cuando el celular lo solicite. Esta función es opcional y no pide permiso antes de que la elijas.
3. Se crea un calendario llamado **Premium Barber** y se guarda el servicio, el barbero y el horario de Uruguay, con la duración de 30 minutos de la agenda actual. **Ver en mi calendario** permite abrir el evento guardado.
4. Volver a tocar el botón no duplica el evento. Al reprogramar desde Premium Barber se actualiza el evento que agregaste; al cancelar se quita del calendario. Los eventos personales y los turnos que no agregaste quedan fuera de esa sincronización.

La sincronización ocurre con tu sesión de cliente activa y la app abierta con conexión. Si cambiaste el turno desde la web, volvé a abrir la app para actualizar el calendario. Los servicios ya realizados permanecen como historial en el calendario. Cerrar sesión no borra los eventos que decidiste guardar; al ingresar nuevamente se retoma su sincronización. Si quitás un evento desde el calendario del teléfono, Premium Barber no lo vuelve a crear por su cuenta.

Editar el evento directamente en la app de calendario **no modifica la reserva**: para cambiar el turno usá Premium Barber. Si retiraste el permiso del calendario, podés restaurarlo desde los ajustes del celular y tocar **Volver a sincronizar**.

Se usa la API oficial `expo-calendar/legacy`, incluida en Expo Go para SDK 58. También queda configurado el permiso para una futura compilación propia; no necesitás crearla para esta prueba.

### Comprobar las dos funciones

Con una cuenta de cliente y un turno futuro: agregalo al calendario, tocá **Ver en mi calendario** y comprobá fecha y hora. Volvé a la app, reprogramá y revisá que cambie el mismo evento. Cancelalo y verificá que se quite. Para el aviso, reservá otro turno, activá los recordatorios y usá **Probar un aviso**; tocá la notificación y comprobá que abra ese turno. Podés repetir la prueba con la app en segundo plano.

La compilación y las pruebas automáticas validan la lógica y la integración de los módulos; la presentación de los permisos, el calendario y los avisos del sistema se comprueba en tu teléfono.

## Si algo no carga

Abrí en el navegador del **celular** la dirección que imprime la terminal para `/api/servicios`.

| Qué aparece | Qué revisar |
|---|---|
| Una lista con los servicios | La API y SQL respondieron desde el celular. En la app, usá **Cambiar dirección** y pegá esa misma URL, o cerrá Expo Go y volvé a escanear el QR recién generado. |
| `[]` | La conexión funciona, pero la base configurada no devolvió servicios activos. |
| Error HTTP 503 o `booking_catalog` | La red funciona. Revisá que SQL Server esté activo y que la conexión `PremiumBarber` del proyecto `Server` apunte a tu base. |
| No se abre | Comprobá que la PC y el celular estén en la misma red. Revisá si Windows permite la entrada a .NET en esa red privada. En iPhone, comprobá que Expo Go tenga permiso de **Red local**. |
| La terminal dice que el puerto 5123 está ocupado | Detené la API que arrancaste en Visual Studio y volvé a correr `npm run probar:lan`. |
| La terminal no genera QR | Leé el mensaje anterior al QR: primero debe responder el catálogo. Si Expo Go indica que el SDK no coincide, revisá que admita SDK 58. |

`192.168.1.25` era solo un ejemplo. No cambies la IP de tu PC para ajustarte a ese número. No hace falta abrir puertos en el router ni apagar el firewall.

## Si preferís levantar los dos proyectos por separado

Desde PowerShell, en tu solución de ASP.NET, escuchá en `localhost:5123` **y** en la IPv4 local que obtengas con `ipconfig`:

```powershell
$ipPc = Read-Host 'Pegá la IPv4 de tu PC (Wi-Fi o Ethernet)'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\Server\PremiumBarber.Server.csproj --no-launch-profile -- --urls "http://localhost:5123;http://${ipPc}:5123"
```

En la carpeta móvil ejecutá `npm start`. Podés escribir la IP sola o pegar la URL completa del catálogo en **Conexión del catálogo**. Para recordar tu dirección al reiniciar la app, copiá `.env.example` a `.env` e indicá `EXPO_PUBLIC_API_URL`. La variable es pública dentro de la app: no contiene contraseñas ni cadenas de conexión. Con `npm start`, los botones ficticios están desactivados por defecto. Para habilitarlos en una prueba privada, agregá `EXPO_PUBLIC_DEMO_ACCESS=1` y usá una dirección local. El modo de prueba no se habilita para un dominio público.

## Sesión móvil corregida · 1.5.1

Al aceptar un nuevo acceso, la app retira los datos de la cuenta anterior antes de verificar la sesión. Si la conexión se corta durante esa verificación, muestra un mensaje y permite volver a iniciar sesión; no conserva turnos ni permisos de la cuenta anterior. Las recargas en segundo plano esperan a que termine esta comprobación.

La corrección incluye 17 pruebas de sesión, además de las 51 pruebas existentes. El registro completo de cambios está en [Cambios de la versión 1.5.1](changes/1.5.1.md). No requiere cambios en la API ni en SQL Server.

## Verificación

- `npm run typecheck`, `npm run lint` y `npm test`.
- `npx expo export --platform android --platform ios`.

Referencias: [Expo CLI](https://docs.expo.dev/more/expo-cli/), [Kestrel](https://learn.microsoft.com/aspnet/core/fundamentals/servers/kestrel/endpoints) y [permiso de red local en iPhone](https://support.apple.com/102229).

Integraciones nativas: [notificaciones de Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) y [calendario compatible con Expo Go](https://docs.expo.dev/versions/v58.0.0/sdk/calendar-legacy/).
