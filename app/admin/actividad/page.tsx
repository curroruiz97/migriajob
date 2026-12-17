import Link from 'next/link';
import { Activity } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Actividad' };

/**
 * Registro de lo que hace cada usuario en la plataforma (ajustes de Talnet,
 * punto 12). Lo rellenan los disparadores de la migración 0024: candidaturas,
 * expedientes, pagos, documentos, procesos, ofertas, notas, favoritos,
 * búsquedas guardadas, mensajes, consultas, bloqueos y facturación.
 */

const ENTIDAD: Record<string, string> = {
  applications: 'Candidatura',
  candidate_journey: 'Expediente',
  expediente_documents: 'Documento del expediente',
  expediente_payments: 'Pago',
  expediente_observations: 'Observación',
  selection_processes: 'Proceso de selección',
  process_evaluations: 'Evaluación',
  jobs: 'Oferta',
  candidate_notes: 'Nota',
  favorites: 'Favorito',
  saved_searches: 'Búsqueda guardada',
  messages: 'Mensaje',
  contact_requests: 'Consulta',
  candidates: 'Perfil de candidato',
  company_services: 'Servicio',
  company_invoices: 'Factura',
  company_documents: 'Documento de empresa',
};

const ACCION: Record<string, string> = {
  insert: 'crea',
  update: 'cambia',
  delete: 'borra',
};

/** Enlace a la pantalla donde se ve lo que se ha tocado, cuando la hay. */
function enlace(entidad: string, id: string | null, meta: Record<string, unknown> | null): string | null {
  if (!id) return null;
  const journey = meta && typeof meta.journey_id === 'string' ? meta.journey_id : null;
  switch (entidad) {
    case 'applications':
      return `/admin/solicitudes/${id}`;
    case 'candidate_journey':
      return `/admin/expedientes/${id}`;
    case 'expediente_documents':
    case 'expediente_payments':
    case 'expediente_observations':
      return journey ? `/admin/expedientes/${journey}` : null;
    case 'contact_requests':
      return `/admin/consultas/${id}`;
    case 'jobs':
      return `/admin/ofertas/${id}`;
    default:
      return null;
  }
}

export default async function ActividadPage({
  searchParams,
}: {
  searchParams: Promise<{ usuario?: string; entidad?: string }>;
}) {
  const { usuario, entidad } = await searchParams;
  const supabase = await createClient();

  let q = supabase
    .from('activity_log')
    .select('id, actor_id, action, entity, entity_id, meta, created_at')
    .order('created_at', { ascending: false })
    .limit(300);
  if (usuario) q = q.eq('actor_id', usuario);
  if (entidad) q = q.eq('entity', entidad);
  const { data: registros } = await q;

  const ids = Array.from(new Set((registros ?? []).map((r) => r.actor_id).filter(Boolean))) as string[];
  const { data: perfiles } = ids.length
    ? await supabase.from('profiles').select('id, full_name, role').in('id', ids)
    : { data: [] as Array<{ id: string; full_name: string | null; role: string }> };
  const quien = new Map((perfiles ?? []).map((p) => [p.id, p]));

  const { data: equipo } = await supabase.from('profiles').select('id, full_name').eq('role', 'admin').order('full_name');

  const filtro = (cambio: { usuario?: string; entidad?: string }) => {
    const p = new URLSearchParams();
    const todo = { usuario, entidad, ...cambio };
    for (const [k, v] of Object.entries(todo)) if (v) p.set(k, v);
    const qs = p.toString();
    return `/admin/actividad${qs ? `?${qs}` : ''}`;
  };
  const chip = (activa: boolean) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium',
      activa ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70'
    );
  const ROL: Record<string, string> = { admin: 'Equipo', employer: 'Empresa', candidate: 'Candidato' };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Actividad</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Qué ha hecho cada usuario y cuándo. Pulsa un nombre para ver solo lo suyo.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={filtro({ usuario: undefined })} className={chip(!usuario)}>
          Todos
        </Link>
        {(equipo ?? []).map((p) => (
          <Link key={p.id} href={filtro({ usuario: p.id })} className={chip(usuario === p.id)}>
            {p.full_name || 'Sin nombre'}
          </Link>
        ))}
        {usuario && !(equipo ?? []).some((p) => p.id === usuario) && (
          <span className={chip(true)}>{quien.get(usuario)?.full_name ?? 'Usuario'}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={filtro({ entidad: undefined })} className={chip(!entidad)}>
          Todo
        </Link>
        {Object.entries(ENTIDAD).map(([k, l]) => (
          <Link key={k} href={filtro({ entidad: k })} className={chip(entidad === k)}>
            {l}
          </Link>
        ))}
      </div>

      {(registros ?? []).length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Sin actividad"
          description="Se empieza a registrar desde que se aplica la migración 0024."
        />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {(registros ?? []).map((r) => {
            const p = r.actor_id ? quien.get(r.actor_id) : null;
            const meta = (r.meta ?? null) as Record<string, unknown> | null;
            const href = enlace(r.entity, r.entity_id, meta);
            const campo = meta && typeof meta.campo === 'string' ? meta.campo : null;
            const valor = meta && meta.despues != null ? String(meta.despues) : null;
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                <span className="w-32 shrink-0 text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
                {r.actor_id ? (
                  <Link href={filtro({ usuario: r.actor_id })} className="font-medium text-foreground hover:underline">
                    {p?.full_name || 'Usuario'}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Sistema</span>
                )}
                {p?.role && <span className="text-[11px] text-muted-foreground">({ROL[p.role] ?? p.role})</span>}
                <span className="text-muted-foreground">
                  {ACCION[r.action] ?? r.action} {(ENTIDAD[r.entity] ?? r.entity).toLowerCase()}
                  {campo && valor ? ` → ${valor}` : ''}
                </span>
                {href && (
                  <Link href={href} className="ml-auto text-xs font-medium text-primary hover:underline">
                    Ver
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
