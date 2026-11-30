SERVITEC — Sistema web de soporte técnico escolar

Materia: Organización y Métodos
Docente: Lautaro Aragón
Proyecto: Precooperativa escolar SERVITEC
Integrante: Sofía Aguilar

Qué incluye

• Aplicación de una sola página realizada con Vue 3 y Vite.
• Inicio con indicadores y datos ficticios.
• Menú de pantallas: pedidos, reparaciones, repuestos y actas.
• Formulario de alta y modificación de pedidos con validaciones.
• Búsqueda y filtro por estado.
• Cancelación conservando el registro y cambiando su estado.
• Ficha de reparación para diagnóstico, trabajo, repuestos y estado.
• Formularios de repuestos y actas.
• Tablero de control con dos indicadores (pedidos terminados y pedidos urgentes sin atender), dos gráficos de barras y filtro por mes.
• Informe de seguimiento con selección de período, tabla, gráfico, interpretación editable y botón para imprimir o guardar como PDF.
• Diseño adaptable a celular y computadora.
• Persistencia local en el navegador mediante localStorage.
• Archivo database/schema.sql con tablas, relaciones e índices.
• Cliente opcional de Supabase preparado en src/supabase.js, todavía sin sincronización ni autenticación.

Importante: qué funciona y qué está simulado

Esta entrega es una versión demostrativa. Los roles se cambian desde el selector “Vista de prueba”; eso no constituye autenticación ni seguridad real. Los datos iniciales son ficticios. Los cambios se guardan en el navegador utilizado, no se comparten automáticamente entre dispositivos ni usuarios. No hay consultas activas a Supabase en esta versión: no se mezclan datos de la nube con localStorage.

No usar datos personales reales en la demostración.

Cómo ejecutar (se necesita computadora)

1. Instalar Node.js LTS.
2. Descomprimir esta carpeta.
3. Abrir una terminal dentro de la carpeta y ejecutar:
npm install
4. Ejecutar:
npm run dev
5. Abrir en el navegador la dirección local que muestra Vite.
6. Para comprobar que compila, ejecutar npm run build.

Supabase (paso adicional; requiere cuenta y configuración)

1. Crear un proyecto en Supabase.
2. Abrir SQL Editor y revisar/ejecutar database/schema.sql.
3. El esquema ya activa Row Level Security (RLS) en todas las tablas, sin políticas de acceso (acceso denegado por defecto). Crear después políticas restrictivas para cada rol. No conectar el sistema con datos reales hasta verificar esas políticas.
4. Copiar .env.example como .env y completar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.
5. La clave anon/publicable puede utilizarse en el cliente con políticas RLS correctas. Nunca colocar service_role ni claves secretas de administración en Vue o en archivos entregados.
6. Toda la aplicación sigue utilizando localStorage. La integración completa CRUD con Supabase y la autenticación no quedan terminadas automáticamente por añadir las variables. Deben implementarse y probarse las políticas y operaciones restantes.

Decisiones de diseño

• La primera versión prioriza registrar y consultar pedidos, actualizar estados y documentar reparaciones.
• Se conserva el historial al cancelar un pedido; no se borra físicamente.
• Para una demostración escolar, localStorage permite conservar los datos al cerrar y volver a abrir el mismo navegador. No sirve para compartir datos ni para uso real multiusuario.
• Para compartir datos entre docentes y los integrantes de la precooperativa, se justifica un backend y una base de datos en la nube, por ejemplo Supabase.
• Las tablas propuestas son perfiles, pedidos, fichas_reparacion, repuestos, movimientos_repuestos y actas.

Estado de la consigna

1. Selección de funciones indispensables: implementado en la demo.
2. Organización Vue: implementado.
3. Pantallas principales: implementadas.
4. Navegación y roles: navegación implementada; roles simulados, sin permisos de seguridad.
5. Formularios y validación: implementados para operaciones de demostración.
6. Listados y datos de prueba: implementados e identificados.
7. Adaptación a celular/computadora: implementada.
8. Alta, consulta, modificación y cancelación: implementadas en localStorage; cancelar conserva el historial.
9. Búsqueda, filtro y estados: implementados en pedidos.
10. Persistencia y uso compartido: explicado; localStorage local, Supabase para uso compartido.
11. Backend: justificado en README y documento escrito.
12. Tablas, claves y relaciones: propuestos en SQL.
13. Script SQL: incluido.
14. Supabase: cliente opcional preparado pero no conectado al CRUD. Es necesaria autenticación y políticas RLS antes de operar.
15. Autenticación y permisos: pendiente de configurar y verificar; no simulado como seguridad real.
16. Mensajes y claves: mensajes de estado/error incluidos; no hay claves secretas en el código.

Transparencia: los puntos 14 y 15 requieren configuración externa, y no se debe afirmar que están terminados sin probarlos.

Correcciones de la versión revisada (noviembre de 2026)

• Los pedidos de la vista Docente ahora se restringen al docente ficticio actual también en inicio y edición.
• Solo la vista Técnico permite guardar reparaciones; pedidos cancelados y entregados no se editan ni reparan.
• Las actas solo se pueden crear desde Registro y Logística.
• Se verifica que no se dupliquen nombres de repuestos.
• El localStorage se carga por conjunto de datos; si alguno está corrupto, se recupera con los valores iniciales sin perder los demás.
• El esquema SQL activa RLS por defecto y elimina las inserciones automáticas de prueba.
• El comando npm run build ejecuta la compilación de producción correcta.
• Estos controles por rol son solo de interfaz y no son medidas de seguridad: el usuario puede cambiar de vista. Para datos reales se requiere Supabase Auth y autorización mediante RLS.

Error de Vite / plugin Vue

El proyecto incluye vite.config.js con @vitejs/plugin-vue activado. Abrí una terminal dentro de esta carpeta (donde está package.json) y ejecutá npm install y después npm run dev. Si tenías node_modules de otra versión, borrá esa carpeta y repetí npm install. No abras index.html directamente como archivo: usá la URL local de Vite.

Tablero e informe (trabajo final)

• Tablero e informe están en el menú de las vistas Atención y Comunicación, Técnico y Registro y Logística. La vista Docente no los ve. Es una restricción de interfaz, no de seguridad.
• Indicadores: pedidos terminados (meta de prueba: al menos 60 %) y pedidos urgentes sin atender (meta de prueba: 0). Las metas son ficticias.
• Si no hay pedidos en el período, los indicadores muestran que no se pueden calcular en lugar de mostrar un cero.
• La información se actualiza al entrar a cada pantalla y con el botón Actualizar. No hay actualización en tiempo real. Se muestran estados de carga, error y ausencia de datos.
• Los datos salen de localStorage del navegador. Supabase sigue sin conectarse.
• Para guardar el informe como PDF: abrir Informe, elegir el período, tocar Imprimir / Guardar PDF y elegir Guardar como PDF.

Cuenta real y super usuario (Supabase)

• Con las claves en .env (o en las variables de Vercel) la app pide correo y contraseña. El rol sale de la tabla perfiles.
• El rol admin es el super usuario: tiene acceso a todas las pantallas y a Administración, donde cambia el rol de los demás usuarios. Los usuarios nuevos entran como docente.
• Sin claves, la app funciona en modo demostración con el selector de roles.
• Los pedidos, repuestos y actas todavía se guardan solo en el navegador. Falta migrarlos a Supabase.
