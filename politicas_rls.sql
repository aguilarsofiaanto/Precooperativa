-- 1) Agregar el rol admin (super usuario de la aplicación)
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check
  check (rol in ('admin','docente','atencion','tecnico','registro'));

-- 2) Función que devuelve el rol de quien está logueado
create or replace function public.rol_actual()
returns text
language sql stable security definer
set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid()
$$;
revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- 3) Al registrarse un usuario se crea su perfil siempre como docente.
--    Nadie puede elegir su rol al registrarse: solo un admin lo cambia.
create or replace function public.crear_perfil()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, nombre, rol)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)), 'docente');
  return new;
end;
$$;
drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- 4) Políticas (RLS ya está activado en schema.sql)

-- perfiles: cada uno ve el suyo; el admin ve y administra todos
drop policy if exists perfiles_select on public.perfiles;
create policy perfiles_select on public.perfiles for select to authenticated
  using (id = auth.uid() or public.rol_actual() = 'admin');
drop policy if exists perfiles_admin_insert on public.perfiles;
create policy perfiles_admin_insert on public.perfiles for insert to authenticated
  with check (public.rol_actual() = 'admin');
drop policy if exists perfiles_admin_update on public.perfiles;
create policy perfiles_admin_update on public.perfiles for update to authenticated
  using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');
drop policy if exists perfiles_admin_delete on public.perfiles;
create policy perfiles_admin_delete on public.perfiles for delete to authenticated
  using (public.rol_actual() = 'admin');

-- pedidos: el docente ve solo los suyos; el resto del equipo ve todos
drop policy if exists pedidos_select on public.pedidos;
create policy pedidos_select on public.pedidos for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro') or docente_id = auth.uid());
drop policy if exists pedidos_insert on public.pedidos;
create policy pedidos_insert on public.pedidos for insert to authenticated
  with check (public.rol_actual() in ('admin','atencion')
              or (public.rol_actual() = 'docente' and docente_id = auth.uid()));
drop policy if exists pedidos_update_equipo on public.pedidos;
create policy pedidos_update_equipo on public.pedidos for update to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico'))
  with check (public.rol_actual() in ('admin','atencion','tecnico'));
drop policy if exists pedidos_update_docente on public.pedidos;
create policy pedidos_update_docente on public.pedidos for update to authenticated
  using (public.rol_actual() = 'docente' and docente_id = auth.uid() and estado = 'Pendiente')
  with check (docente_id = auth.uid() and estado = 'Pendiente');
drop policy if exists pedidos_delete on public.pedidos;
create policy pedidos_delete on public.pedidos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- fichas_reparacion: las ve el equipo; las carga el técnico
drop policy if exists fichas_select on public.fichas_reparacion;
create policy fichas_select on public.fichas_reparacion for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro'));
drop policy if exists fichas_insert on public.fichas_reparacion;
create policy fichas_insert on public.fichas_reparacion for insert to authenticated
  with check (public.rol_actual() in ('admin','tecnico'));
drop policy if exists fichas_update on public.fichas_reparacion;
create policy fichas_update on public.fichas_reparacion for update to authenticated
  using (public.rol_actual() in ('admin','tecnico')) with check (public.rol_actual() in ('admin','tecnico'));
drop policy if exists fichas_delete on public.fichas_reparacion;
create policy fichas_delete on public.fichas_reparacion for delete to authenticated
  using (public.rol_actual() = 'admin');

-- repuestos: los ve el equipo; los modifica Registro y Logística
drop policy if exists repuestos_select on public.repuestos;
create policy repuestos_select on public.repuestos for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro'));
drop policy if exists repuestos_insert on public.repuestos;
create policy repuestos_insert on public.repuestos for insert to authenticated
  with check (public.rol_actual() in ('admin','registro'));
drop policy if exists repuestos_update on public.repuestos;
create policy repuestos_update on public.repuestos for update to authenticated
  using (public.rol_actual() in ('admin','registro')) with check (public.rol_actual() in ('admin','registro'));
drop policy if exists repuestos_delete on public.repuestos;
create policy repuestos_delete on public.repuestos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- movimientos_repuestos: los ven técnico y registro; los registra Registro
drop policy if exists movimientos_select on public.movimientos_repuestos;
create policy movimientos_select on public.movimientos_repuestos for select to authenticated
  using (public.rol_actual() in ('admin','tecnico','registro'));
drop policy if exists movimientos_insert on public.movimientos_repuestos;
create policy movimientos_insert on public.movimientos_repuestos for insert to authenticated
  with check (public.rol_actual() in ('admin','registro'));
drop policy if exists movimientos_delete on public.movimientos_repuestos;
create policy movimientos_delete on public.movimientos_repuestos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- actas: las ve el equipo; las crea Registro y Logística
drop policy if exists actas_select on public.actas;
create policy actas_select on public.actas for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro'));
drop policy if exists actas_insert on public.actas;
create policy actas_insert on public.actas for insert to authenticated
  with check (public.rol_actual() in ('admin','registro'));
drop policy if exists actas_update on public.actas;
create policy actas_update on public.actas for update to authenticated
  using (public.rol_actual() in ('admin','registro')) with check (public.rol_actual() in ('admin','registro'));
drop policy if exists actas_delete on public.actas;
create policy actas_delete on public.actas for delete to authenticated
  using (public.rol_actual() = 'admin');

-- 5) PRIMER SUPER USUARIO (ejecutar aparte, después de crear tu usuario en Authentication > Users)
--    Cambiá el correo por el tuyo y ejecutá solo estas líneas:
-- update public.perfiles set rol = 'admin'
--  where id = (select id from auth.users where email = 'TU_CORREO@ejemplo.com');
