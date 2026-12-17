import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, MapPin, UserCheck, Workflow } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { JOURNEY_STAGES, getStageProgress } from '@/lib/journey-stages';
import { empresaDeLaSesion } from '@/lib/db/empresa-propia';

export const metadata = { title: 'Mis incorporaciones' };

/**
 * Lo que ve la empresa cliente de sus candidatos.
 *
 * - Incorporaciones: los candidatos ya seleccionados y su proceso migratorio,
 *   etapa a etapa. Sin documentos ni pagos: eso es trabajo interno de Talnet.
 * - Procesos de selección: en qué etapa está cada candidato propuesto. Solo
 *   nombre y puesto, nunca datos de contacto.
 */
export default async function IncorporacionesPage() {
  const sesion = await empresaDeLaSesion();
  if (!sesion) redirect('/login?redirectTo=/admin/incorporaciones');
  // El equipo tiene su propia vista completa en Expedientes.
  if (sesion.esEquipo && !sesion.empresa) redirect('/admin/expedientes');
  if (!sesion.empresa) redirect('/admin/perfil-empresa');

  const supabase = await createClient();
  const [{ data: expedientes }, { data: procesos }] = await Promise.all([
    supabase
      .from('candidate_journey')
      .select('id, candidate_id, position, destination_city, current_stage, stage_updated_at, outcome')
      .eq('company_id', sesion.empresa.id)
      .order('stage_updated_at', { ascending: false }),
    supabase
      .from('selection_processes')
      .select('id, candidate_id, stage_def_id, updated_at, job:jobs(title)')
      .eq('company_id', sesion.empresa.id)
      .order('updated_at', { ascending: false }),
  ]);

  // Nombres de los candidatos. Con la clave de servicio porque no todos los
  // perfiles son públicos; solo de los ids que la consulta anterior ya ha
  // devuelto bajo las políticas de la empresa.
  const ids = Array.from(
    new Set([...(expedientes ?? []).map((e) => e.candidate_id), ...(procesos ?? []).map((p) => p.candidate_id)])
  );
  const nombres = new Map<string, { nombre: string; puesto: string | null }>();
  const admin = createAdminClient();
  if (admin && ids.length > 0) {
    const { data } = await admin.from('candidates').select('id, full_name, headline, current_role').in('id', ids);
    for (const c of data ?? []) {
      nombres.set(c.id, { nombre: c.full_name ?? 'Candidato', puesto: c.headline ?? c.current_role ?? null });
    }
  }

  const etapasIds = Array.from(new Set((procesos ?? []).map((p) => p.stage_def_id).filter(Boolean))) as string[];
  const { data: etapas } = etapasIds.length
    ? await supabase.from('process_stage_defs').select('id, name').in('id', etapasIds)
    : { data: [] as Array<{ id: string; name: string }> };
  const nombreEtapa = new Map((etapas ?? []).map((e) => [e.id, e.name]));

  // En selección, nombre y primera inicial del apellido: suficiente para
  // reconocerlo en una entrevista, sin dar pie a buscarlo por fuera.
  const corto = (n: string) => {
    const partes = n.trim().split(/\s+/);
    return partes.length > 1 ? `${partes[0]} ${partes[1][0]}.` : partes[0];
  };

  const enCurso = (expedientes ?? []).filter((e) => e.outcome === 'en_curso');
  const terminados = (expedientes ?? []).filter((e) => e.outcome !== 'en_curso');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Mis incorporaciones</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          El avance de cada candidato seleccionado para {sesion.empresa.name}. Recibirás un aviso cada vez que alguno
          pase de etapa.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <UserCheck className="h-4 w-4" /> En proceso de incorporación ({enCurso.length})
        </h2>
        {enCurso.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="Ningún candidato en incorporación"
            description="Cuando seleccionemos candidatos para tu empresa, verás aquí su avance."
          />
        ) : (
          <ul className="space-y-2">
            {enCurso.map((e) => {
              const etapa = JOURNEY_STAGES.find((s) => s.key === e.current_stage);
              const pct = getStageProgress(e.current_stage);
              return (
                <li key={e.id}>
                  <Link
                    href={`/admin/incorporaciones/${e.id}`}
                    className="block rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {nombres.get(e.candidate_id)?.nombre ?? 'Candidato'}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          {e.position ?? 'Puesto sin indicar'}
                          {e.destination_city && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-3 w-3" /> {e.destination_city}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={pct >= 50 ? 'success' : 'soft'}>
                          {etapa?.number}. {etapa?.short}
                        </Badge>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full', pct === 100 ? 'bg-success' : 'bg-primary')}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-foreground">{pct} %</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Último avance: {new Date(e.stage_updated_at).toLocaleDateString('es-ES')}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {(procesos ?? []).length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            <Workflow className="h-4 w-4" /> En selección ({(procesos ?? []).length})
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {(procesos ?? []).map((p) => {
              const job = (Array.isArray(p.job) ? p.job[0] : p.job) as { title: string } | null;
              const c = nombres.get(p.candidate_id);
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{c ? corto(c.nombre) : 'Candidato'}</p>
                    <p className="truncate text-xs text-muted-foreground">{job?.title ?? c?.puesto ?? '—'}</p>
                  </div>
                  <Badge variant="soft">{(p.stage_def_id && nombreEtapa.get(p.stage_def_id)) || 'En proceso'}</Badge>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {terminados.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Finalizados ({terminados.length})
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {terminados.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {nombres.get(e.candidate_id)?.nombre ?? 'Candidato'}
                  </p>
                  <p className="text-xs text-muted-foreground">{e.position ?? '—'}</p>
                </div>
                <Badge variant={e.outcome === 'incorporado' ? 'success' : 'soft'}>
                  {e.outcome === 'incorporado' ? 'Incorporado' : 'Cerrado'}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
