-- ============================================================
-- Migración 0024: ajustes de Operaciones pedidos por Talnet (dic-2026)
-- ============================================================
-- Documento «Primer detalle de ajustes – Plataforma Talnet». Todo es aditivo:
-- no se borra ni se cambia ningún dato existente salvo las candidaturas que
-- se retiran por conformidad (punto 5), y esas guardan su estado anterior.
--
--  1. Expediente ↔ empresa cliente, y aviso a la empresa al cambiar de etapa.
--  2. Documentos del expediente por tipo (archivo real, almacenamiento privado).
--  3. Facturación por empresa: servicios, avance, facturas y documentos.
--  4. Moderación: bloqueo de perfiles y detección de duplicados.
--  5. Conformidad: un candidato con expediente abierto no se inscribe en más
--     ofertas, y sus otras candidaturas se retiran.
--  6. Candidaturas propuestas por el equipo a otra oferta.
--  7. Consultas: mercado, spam y nota interna.
--  8. Procesos de selección con etapas editables y evaluaciones.
--  9. Registro de actividad de cada usuario.

-- ------------------------------------------------------------
-- 1. Expediente ↔ empresa cliente
-- ------------------------------------------------------------
alter table public.candidate_journey
  add column if not exists company_id uuid references public.companies(id) on delete set null;

create index if not exists candidate_journey_company_idx on public.candidate_journey (company_id);

-- La empresa lee sus propios expedientes (lo que se le enseña lo decide la
-- pantalla: etapa y avance, nunca documentos ni pagos).
drop policy if exists "Company reads own journeys" on public.candidate_journey;
create policy "Company reads own journeys" on public.candidate_journey
  for select using (
    exists (select 1 from public.companies c
            where c.id = candidate_journey.company_id and c.owner_id = auth.uid())
  );

drop policy if exists "Company reads own stage history" on public.journey_stage_history;
create policy "Company reads own stage history" on public.journey_stage_history
  for select using (
    exists (select 1 from public.candidate_journey cj
            join public.companies c on c.id = cj.company_id
            where cj.id = journey_stage_history.journey_id and c.owner_id = auth.uid())
  );

-- Trigger de cambio de etapa: mismas reglas que en la 0013, con las dos etapas
-- nuevas y un aviso también a la empresa cliente si el expediente la tiene.
create or replace function public.tg_journey_stage_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_profile_id uuid;
  v_owner_id uuid;
  v_name text;
  v_stage_label text;
  v_stage_short text;
begin
  if old.current_stage is distinct from new.current_stage then
    insert into journey_stage_history (journey_id, stage, changed_by)
    values (new.id, new.current_stage, auth.uid());

    new.stage_updated_at := now();

    v_stage_label := case new.current_stage::text
      when 'seleccionado' then '¡Felicitaciones! Has sido seleccionado'
      when 'inicio_proceso' then 'Inicio del proceso migratorio'
      when 'expediente_presentado' then 'Expediente presentado'
      when 'notificado' then 'Comprobante de Extranjería entregado'
      when 'revision_administrativa' then 'Revisión administrativa'
      when 'evaluacion_expediente' then 'Evaluación del expediente'
      when 'coordinacion_incorporacion' then 'Coordinación de incorporación'
      when 'esperando_resolucion' then 'Esperando resolución oficial'
      when 'detalles_migratorios_finales' then 'Detalles migratorios finales'
      when 'resolucion_favorable' then 'Resolución favorable'
      when 'gestion_consular' then 'Gestión consular'
      when 'preparando_viaje' then 'Preparando tu viaje'
      when 'bienvenido' then '¡Bienvenido a España!'
      else new.current_stage::text
    end;

    v_stage_short := case new.current_stage::text
      when 'seleccionado' then 'Seleccionado'
      when 'inicio_proceso' then 'Inicio del proceso'
      when 'expediente_presentado' then 'Expediente presentado'
      when 'notificado' then 'Notificado'
      when 'revision_administrativa' then 'Revisión administrativa'
      when 'evaluacion_expediente' then 'Evaluación del expediente'
      when 'coordinacion_incorporacion' then 'Coordinación de incorporación'
      when 'esperando_resolucion' then 'Esperando resolución'
      when 'detalles_migratorios_finales' then 'Detalles migratorios finales'
      when 'resolucion_favorable' then 'Resolución favorable'
      when 'gestion_consular' then 'Gestión consular'
      when 'preparando_viaje' then 'Preparando el viaje'
      when 'bienvenido' then 'Llegada a España'
      else new.current_stage::text
    end;

    select c.profile_id, coalesce(nullif(trim(c.full_name), ''), 'Un candidato')
      into v_profile_id, v_name
    from candidates c where c.id = new.candidate_id;

    -- Al candidato, si tiene cuenta (los importados no).
    if v_profile_id is not null then
      insert into notifications (user_id, type, payload)
      values (v_profile_id, 'process_stage_changed',
        jsonb_build_object('message', v_stage_label, 'stage', new.current_stage::text, 'journey_id', new.id));
    end if;

    -- A la empresa cliente, si el expediente está enlazado a una.
    if new.company_id is not null then
      select owner_id into v_owner_id from companies where id = new.company_id;
      if v_owner_id is not null then
        insert into notifications (user_id, type, payload)
        values (v_owner_id, 'process_stage_changed',
          jsonb_build_object(
            'message', v_name || ' ha pasado a «' || v_stage_short || '»',
            'stage', new.current_stage::text,
            'journey_id', new.id,
            'link', '/admin/incorporaciones/' || new.id));
      end if;
    end if;
  end if;

  return new;
end$$;

-- ------------------------------------------------------------
-- 2. Documentos del expediente
-- ------------------------------------------------------------
create table if not exists public.expediente_documents (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.candidate_journey(id) on delete cascade,
  doc_type text not null check (doc_type in (
    'dni', 'fotografia', 'cv', 'legajo', 'cul', 'certificado_trabajo',
    'antecedentes_penales', 'antecedentes_policiales', 'antecedentes_judiciales',
    'contrato', 'carta_oferta', 'acuerdo_migratorio', 'otro'
  )),
  file_path text not null,          -- ruta dentro del bucket privado «expedientes»
  file_name text not null,
  file_type text,
  file_size integer,
  notes text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists expediente_documents_journey_idx on public.expediente_documents (journey_id, doc_type);

alter table public.expediente_documents enable row level security;
drop policy if exists "Admin manages expediente documents" on public.expediente_documents;
create policy "Admin manages expediente documents" on public.expediente_documents
  for all using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- Buckets privados: documentos del expediente y documentos de la empresa.
-- Nadie los lee directamente; el equipo sube y descarga con enlaces firmados.
insert into storage.buckets (id, name, public)
values ('expedientes', 'expedientes', false), ('empresas', 'empresas', false)
on conflict (id) do nothing;

drop policy if exists "Equipo gestiona documentos privados" on storage.objects;
create policy "Equipo gestiona documentos privados" on storage.objects
  for all
  using (bucket_id in ('expedientes', 'empresas') and public.auth_role() = 'admin')
  with check (bucket_id in ('expedientes', 'empresas') and public.auth_role() = 'admin');

-- ------------------------------------------------------------
-- 3. Facturación por empresa
-- ------------------------------------------------------------
create table if not exists public.company_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  concept text not null,
  description text,
  amount numeric(12,2) not null default 0,
  currency text not null default 'EUR',
  progress_pct integer not null default 0 check (progress_pct between 0 and 100),
  status text not null default 'activo' check (status in ('activo', 'completado', 'cancelado')),
  started_at date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.company_invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.company_services(id) on delete set null,
  number text,
  concept text not null,
  issue_date date not null default current_date,
  due_date date,
  amount numeric(12,2) not null,
  currency text not null default 'EUR',
  status text not null default 'pendiente' check (status in ('pendiente', 'pagada', 'anulada')),
  paid_at date,
  file_path text,                   -- ruta en el bucket privado «empresas»
  file_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.company_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.company_services(id) on delete set null,
  doc_type text not null default 'otro' check (doc_type in ('contrato', 'acuerdo', 'propuesta', 'otro')),
  title text not null,
  file_path text not null,
  file_name text not null,
  file_type text,
  file_size integer,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists company_services_company_idx on public.company_services (company_id);
create index if not exists company_invoices_company_idx on public.company_invoices (company_id, issue_date desc);
create index if not exists company_documents_company_idx on public.company_documents (company_id);

alter table public.company_services enable row level security;
alter table public.company_invoices enable row level security;
alter table public.company_documents enable row level security;

do $$
declare t text;
begin
  foreach t in array array['company_services', 'company_invoices', 'company_documents'] loop
    execute format('drop policy if exists "Admin manages %1$s" on public.%1$I', t);
    execute format('create policy "Admin manages %1$s" on public.%1$I for all using (public.auth_role() = ''admin'') with check (public.auth_role() = ''admin'')', t);
    execute format('drop policy if exists "Company reads own %1$s" on public.%1$I', t);
    execute format('create policy "Company reads own %1$s" on public.%1$I for select using (exists (select 1 from public.companies c where c.id = %1$I.company_id and c.owner_id = auth.uid()))', t);
  end loop;
end$$;

-- ------------------------------------------------------------
-- 4. Moderación: bloqueo y duplicados
-- ------------------------------------------------------------
alter table public.candidates
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_reason text,
  add column if not exists blocked_by uuid references public.profiles(id) on delete set null;

-- Grupos de candidatos que parecen la misma persona: mismo documento, mismo
-- correo, mismo teléfono (últimos 9 dígitos) o mismo nombre completo.
-- Solo responde al equipo.
create or replace function public.posibles_duplicados()
returns table (motivo text, valor text, candidatos uuid[])
language sql stable security definer set search_path = public as $$
  with base as (
    select id,
      nullif(regexp_replace(upper(coalesce(document_number, '')), '[^A-Z0-9]', '', 'g'), '') as doc,
      nullif(lower(trim(coalesce(email, ''))), '') as mail,
      nullif(right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9), '') as tel,
      nullif(regexp_replace(lower(translate(trim(coalesce(full_name, '')),
        'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑáàäâéèëêíìïîóòöôúùüûñ',
        'AAAAEEEEIIIIOOOOUUUUNaaaaeeeeiiiioooouuuun')), '\s+', ' ', 'g'), '') as nombre
    from candidates
  )
  select * from (
    select 'documento'::text, doc, array_agg(id) from base where length(doc) >= 5 group by doc having count(*) > 1
    union all
    select 'correo', mail, array_agg(id) from base where mail is not null group by mail having count(*) > 1
    union all
    select 'teléfono', tel, array_agg(id) from base where length(tel) >= 8 group by tel having count(*) > 1
    union all
    select 'nombre', nombre, array_agg(id) from base where nombre like '% %' group by nombre having count(*) > 1
  ) g
  where public.auth_role() = 'admin';
$$;

revoke all on function public.posibles_duplicados() from public, anon;
grant execute on function public.posibles_duplicados() to authenticated;

-- ------------------------------------------------------------
-- 5. Conformidad y bloqueo al inscribirse
-- ------------------------------------------------------------
alter table public.applications
  add column if not exists previous_status public.application_status,
  add column if not exists withdrawn_at timestamptz,
  add column if not exists proposed_by uuid references public.profiles(id) on delete set null;

-- El equipo ve y gestiona todas las candidaturas, no solo las de las ofertas
-- de su propia empresa: es quien lleva la selección de todos los clientes.
drop policy if exists "Admin manages applications" on public.applications;
create policy "Admin manages applications" on public.applications
  for all using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- No se admiten candidaturas nuevas de un perfil bloqueado ni de un candidato
-- con un expediente en curso (ya tiene conformidad en un proceso).
create or replace function public.tg_applications_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from candidates where id = new.candidate_id and blocked_at is not null) then
    raise exception 'perfil_bloqueado' using hint = 'Este perfil está bloqueado por el equipo.';
  end if;
  if exists (select 1 from candidate_journey where candidate_id = new.candidate_id and outcome = 'en_curso') then
    raise exception 'candidato_con_conformidad' using hint = 'El candidato ya tiene un proceso migratorio en curso.';
  end if;
  return new;
end$$;

drop trigger if exists applications_guard on public.applications;
create trigger applications_guard before insert on public.applications
for each row execute function public.tg_applications_guard();

-- Al abrir un expediente, sus otras candidaturas abiertas se retiran.
create or replace function public.tg_journey_withdraw_applications()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update applications
     set previous_status = status, status = 'withdrawn', withdrawn_at = now()
   where candidate_id = new.candidate_id
     and status in ('submitted', 'reviewing', 'shortlisted');
  return new;
end$$;

drop trigger if exists journey_withdraw_applications on public.candidate_journey;
create trigger journey_withdraw_applications after insert on public.candidate_journey
for each row execute function public.tg_journey_withdraw_applications();

-- Los expedientes que ya están en curso: misma regla (hoy afecta a 1 candidatura).
update public.applications a
   set previous_status = a.status, status = 'withdrawn', withdrawn_at = now()
 where a.status in ('submitted', 'reviewing', 'shortlisted')
   and exists (select 1 from public.candidate_journey j
               where j.candidate_id = a.candidate_id and j.outcome = 'en_curso');

-- ------------------------------------------------------------
-- 7. Consultas
-- ------------------------------------------------------------
alter table public.contact_requests
  add column if not exists market text check (market in ('es', 'pe')),
  add column if not exists is_spam boolean not null default false,
  add column if not exists notes text;

-- ------------------------------------------------------------
-- 8. Procesos: etapas editables y evaluaciones
-- ------------------------------------------------------------
-- Etapas compartidas por todo el equipo (company_id nulo) más las que añade
-- un cliente concreto. base_stage guarda a qué etapa clásica equivale cada
-- una, para que la exportación y lo que ya leía `stage` sigan funcionando.
create table if not exists public.process_stage_defs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  name text not null,
  color text not null default 'zinc',
  position integer not null default 0,
  base_stage public.process_stage not null default 'interview',
  created_at timestamptz not null default now()
);

insert into public.process_stage_defs (name, color, position, base_stage)
select * from (values
  ('Nuevo', 'zinc', 0, 'new'::public.process_stage),
  ('Contactado', 'blue', 10, 'contacted'),
  ('Entrevista', 'violet', 20, 'interview'),
  ('Oferta', 'amber', 30, 'offer'),
  ('Contratado', 'green', 40, 'hired'),
  ('Descartado', 'red', 50, 'rejected')
) v(name, color, position, base_stage)
where not exists (select 1 from public.process_stage_defs where company_id is null);

alter table public.selection_processes
  add column if not exists stage_def_id uuid references public.process_stage_defs(id) on delete set null;

update public.selection_processes sp
   set stage_def_id = d.id
  from public.process_stage_defs d
 where sp.stage_def_id is null and d.company_id is null and d.base_stage = sp.stage;

create table if not exists public.process_evaluations (
  id uuid primary key default gen_random_uuid(),
  process_id uuid not null references public.selection_processes(id) on delete cascade,
  title text not null,
  score numeric(5,2),
  notes text,
  file_path text,                   -- ruta en el bucket privado «expedientes»
  file_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists process_evaluations_process_idx on public.process_evaluations (process_id);

alter table public.process_stage_defs enable row level security;
alter table public.process_evaluations enable row level security;

drop policy if exists "Admin manages stage defs" on public.process_stage_defs;
create policy "Admin manages stage defs" on public.process_stage_defs
  for all using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');
drop policy if exists "Company reads stage defs" on public.process_stage_defs;
create policy "Company reads stage defs" on public.process_stage_defs
  for select using (
    company_id is null or exists (select 1 from public.companies c where c.id = process_stage_defs.company_id and c.owner_id = auth.uid())
  );

drop policy if exists "Admin manages evaluations" on public.process_evaluations;
create policy "Admin manages evaluations" on public.process_evaluations
  for all using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- El equipo trabaja todos los procesos, no solo los que creó cada uno.
drop policy if exists "Admin manages all processes" on public.selection_processes;
create policy "Admin manages all processes" on public.selection_processes
  for all using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');
drop policy if exists "Company reads own processes" on public.selection_processes;
create policy "Company reads own processes" on public.selection_processes
  for select using (
    exists (select 1 from public.companies c where c.id = selection_processes.company_id and c.owner_id = auth.uid())
  );

-- Aviso a la empresa cuando un candidato de su proceso cambia de etapa.
create or replace function public.tg_process_stage_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_stage text;
  v_job text;
begin
  if new.company_id is null or new.stage_def_id is not distinct from old.stage_def_id then
    return new;
  end if;
  select owner_id into v_owner from companies where id = new.company_id;
  select name into v_stage from process_stage_defs where id = new.stage_def_id;
  select title into v_job from jobs where id = new.job_id;
  if v_owner is not null and v_stage is not null then
    insert into notifications (user_id, type, payload)
    values (v_owner, 'process_stage_changed', jsonb_build_object(
      'message', 'Un candidato' || coalesce(' de «' || v_job || '»', '') || ' ha pasado a «' || v_stage || '»',
      'process_id', new.id,
      'link', '/admin/incorporaciones'));
  end if;
  return new;
end$$;

drop trigger if exists process_stage_notify on public.selection_processes;
create trigger process_stage_notify after update on public.selection_processes
for each row execute function public.tg_process_stage_notify();

-- La empresa del proceso sale de su oferta (hasta ahora nadie la rellenaba)
-- y las dos columnas de etapa van siempre a la par: el código antiguo mueve
-- `stage` y el tablero nuevo mueve `stage_def_id`.
create or replace function public.tg_process_coherencia()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.company_id is null and new.job_id is not null then
    select company_id into new.company_id from jobs where id = new.job_id;
  end if;
  if tg_op = 'INSERT' or new.stage_def_id is distinct from old.stage_def_id then
    if new.stage_def_id is not null then
      select base_stage into new.stage from process_stage_defs where id = new.stage_def_id;
    end if;
  end if;
  if new.stage_def_id is null
     or (tg_op = 'UPDATE' and new.stage is distinct from old.stage and new.stage_def_id is not distinct from old.stage_def_id) then
    select id into new.stage_def_id from process_stage_defs
     where company_id is null and base_stage = new.stage
     order by position limit 1;
  end if;
  return new;
end$$;

drop trigger if exists process_coherencia on public.selection_processes;
create trigger process_coherencia before insert or update on public.selection_processes
for each row execute function public.tg_process_coherencia();

update public.selection_processes sp
   set company_id = j.company_id
  from public.jobs j
 where sp.company_id is null and sp.job_id = j.id;

-- ------------------------------------------------------------
-- 9. Registro de actividad
-- ------------------------------------------------------------
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,             -- insert | update | delete
  entity text not null,             -- tabla
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists activity_log_actor_idx on public.activity_log (actor_id, created_at desc);
create index if not exists activity_log_created_idx on public.activity_log (created_at desc);

alter table public.activity_log enable row level security;
drop policy if exists "Admin reads activity" on public.activity_log;
create policy "Admin reads activity" on public.activity_log
  for select using (public.auth_role() = 'admin');

-- Apunta quién hizo qué. Solo acciones de personas (con sesión); lo que hacen
-- las tareas programadas no se apunta. En un UPDATE, TG_ARGV[0] es el campo
-- que interesa y se guarda su valor antes y después. Nunca guarda contenido
-- de mensajes ni datos personales: solo identificadores y estados.
create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_meta jsonb := '{}'::jsonb;
  v_field text := case when tg_nargs > 0 then tg_argv[0] else null end;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and v_field is not null then
    if (to_jsonb(old) -> v_field) is not distinct from (to_jsonb(new) -> v_field) then
      return new;
    end if;
    v_meta := jsonb_build_object('campo', v_field, 'antes', to_jsonb(old) ->> v_field, 'despues', to_jsonb(new) ->> v_field);
  end if;
  -- Contexto útil para leer el registro sin abrir cada fila.
  v_meta := v_meta || jsonb_strip_nulls(jsonb_build_object(
    'candidate_id', v_row ->> 'candidate_id',
    'job_id', v_row ->> 'job_id',
    'journey_id', v_row ->> 'journey_id',
    'company_id', v_row ->> 'company_id',
    'doc_type', v_row ->> 'doc_type',
    'status', case when tg_op <> 'UPDATE' then v_row ->> 'status' end
  ));
  insert into activity_log (actor_id, action, entity, entity_id, meta)
  values (auth.uid(), lower(tg_op), tg_table_name, nullif(v_row ->> 'id', '')::uuid, v_meta);
  return coalesce(new, old);
end$$;

do $$
declare
  r record;
begin
  for r in select * from (values
    -- tabla, evento, campo vigilado en UPDATE (o nulo)
    ('applications', 'insert', null),
    ('applications', 'update', 'status'),
    ('candidate_journey', 'insert', null),
    ('candidate_journey', 'update', 'current_stage'),
    ('candidate_journey', 'update', 'outcome'),
    ('expediente_documents', 'insert', null),
    ('expediente_documents', 'delete', null),
    ('expediente_payments', 'insert', null),
    ('expediente_payments', 'update', 'status'),
    ('expediente_observations', 'insert', null),
    ('selection_processes', 'insert', null),
    ('selection_processes', 'update', 'stage_def_id'),
    ('process_evaluations', 'insert', null),
    ('jobs', 'insert', null),
    ('jobs', 'update', 'status'),
    ('candidate_notes', 'insert', null),
    ('favorites', 'insert', null),
    ('favorites', 'delete', null),
    ('saved_searches', 'insert', null),
    ('saved_searches', 'delete', null),
    ('messages', 'insert', null),
    ('contact_requests', 'update', 'handled'),
    ('candidates', 'update', 'blocked_at'),
    ('company_services', 'insert', null),
    ('company_services', 'update', 'progress_pct'),
    ('company_invoices', 'insert', null),
    ('company_invoices', 'update', 'status'),
    ('company_documents', 'insert', null)
  ) t(tabla, evento, campo)
  loop
    execute format('drop trigger if exists %I on public.%I',
      'log_' || r.evento || coalesce('_' || r.campo, ''), r.tabla);
    execute format('create trigger %I after %s on public.%I for each row execute function public.log_activity(%s)',
      'log_' || r.evento || coalesce('_' || r.campo, ''), r.evento, r.tabla,
      coalesce(quote_literal(r.campo), ''));
  end loop;
end$$;
