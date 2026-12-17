import Link from 'next/link';
import { Building2, ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { EmptyState } from '@/components/ui/empty-state';
import { euros } from '@/lib/db/empresa-cliente';
import { AltaEmpresaForm } from './alta-empresa-form';

export const metadata = { title: 'Empresas cliente' };

/**
 * Empresas cliente: alta con su cuenta, y de cada una sus expedientes,
 * servicios, facturas y documentos. Solo equipo (layout).
 */
export default async function EmpresasPage() {
  const supabase = await createClient();

  const [{ data: empresas }, { data: expedientes }, { data: facturas }, { data: servicios }] = await Promise.all([
    supabase.from('companies').select('id, name, industry, location, created_at').order('name'),
    supabase.from('candidate_journey').select('company_id, outcome').not('company_id', 'is', null),
    supabase.from('company_invoices').select('company_id, amount, status'),
    supabase.from('company_services').select('company_id, status'),
  ]);

  const porEmpresa = new Map<string, { expedientes: number; enCurso: number; pendiente: number; servicios: number }>();
  const fila = (id: string) => {
    if (!porEmpresa.has(id)) porEmpresa.set(id, { expedientes: 0, enCurso: 0, pendiente: 0, servicios: 0 });
    return porEmpresa.get(id)!;
  };
  for (const e of expedientes ?? []) {
    const f = fila(e.company_id as string);
    f.expedientes++;
    if (e.outcome === 'en_curso') f.enCurso++;
  }
  for (const fa of facturas ?? []) {
    if (fa.status === 'pendiente') fila(fa.company_id).pendiente += Number(fa.amount);
  }
  for (const s of servicios ?? []) {
    if (s.status === 'activo') fila(s.company_id).servicios++;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Empresas cliente</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada empresa tiene su cuenta: ve la etapa de sus candidatos, recibe avisos de cada avance y consulta su
            facturación.
          </p>
        </div>
      </div>

      <AltaEmpresaForm />

      {(empresas ?? []).length === 0 ? (
        <EmptyState icon={Building2} title="Sin empresas" description="Da de alta la primera empresa cliente." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {(empresas ?? []).map((e) => {
            const d = porEmpresa.get(e.id) ?? { expedientes: 0, enCurso: 0, pendiente: 0, servicios: 0 };
            return (
              <li key={e.id}>
                <Link href={`/admin/empresas/${e.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{e.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[e.industry, e.location].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                  <div className="hidden gap-4 text-right text-xs sm:flex">
                    <div>
                      <p className="font-semibold text-foreground">{d.enCurso}</p>
                      <p className="text-muted-foreground">en curso</p>
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">{d.servicios}</p>
                      <p className="text-muted-foreground">servicios</p>
                    </div>
                    <div>
                      <p className={d.pendiente > 0 ? 'font-semibold text-warning' : 'font-semibold text-foreground'}>
                        {euros(d.pendiente)}
                      </p>
                      <p className="text-muted-foreground">por cobrar</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
