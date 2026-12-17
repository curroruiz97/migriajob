import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, ChevronRight, Receipt } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { HideOnIOSApp } from '@/components/common/hide-on-ios-app';
import { EmptyState } from '@/components/ui/empty-state';
import { cargarFacturacionEmpresa, euros, resumir, type Factura, type Servicio } from '@/lib/db/empresa-cliente';
import { empresaDeLaSesion } from '@/lib/db/empresa-propia';
import { FacturacionCliente } from '@/components/empresa/facturacion-cliente';

export const metadata = { title: 'Facturación' };

/**
 * Facturación de los servicios de Talnet a sus empresas cliente.
 *
 * - Equipo: visión general de todas las empresas (contratado, facturado,
 *   cobrado, pendiente) y acceso a la ficha de cada una para gestionarla.
 * - Empresa cliente: sus servicios con el % de avance, sus facturas y sus
 *   contratos, en solo lectura.
 *
 * Sigue escondida en la app de iPhone, como la pantalla anterior: Apple ya
 * rechazó una versión por enseñar pagos fuera de su sistema (3.1.1). Aunque
 * estas son facturas de servicios reales, no compras dentro de la app, no
 * merece la pena arriesgar otra revisión: en la web se ve entera.
 */
export default async function FacturacionPage() {
  const sesion = await empresaDeLaSesion();
  if (!sesion) redirect('/login?redirectTo=/admin/facturacion');

  return (
    <HideOnIOSApp fallback={<NoDisponibleEnLaApp />}>
      {sesion.esEquipo ? <VistaEquipo /> : <VistaEmpresa empresa={sesion.empresa} />}
    </HideOnIOSApp>
  );
}

async function VistaEmpresa({ empresa }: { empresa: { id: string; name: string } | null }) {
  if (!empresa) redirect('/admin/perfil-empresa');
  const datos = await cargarFacturacionEmpresa(empresa.id);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Facturación</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Los servicios contratados con Talnet, cómo avanzan, sus facturas y los documentos del acuerdo.
        </p>
      </div>
      <FacturacionCliente {...datos} />
    </div>
  );
}

async function VistaEquipo() {
  const supabase = await createClient();
  const [{ data: empresas }, { data: servicios }, { data: facturas }] = await Promise.all([
    supabase.from('companies').select('id, name').order('name'),
    supabase
      .from('company_services')
      .select('id, company_id, concept, description, amount, currency, progress_pct, status, started_at, created_at'),
    supabase
      .from('company_invoices')
      .select('id, company_id, service_id, number, concept, issue_date, due_date, amount, currency, status, paid_at, file_name'),
  ]);

  const filas = (empresas ?? [])
    .map((e) => {
      const s: Servicio[] = (servicios ?? [])
        .filter((x) => x.company_id === e.id)
        .map((x) => ({ ...x, amount: Number(x.amount) }));
      const f: Factura[] = (facturas ?? [])
        .filter((x) => x.company_id === e.id)
        .map((x) => ({ ...x, amount: Number(x.amount), url: null }));
      return { ...e, resumen: resumir(s, f), conDatos: s.length + f.length > 0 };
    })
    .filter((e) => e.conDatos);

  const total = filas.reduce(
    (t, e) => ({
      contratado: t.contratado + e.resumen.contratado,
      facturado: t.facturado + e.resumen.facturado,
      cobrado: t.cobrado + e.resumen.cobrado,
      pendiente: t.pendiente + e.resumen.pendiente,
      vencido: t.vencido + e.resumen.vencido,
    }),
    { contratado: 0, facturado: 0, cobrado: 0, pendiente: 0, vencido: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facturación</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lo contratado, facturado y pendiente de cobro de cada empresa cliente.
          </p>
        </div>
        <Link
          href="/admin/empresas"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
        >
          <Building2 className="h-4 w-4" /> Empresas cliente
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Contratado', valor: total.contratado, tono: 'text-foreground' },
          { label: 'Facturado', valor: total.facturado, tono: 'text-foreground' },
          { label: 'Cobrado', valor: total.cobrado, tono: 'text-success' },
          { label: 'Pendiente de cobro', valor: total.pendiente, tono: 'text-warning' },
          { label: 'Vencido', valor: total.vencido, tono: total.vencido > 0 ? 'text-destructive' : 'text-muted-foreground' },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.label}</p>
            <p className={`mt-1 text-lg font-bold ${c.tono}`}>{euros(c.valor)}</p>
          </div>
        ))}
      </section>

      {filas.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Sin facturación todavía"
          description="Entra en una empresa cliente y añade sus servicios, facturas y contratos."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Empresa</th>
                <th className="px-3 py-2 text-right font-medium">Contratado</th>
                <th className="px-3 py-2 text-right font-medium">Facturado</th>
                <th className="px-3 py-2 text-right font-medium">Cobrado</th>
                <th className="px-3 py-2 text-right font-medium">Pendiente</th>
                <th className="px-3 py-2 text-right font-medium">Avance</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filas.map((e) => (
                <tr key={e.id} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium text-foreground">{e.name}</td>
                  <td className="px-3 py-2 text-right">{euros(e.resumen.contratado)}</td>
                  <td className="px-3 py-2 text-right">{euros(e.resumen.facturado)}</td>
                  <td className="px-3 py-2 text-right text-success">{euros(e.resumen.cobrado)}</td>
                  <td
                    className={`px-3 py-2 text-right ${e.resumen.vencido > 0 ? 'font-semibold text-destructive' : 'text-warning'}`}
                  >
                    {euros(e.resumen.pendiente)}
                  </td>
                  <td className="px-3 py-2 text-right">{e.resumen.avance} %</td>
                  <td className="px-3 py-2 text-right">
                    <Link href={`/admin/empresas/${e.id}`} className="inline-flex text-primary" aria-label="Abrir">
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NoDisponibleEnLaApp() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold tracking-tight">Facturación</h1>
      {/* Sin mencionar la web: señalar donde contratar fuera de Apple es
          justo lo que la directriz 3.1.1 prohibe. */}
      <p className="mt-2 text-sm text-zinc-500">No disponible en la aplicación.</p>
    </div>
  );
}
