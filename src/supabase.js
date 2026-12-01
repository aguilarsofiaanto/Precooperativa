-- =====================================================================
-- SERVITEC - configuración completa de Supabase (se puede ejecutar más de una vez)
-- Ejecutar TODO junto en SQL Editor > New query > Run.
-- Respeta las tablas y columnas que ya existen: no crea ni borra columnas.
-- No contiene claves ni datos reales.
-- =====================================================================

-- 1) Limpieza: quitar el trigger duplicado de una versión anterior.
--    Dejamos solo on_auth_user_created / handle_new_user, que ya ejecutaste.
drop trigger if exists al_crear_usuario on auth.users;
drop function if exists public.crear_perfil();

-- 2) Función y trigger que crean el perfil (siempre como docente).
--    Es idéntica a la que ya ejecutaste; se repite por si hiciera falta.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, nombre, rol)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nombre', ''), split_part(new.email, '@', 1)),
    'docente'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles para usuarios que ya existían sin perfil
insert into public.perfiles (id, nombre, rol)
select id, coalesce(nullif(raw_user_meta_data->>'nombre', ''), split_part(email, '@', 1)), 'docente'
from auth.users
on conflict (id) do nothing;

-- 3) Valores permitidos (solo afectan a lo que se escriba de ahora en adelante)
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check
  check (rol in ('admin','docente','atencion','tecnico','registro','tesorero'));

alter table public.pedidos drop constraint if exists pedidos_estado_check;
alter table public.pedidos add constraint pedidos_estado_check
  check (estado in ('Pendiente','En reparación','Listo para retirar','Entregado','Cancelado')) not valid;

alter table public.movimientos_repuestos drop constraint if exists movimientos_repuestos_tipo_check;
alter table public.movimientos_repuestos add constraint movimientos_repuestos_tipo_check
  check (tipo in ('Ingreso','Retiro','Devolución')) not valid;

alter table public.movimientos_caja drop constraint if exists movimientos_caja_tipo_check;
alter table public.movimientos_caja add constraint movimientos_caja_tipo_check
  check (tipo in ('Ingreso','Egreso')) not valid;
alter table public.movimientos_caja drop constraint if exists movimientos_caja_monto_check;
alter table public.movimientos_caja add constraint movimientos_caja_monto_check
  check (monto > 0) not valid;

-- 4) Función que devuelve el rol de quien está logueado
create or replace function public.rol_actual()
returns text
language sql stable security definer
set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid()
$$;
revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- 5) Movimiento de repuestos: actualiza el stock y guarda el movimiento en un solo paso
create or replace function public.registrar_movimiento_repuesto(
  p_repuesto bigint, p_tipo text, p_cantidad integer, p_observaciones text default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_actual integer;
  v_delta integer;
begin
  if public.rol_actual() not in ('admin','registro') then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if p_tipo not in ('Ingreso','Retiro','Devolución') then
    raise exception 'tipo_invalido';
  end if;
  if p_cantidad is null or p_cantidad <= 0 then
    raise exception 'cantidad_invalida';
  end if;
  select cantidad into v_actual from public.repuestos where id = p_repuesto for update;
  if not found then
    raise exception 'repuesto_inexistente';
  end if;
  v_delta := case when p_tipo = 'Retiro' then -p_cantidad else p_cantidad end;
  if v_actual + v_delta < 0 then
    raise exception 'stock_insuficiente';
  end if;
  update public.repuestos set cantidad = v_actual + v_delta, updated_at = now() where id = p_repuesto;
  insert into public.movimientos_repuestos (repuesto_id, tipo, cantidad, responsable_id, observaciones)
  values (p_repuesto, p_tipo, p_cantidad, auth.uid(), p_observaciones);
end;
$$;
revoke all on function public.registrar_movimiento_repuesto(bigint, text, integer, text) from public, anon;
grant execute on function public.registrar_movimiento_repuesto(bigint, text, integer, text) to authenticated;

-- 6) Seguridad por fila (RLS): se activa y se reemplazan TODAS las políticas anteriores
alter table public.perfiles               enable row level security;
alter table public.pedidos                enable row level security;
alter table public.fichas_reparacion      enable row level security;
alter table public.repuestos              enable row level security;
alter table public.movimientos_repuestos  enable row level security;
alter table public.movimientos_caja       enable row level security;
alter table public.actas                  enable row level security;

do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('perfiles','pedidos','fichas_reparacion','repuestos',
                        'movimientos_repuestos','movimientos_caja','actas')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- perfiles: cada uno ve el suyo; el equipo ve los nombres; solo el admin cambia roles
create policy perfiles_select on public.perfiles for select to authenticated
  using (id = auth.uid() or public.rol_actual() in ('admin','atencion','tecnico','registro','tesorero'));
create policy perfiles_insert on public.perfiles for insert to authenticated
  with check (public.rol_actual() = 'admin');
create policy perfiles_update on public.perfiles for update to authenticated
  using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');
create policy perfiles_delete on public.perfiles for delete to authenticated
  using (public.rol_actual() = 'admin');

-- pedidos: el docente ve y crea los suyos; el equipo ve todos
create policy pedidos_select on public.pedidos for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro','tesorero') or docente_id = auth.uid());
create policy pedidos_insert on public.pedidos for insert to authenticated
  with check (docente_id = auth.uid() and public.rol_actual() in ('admin','atencion','docente'));
create policy pedidos_update_equipo on public.pedidos for update to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico'))
  with check (public.rol_actual() in ('admin','atencion','tecnico'));
create policy pedidos_update_docente on public.pedidos for update to authenticated
  using (public.rol_actual() = 'docente' and docente_id = auth.uid() and estado = 'Pendiente')
  with check (docente_id = auth.uid() and estado = 'Pendiente');
create policy pedidos_delete on public.pedidos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- fichas_reparacion: las ve el equipo; las carga el técnico
create policy fichas_select on public.fichas_reparacion for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro','tesorero'));
create policy fichas_insert on public.fichas_reparacion for insert to authenticated
  with check (public.rol_actual() in ('admin','tecnico'));
create policy fichas_update on public.fichas_reparacion for update to authenticated
  using (public.rol_actual() in ('admin','tecnico')) with check (public.rol_actual() in ('admin','tecnico'));
create policy fichas_delete on public.fichas_reparacion for delete to authenticated
  using (public.rol_actual() = 'admin');

-- repuestos: los ve el equipo; los crea y modifica Registro
create policy repuestos_select on public.repuestos for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro','tesorero'));
create policy repuestos_insert on public.repuestos for insert to authenticated
  with check (public.rol_actual() in ('admin','registro'));
create policy repuestos_update on public.repuestos for update to authenticated
  using (public.rol_actual() in ('admin','registro')) with check (public.rol_actual() in ('admin','registro'));
create policy repuestos_delete on public.repuestos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- movimientos_repuestos: se crean con la función registrar_movimiento_repuesto
create policy movrep_select on public.movimientos_repuestos for select to authenticated
  using (public.rol_actual() in ('admin','tecnico','registro'));
create policy movrep_insert on public.movimientos_repuestos for insert to authenticated
  with check (public.rol_actual() in ('admin','registro'));
create policy movrep_delete on public.movimientos_repuestos for delete to authenticated
  using (public.rol_actual() = 'admin');

-- movimientos_caja: solo tesorero y admin
create policy caja_select on public.movimientos_caja for select to authenticated
  using (public.rol_actual() in ('admin','tesorero'));
create policy caja_insert on public.movimientos_caja for insert to authenticated
  with check (public.rol_actual() in ('admin','tesorero') and responsable_id = auth.uid());
create policy caja_delete on public.movimientos_caja for delete to authenticated
  using (public.rol_actual() = 'admin');

-- actas: las ve el equipo; las crea Registro
create policy actas_select on public.actas for select to authenticated
  using (public.rol_actual() in ('admin','atencion','tecnico','registro','tesorero'));
create policy actas_insert on public.actas for insert to authenticated
  with check (public.rol_actual() in ('admin','registro') and creado_por = auth.uid());
create policy actas_update on public.actas for update to authenticated
  using (public.rol_actual() in ('admin','registro')) with check (public.rol_actual() in ('admin','registro'));
create policy actas_delete on public.actas for delete to authenticated
  using (public.rol_actual() = 'admin');

-- 7) Primer super usuario (tu cuenta)
update public.perfiles set rol = 'admin'
where id = (select id from auth.users where email = 'aguilarsofiaanto@gmail.com');
  
