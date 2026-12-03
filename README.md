# SERVITEC

Aplicación web de la precooperativa escolar de soporte técnico. Sirve para registrar pedidos de reparación, seguir su estado y llevar los repuestos, las actas y la caja.

**Página publicada:** https://aguilarsofiaanto.github.io/Precooperativa/

## Roles

| Rol | Qué puede hacer |
|---|---|
| Administrador | Ve todas las áreas y gestiona usuarios y roles |
| Docente | Carga sus pedidos y ve su estado |
| Atención y Comunicación | Gestiona pedidos: editar, cambiar estado y cancelar. Ve tablero e informe |
| Técnico | Toma pedidos, completa la ficha de reparación y marca como listo |
| Registro y Logística | Inventario, movimientos de repuestos y actas |
| Tesorero | Caja: ingresos, egresos y saldo |

Quien se registra entra como Docente. El administrador asigna el rol real desde la pantalla de Administración.

## Tecnologías

- Vue 3 y Vite
- Supabase (base de datos y autenticación)
- GitHub Pages (publicación)

## Estructura

```
src/App.vue        pantallas y lógica
src/supabase.js    conexión a Supabase
src/style.css      estilos
database/servitec_supabase.sql   tablas, roles y reglas de seguridad
```

## Base de datos

1. Abrir el SQL Editor de Supabase.
2. Pegar todo el contenido de `database/servitec_supabase.sql` y ejecutarlo.
3. Para dejar a la primera cuenta como administradora, cambiar el correo en las últimas líneas del archivo antes de ejecutarlo.

Los permisos se controlan con políticas RLS en la base de datos, no solo en pantalla. En el frontend solo va la clave pública (anon); nunca una clave service_role.

## Uso local

```
npm install
npm run dev
```

Opcional: crear un archivo `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` para usar otro proyecto de Supabase.

## Publicación

Cada cambio en la rama `main` se publica automáticamente con GitHub Actions.
