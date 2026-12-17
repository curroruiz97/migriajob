import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  MapPin,
  Wallet,
  Calendar,
  User,
  Mail,
  Phone,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { JOURNEY_STAGES, getStageIndex, getStageProgress } from '@/lib/journey-stages';
import { StageManager } from './stage-manager';
import { PaymentsPanel } from './payments-panel';
import { ObservationsPanel } from './observations-panel';
import { DesenlacePanel } from './desenlace-panel';
import { DocumentosPanel } from './documentos-panel';
import { EditarCandidatoButton, EditarOfertaButton } from './datos-editor';
import { firmarRutas } from '@/lib/storage/privado';
import { MessageCircle } from 'lucide-react';

export const metadata = { title: 'Detalle expediente' };

export default async function ExpedienteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role !== 'admin') redirect('/admin');

  // Fetch journey
  const { data: journey } = await supabase
    .from('candidate_journey')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!journey) notFound();

  // Fetch candidate info
  const { data: candidate } = await supabase
    .from('candidates')
    .select('full_name, email, phone, slug, avatar_url, location_country, country_of_origin, document_type, document_number, date_of_birth')
    .eq('id', journey.candidate_id)
    .maybeSingle();

  // Fetch stage history
  const { data: stageHistory } = await supabase
    .from('journey_stage_history')
    .select('*')
    .eq('journey_id', id)
    .order('created_at', { ascending: false });

  // Fetch payments
  const { data: payments } = await supabase
    .from('expediente_payments')
    .select('*')
    .eq('journey_id', id)
    .order('created_at', { ascending: false });

  // Fetch receipts
  const { data: receipts } = await supabase
    .from('expediente_receipts')
    .select('*')
    .eq('journey_id', id)
    .order('created_at', { ascending: false });

  // Documentos migratorios y empresas para enlazar
  const [{ data: documentos }, { data: empresas }] = await Promise.all([
    supabase
      .from('expediente_documents')
      .select('id, doc_type, file_path, file_name, notes, created_at')
      .eq('journey_id', id)
      .order('created_at', { ascending: true }),
    supabase.from('companies').select('id, name').order('name'),
  ]);

  // Enlaces firmados (1 h) para abrir documentos y comprobantes privados.
  const enlaces = await firmarRutas('expedientes', [
    ...(documentos ?? []).map((d) => d.file_path),
    ...(receipts ?? []).map((r) => r.file_url),
  ]);

  // Fetch observations
  const { data: observations } = await supabase
    .from('expediente_observations')
    .select('*')
    .eq('journey_id', id)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false });

  const pct = getStageProgress(journey.current_stage);
  const stageIdx = getStageIndex(journey.current_stage);
  const stageDef = JOURNEY_STAGES[stageIdx];

  const candidateName = candidate?.full_name ?? 'Candidato importado';

  // Enlace directo a WhatsApp con el teléfono del candidato (solo dígitos).
  const digitos = (candidate?.phone ?? '').replace(/\D/g, '');
  const whatsapp = digitos.length >= 8 ? `https://wa.me/${digitos}` : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Link
          href="/admin/expedientes"
          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border transition-colors hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
              {candidateName}
            </h1>
            <Badge variant={pct === 100 ? 'success' : pct >= 50 ? 'warning' : 'soft'}>
              Etapa {stageDef?.number} · {pct}%
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {stageDef?.short}
          </p>
          {/* Progress bar */}
          <div className="mt-2 h-2 w-full max-w-md overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                pct === 100 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-primary'
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Datos del candidato y oferta */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Candidato
            </h2>
            <div className="flex items-center gap-1.5">
              {whatsapp && (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg border border-success/40 px-2 py-1 text-xs font-medium text-success hover:bg-success-soft"
                >
                  <MessageCircle className="h-3 w-3" /> WhatsApp
                </a>
              )}
              {candidate?.slug && (
                <Link
                  href={`/admin/candidatos/${candidate.slug}`}
                  className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Ficha
                </Link>
              )}
              <EditarCandidatoButton
                journeyId={journey.id}
                candidato={{
                  full_name: candidate?.full_name ?? null,
                  email: candidate?.email ?? null,
                  phone: candidate?.phone ?? null,
                  country_of_origin: candidate?.country_of_origin ?? null,
                  document_type: candidate?.document_type ?? null,
                  document_number: candidate?.document_number ?? null,
                  date_of_birth: candidate?.date_of_birth ?? null,
                }}
              />
            </div>
          </div>
          <dl className="space-y-2">
            {[
              { icon: User, label: 'Nombre', value: candidate?.full_name },
              { icon: Mail, label: 'Email', value: candidate?.email },
              { icon: Phone, label: 'Teléfono', value: candidate?.phone },
              { icon: MapPin, label: 'País de origen', value: candidate?.country_of_origin },
              {
                icon: User,
                label: 'Documento',
                value: candidate?.document_number
                  ? `${candidate.document_type ? `${candidate.document_type} ` : ''}${candidate.document_number}`
                  : null,
              },
            ].map((it) => (
              <div key={it.label} className="flex items-center gap-2 text-sm">
                <it.icon className="h-3.5 w-3.5 text-muted-foreground" />
                <dt className="text-muted-foreground w-28 shrink-0">{it.label}:</dt>
                <dd className="font-medium text-foreground">{it.value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Oferta
            </h2>
            <EditarOfertaButton
              journeyId={journey.id}
              empresas={(empresas ?? []) as Array<{ id: string; name: string }>}
              oferta={{
                position: journey.position,
                employer_company: journey.employer_company,
                company_id: journey.company_id ?? null,
                destination_city: journey.destination_city,
                salary: journey.salary,
                start_date: journey.start_date,
              }}
            />
          </div>
          <dl className="space-y-2">
            {[
              { icon: Briefcase, label: 'Puesto', value: journey.position },
              {
                icon: Building2,
                label: 'Empresa',
                value: journey.employer_company
                  ? `${journey.employer_company}${journey.company_id ? ' · con cuenta' : ''}`
                  : null,
              },
              { icon: MapPin, label: 'Ciudad destino', value: journey.destination_city },
              { icon: Wallet, label: 'Salario', value: journey.salary ? `${journey.salary.toLocaleString('es-ES')} €` : null },
              { icon: Calendar, label: 'Inicio gestión', value: journey.start_date ? new Date(journey.start_date).toLocaleDateString('es-ES') : null },
            ].map((it) => (
              <div key={it.label} className="flex items-center gap-2 text-sm">
                <it.icon className="h-3.5 w-3.5 text-muted-foreground" />
                <dt className="text-muted-foreground w-28 shrink-0">{it.label}:</dt>
                <dd className="font-medium text-foreground">{it.value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Como acabo el proceso. Va antes del gestor de etapas a proposito:
          cuando un expediente esta cerrado, lo primero que hay que ver es que
          lo esta, no en que etapa se quedo. */}
      <DesenlacePanel
        journeyId={journey.id}
        outcome={(journey.outcome ?? 'en_curso') as 'en_curso' | 'incorporado' | 'cerrado'}
        closeReason={journey.close_reason ?? null}
        closeNote={journey.close_note ?? null}
        closedAt={journey.closed_at ?? null}
        etapaActual={
          JOURNEY_STAGES.find((e) => e.key === journey.current_stage)?.short ??
          journey.current_stage
        }
      />

      {/* Stage Manager */}
      <StageManager
        journeyId={journey.id}
        currentStage={journey.current_stage}
        stageMessage={journey.stage_message}
        stageHistory={(stageHistory ?? []) as Array<{ id: string; stage: string; notes: string | null; changed_by: string | null; created_at: string }>}
      />

      {/* Documentos migratorios */}
      <DocumentosPanel
        journeyId={journey.id}
        documentos={(documentos ?? []).map((d) => ({
          id: d.id,
          doc_type: d.doc_type,
          file_name: d.file_name,
          notes: d.notes,
          created_at: d.created_at,
          url: enlaces[d.file_path] ?? null,
        }))}
      />

      {/* Payments */}
      <PaymentsPanel
        journeyId={journey.id}
        payments={(payments ?? []) as Array<{ id: string; concept: string; description: string | null; amount: number; currency: string; status: string; due_date: string | null; paid_at: string | null; payment_method: string | null; reference_number: string | null; created_at: string }>}
        receipts={(receipts ?? []).map((r) => ({
          id: r.id,
          payment_id: r.payment_id,
          file_name: r.file_name,
          file_url: r.file_url,
          url: enlaces[r.file_url] ?? null,
          description: r.description,
          created_at: r.created_at,
        }))}
      />

      {/* Observations */}
      <ObservationsPanel
        journeyId={journey.id}
        observations={(observations ?? []) as Array<{ id: string; category: string; body: string; is_pinned: boolean; created_by: string | null; created_at: string }>}
      />
    </div>
  );
}
