import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Circle, MapPin } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { cn } from '@/lib/utils';
import { JOURNEY_STAGES, getStageIndex, getStageProgress } from '@/lib/journey-stages';
import { empresaDeLaSesion } from '@/lib/db/empresa-propia';

export const metadata = { title: 'Incorporación' };

/**
 * Seguimiento de un candidato para la empresa cliente: todas las etapas, cuál
 * está en curso y cuándo se alcanzó cada una. Nada de documentos ni pagos.
 */
export default async function IncorporacionDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sesion = await empresaDeLaSesion();
  if (!sesion) redirect('/login');
  if (sesion.esEquipo) redirect(`/admin/expedientes/${id}`);
  if (!sesion.empresa) notFound();

  const supabase = await createClient();
  // La política de la 0024 solo devuelve el expediente si es de esta empresa.
  const { data: journey } = await supabase
    .from('candidate_journey')
    .select('id, candidate_id, company_id, position, destination_city, current_stage, stage_updated_at, outcome, start_date')
    .eq('id', id)
    .maybeSingle();
  if (!journey || journey.company_id !== sesion.empresa.id) notFound();

  const [{ data: historial }, nombre] = await Promise.all([
    supabase.from('journey_stage_history').select('stage, created_at').eq('journey_id', id).order('created_at'),
    (async () => {
      const admin = createAdminClient();
      if (!admin) return 'Candidato';
      const { data } = await admin.from('candidates').select('full_name').eq('id', journey.candidate_id).maybeSingle();
      return data?.full_name ?? 'Candidato';
    })(),
  ]);

  const fechaDe = new Map<string, string>();
  for (const h of historial ?? []) if (!fechaDe.has(h.stage)) fechaDe.set(h.stage, h.created_at);

  const actual = getStageIndex(journey.current_stage);
  const pct = getStageProgress(journey.current_stage);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/admin/incorporaciones"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Mis incorporaciones
      </Link>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{nombre}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {journey.position ?? 'Puesto sin indicar'}
          {journey.destination_city && (
            <span className="inline-flex items-center gap-0.5">
              <MapPin className="h-3.5 w-3.5" /> {journey.destination_city}
            </span>
          )}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-sm font-bold text-primary">{pct} %</span>
        </div>
        {journey.outcome !== 'en_curso' && (
          <p className="mt-3 text-sm font-medium text-foreground">
            {journey.outcome === 'incorporado' ? 'Proceso completado: incorporado.' : 'Este proceso está cerrado.'}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-muted-foreground">Etapas</h2>
        <ol className="space-y-3">
          {JOURNEY_STAGES.map((s, i) => {
            const hecha = i < actual || (i === actual && journey.outcome === 'incorporado');
            const enCurso = i === actual && journey.outcome === 'en_curso';
            const fecha = fechaDe.get(s.key);
            return (
              <li key={s.key} className="flex items-start gap-3">
                {hecha ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                ) : (
                  <Circle className={cn('mt-0.5 h-5 w-5 shrink-0', enCurso ? 'text-primary' : 'text-muted-foreground/40')} />
                )}
                <div className="min-w-0">
                  <p
                    className={cn(
                      'text-sm',
                      enCurso ? 'font-semibold text-primary' : hecha ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {s.number}. {s.short}
                    {enCurso && ' · en curso'}
                  </p>
                  {fecha && (hecha || enCurso) && (
                    <p className="text-xs text-muted-foreground">{new Date(fecha).toLocaleDateString('es-ES')}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
