import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, FolderOpen, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { Badge } from '@/components/ui/badge';
import { cargarFacturacionEmpresa } from '@/lib/db/empresa-cliente';
import { JOURNEY_STAGES, getStageProgress } from '@/lib/journey-stages';
import { FacturacionCliente } from '@/components/empresa/facturacion-cliente';
import {
  NuevaClaveButton,
  NuevaFacturaForm,
  NuevoDocumentoEmpresaForm,
  NuevoServicioForm,
} from '@/components/empresa/facturacion-gestion';

export const metadata = { title: 'Empresa cliente' };

export default async function EmpresaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: empresa } = await supabase
    .from('companies')
    .select('id, name, industry, location, website, owner_id')
    .eq('id', id)
    .maybeSingle();
  if (!empresa) notFound();

  // Correo de acceso de la empresa: vive en auth, solo lo lee la clave de servicio.
  let emailAcceso: string | null = null;
  const admin = createAdminClient();
  if (admin && empresa.owner_id) {
    const { data } = await admin.auth.admin.getUserById(empresa.owner_id);
    emailAcceso = data.user?.email ?? null;
  }

  const [{ data: expedientes }, facturacion] = await Promise.all([
    supabase
      .from('candidate_journey')
      .select('id, position, current_stage, outcome, candidates(full_name)')
      .eq('company_id', id)
      .order('updated_at', { ascending: false }),
    cargarFacturacionEmpresa(id),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <Link
          href="/admin/empresas"
          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Building2 className="h-5 w-5 text-primary" />
            {empresa.name}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {[empresa.industry, empresa.location].filter(Boolean).join(' · ')}
          </p>
          {emailAcceso && (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5" /> Acceso: {emailAcceso}
            </p>
          )}
        </div>
        <NuevaClaveButton companyId={id} />
      </div>

      {/* Expedientes de sus candidatos */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <FolderOpen className="h-4 w-4" /> Expedientes de sus candidatos
        </h2>
        {(expedientes ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            Ningún expediente enlazado. Se enlazan desde el expediente («Oferta» → Editar → Empresa cliente) o al abrirlo.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {(expedientes ?? []).map((j) => {
              const c = (Array.isArray(j.candidates) ? j.candidates[0] : j.candidates) as { full_name: string | null } | null;
              const etapa = JOURNEY_STAGES.find((s) => s.key === j.current_stage);
              return (
                <li key={j.id}>
                  <Link href={`/admin/expedientes/${j.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{c?.full_name ?? 'Candidato'}</p>
                      <p className="text-xs text-muted-foreground">{j.position ?? '—'}</p>
                    </div>
                    <Badge variant={j.outcome === 'cerrado' ? 'soft' : j.outcome === 'incorporado' ? 'success' : 'warning'}>
                      {j.outcome === 'en_curso'
                        ? `${etapa?.number ?? ''}. ${etapa?.short ?? j.current_stage} · ${getStageProgress(j.current_stage)} %`
                        : j.outcome === 'incorporado'
                          ? 'Incorporado'
                          : 'Cerrado'}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Facturación */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Facturación</h2>
        <div className="flex flex-wrap gap-2">
          <NuevoServicioForm companyId={id} />
          <NuevaFacturaForm companyId={id} servicios={facturacion.servicios} />
          <NuevoDocumentoEmpresaForm companyId={id} servicios={facturacion.servicios} />
        </div>
        <FacturacionCliente {...facturacion} gestion />
      </section>
    </div>
  );
}
