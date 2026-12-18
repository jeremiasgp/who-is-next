# Who's Next?

Una pequeña aplicación de escritorio para recordar quién habló en una daily y quién queda pendiente.
Está pensada para uso personal durante la reunión, con una ventana de 340 × 560 px que se puede redimensionar.

## Uso

1. Abrí la aplicación. La primera vez aparece un equipo vacío.
2. Elegí **Agregar integrantes** (o el lápiz junto al selector de equipo). Escribí los nombres, uno por línea, y guardá.
3. Cuando alguien termine de hablar, hacé clic sobre su nombre: pasa a **Ya hablaron**. Si te equivocaste, volvé a hacer clic en la persona para devolverla a pendientes.
4. El botón ⊘ al lado de cada nombre permite marcarlo ausente; ↩ lo vuelve a poner en pendientes.
5. Opcionalmente, usá **Nominar al azar**: resalta una persona pendiente, sin marcarla como si hubiese hablado. Los ausentes y quienes ya hablaron nunca son elegibles; si quedan varias personas, evita repetir inmediatamente la nominación.
6. Al comenzar la siguiente daily, usá **Reiniciar**. Se restablecen todos los estados del equipo activo, incluidos los ausentes. La lista de nombres se conserva.
7. Usá **+** para crear otro equipo y el selector para cambiar de equipo. Cada uno tiene su propio progreso.
8. La chincheta activa/desactiva **Siempre visible** sobre otras ventanas normales; el sol/luna cambia el tema.

Los ausentes se restan del total utilizado en el cálculo del progreso. Editar un equipo conserva los estados de integrantes que mantienen su nombre (ignorando mayúsculas/minúsculas); nombres nuevos empiezan pendientes.

## Requisitos para desarrollar o compilar en Windows

- Windows 10/11 de 64 bits con WebView2 Runtime (habitualmente ya instalado).
- [Node.js](https://nodejs.org/) 22 o superior, con npm.
- [Rust](https://rustup.rs/), toolchain MSVC estable.
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) con la carga de trabajo **Desarrollo para el escritorio con C++** y Windows SDK.

Si falta WebView2, instalá el Evergreen Runtime desde [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).

Más información: [Requisitos de Tauri 2](https://v2.tauri.app/start/prerequisites/).

## Ejecutar y desarrollar

Descomprimí el ZIP y abrí una terminal en la carpeta `whos-next` (la que contiene `package.json`).

```powershell
npm ci
npm run desktop:dev
```

El primer comando instala las únicas dos dependencias npm de desarrollo (TypeScript y la CLI de Tauri). El segundo compila el frontend y abre una ventana de Tauri. La primera compilación de Rust descarga y compila dependencias, por lo que puede tardar algunos minutos.

No hay Vite, React, servidor remoto ni backend. Tauri usa su servidor local incorporado durante el desarrollo. Si editás TypeScript, HTML o CSS, podés volver a generar los recursos con `npm run build` en otra terminal o reiniciar el proceso de desarrollo.

## Generar el ejecutable y el instalador

Desde Windows y con los requisitos anteriores:

```powershell
npm ci
npm test
npm run desktop:build
```

Tauri generará:

- `src-tauri/target/release/whos-next.exe`: ejecutable de la aplicación (requiere WebView2).
- `src-tauri/target/release/bundle/nsis/`: instalador de Windows con extensión `.exe` (instalación para el usuario actual).

El instalador predeterminado puede necesitar conexión a Internet para instalar WebView2 si falta. El uso habitual de Who's Next? no requiere Internet.

El nombre visible de la ventana es **Who's Next?**, pero el producto del instalador se llama **Who's Next** sin el signo de interrogación porque Windows no lo permite en nombres de archivo.

No se configuró un certificado de firma de código. Windows puede mostrar un aviso de seguridad al ejecutar el instalador sin firmar. Verificá siempre el origen del ejecutable; en equipos de empresa respetá las políticas de instalación.

## Compilar sin instalar Rust en tu computadora (GitHub Actions)

Se incluye `.github/workflows/windows.yml`.

1. Subí el contenido de la carpeta `whos-next` (incluido `.github`) a la raíz de un repositorio GitHub de tu elección.
2. Abrí **Actions → Windows build → Run workflow**.
3. Cuando termine correctamente, descargá el artifact `whos-next-windows-x64` para obtener el ejecutable y el setup.

También se activa al publicar en el repositorio un tag cuyo nombre empieza con `v`. El workflow es manual o por tag, no se ejecuta en todos los pushes.
El workflow está incluido como configuración, pero no fue ejecutado en GitHub desde este entorno.

## Probar sin Tauri

El ZIP incluye una copia compilada del frontend en `dist`, para probarlo incluso antes de instalar las dependencias npm. Con Node.js, ejecutá:

```powershell
node scripts/preview.mjs
```

Abrí http://127.0.0.1:4173. Este servidor solo sirve archivos estáticos locales, no tiene API ni lógica de backend. Para regenerar la vista previa desde el código fuente:

```powershell
npm ci
npm run preview
```

La opción **Siempre visible** está deshabilitada en navegador porque requiere una ventana nativa. Los datos guardados en la vista previa y los de la aplicación instalada no se comparten.

## Estructura

```
whos-next/
  src/
    index.html           # Interfaz HTML y diálogos
    styles.css           # CSS responsivo, temas oscuro y claro
    app.ts               # DOM, almacenamiento y puente con Tauri
    model.ts             # Modelo de dominio, estados y nominación
  dist/                  # Frontend compilado incluido en esta entrega
  src-tauri/
    Cargo.toml
    build.rs
    src/main.rs          # Shell mínimo de Tauri 2
    tauri.conf.json      # Ventana, CSP y empaquetado NSIS
    capabilities/        # Solo comandos nativos de always-on-top
    icons/
  scripts/
    copy-assets.mjs
    preview.mjs
  tests/
    model.test.mjs
  .github/workflows/
    windows.yml
  package.json
  package-lock.json
  tsconfig.json
```

### Persistencia y privacidad

El almacenamiento utiliza localStorage del WebView bajo la clave `whos-next-v1`, en el perfil local de la aplicación de cada usuario. Se guardan equipos, integrantes, progreso, nominación, tema y preferencia de ventana. No hay cuenta, sincronización, telemetría ni envío de datos.

La información no está cifrada ni tiene una función de respaldo/exportación incorporada. Borrar los datos del WebView puede eliminar los equipos. Se recomienda usar una sola instancia a la vez para evitar que dos instancias sobrescriban cambios. La prioridad es la simplicidad y el uso personal.

### Validación

```powershell
npm test
```

- Compilación TypeScript en modo estricto: correcta.
- 8 pruebas automatizadas del modelo: correctas.
- Configuración JSON de Tauri: validada contra el esquema de la CLI instalada.
- Prueba en Chromium: altas, edición y eliminación de equipos; estados de participantes; nominación; persistencia al recargar; temas; reinicio con confirmación; cambio independiente de equipo y ajuste a una ventana de 280 × 400 px.
- Puente de siempre visible: probado con una implementación simulada de la API de escritorio. No equivale a probar el comportamiento del sistema operativo.

**Limitación de esta entrega:** no se generó ni se ejecutó el binario Windows en el entorno Linux disponible, que no tenía Rust ni el toolchain de Windows. El primer build nativo y la validación de la ventana real deben hacerse en Windows (o por medio del workflow incluido). Por el mismo motivo, el primer build generará `src-tauri/Cargo.lock`; conviene incorporarlo al repositorio para fijar las dependencias Rust.

## Referencias

- [Tauri 2: configuración](https://v2.tauri.app/reference/config/)
- [Tauri 2: permisos del núcleo](https://v2.tauri.app/reference/acl/core-permissions/)
- [Tauri 2: instaladores de Windows](https://v2.tauri.app/distribute/windows-installer/)
