import { FileText, Receipt, Briefcase, Download } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  ETIQUETA_DOC_EMPRESA,
  euros,
  type DocumentoEmpresa,
  type Factura,
  type Resumen,
  type Servicio,
} from '@/lib/db/empresa-cliente';
import {
  BorrarDocumentoEmpresa,
  FacturaAcciones,
  ServicioAcciones,
} from '@/components/empresa/facturacion-gestion';

const ESTADO_FACTURA: Record<string, { label: string; tone: 'success' | 'warning' | 'soft' | 'destructive' }> = {
  pendiente: { label: 'Pendiente', tone: 'warning' },
  pagada: { label: 'Pagada', tone: 'success' },
  anulada: { label: 'Anulada', tone: 'soft' },
};

const ESTADO_SERVICIO: Record<string, string> = {
  activo: 'En curso',
  completado: 'Completado',
  cancelado: 'Cancelado',
};

/**
 * Vista de la facturación de una empresa cliente: la usa la propia empresa
 * (solo lectura) y el equipo (con `gestion`, que añade los botones).
 */
export function FacturacionCliente({
  resumen,
  servicios,
  facturas,
  documentos,
  gestion = false,
}: {
  resumen: Resumen;
  servicios: Servicio[];
  facturas: Factura[];
  documentos: DocumentoEmpresa[];
  gestion?: boolean;
}) {
  const hoy = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Visión general */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Contratado', valor: euros(resumen.contratado), tono: 'text-foreground' },
          { label: 'Facturado', valor: euros(resumen.facturado), tono: 'text-foreground' },
          { label: 'Cobrado', valor: euros(resumen.cobrado), tono: 'text-success' },
          { label: 'Pendiente de cobro', valor: euros(resumen.pendiente), tono: 'text-warning' },
          { label: 'Vencido', valor: euros(resumen.vencido), tono: resumen.vencido > 0 ? 'text-destructive' : 'text-muted-foreground' },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.label}</p>
            <p className={cn('mt-1 text-lg font-bold', c.tono)}>{c.valor}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Avance general</h2>
          <span className="text-sm font-bold text-primary">{resumen.avance} %</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${resumen.avance}%` }} />
        </div>
      </section>

      {/* Servicios */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <Briefcase className="h-4 w-4" /> Servicios contratados
        </h2>
        {servicios.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            Todavía no hay servicios registrados.
          </p>
        ) : (
          <ul className="space-y-2">
            {servicios.map((s) => (
              <li key={s.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{s.concept}</p>
                    {s.description && <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ESTADO_SERVICIO[s.status] ?? s.status}
                      {s.started_at ? ` · desde ${new Date(s.started_at).toLocaleDateString('es-ES')}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-foreground">{euros(s.amount, s.currency)}</span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', s.progress_pct === 100 ? 'bg-success' : 'bg-primary')}
                      style={{ width: `${s.progress_pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs font-semibold text-foreground">{s.progress_pct} %</span>
                </div>
                {gestion && <ServicioAcciones servicio={s} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Facturas */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <Receipt className="h-4 w-4" /> Facturas
        </h2>
        {facturas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            Todavía no hay facturas.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-surface-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Factura</th>
                  <th className="px-3 py-2 font-medium">Fecha</th>
                  <th className="px-3 py-2 font-medium">Vence</th>
                  <th className="px-3 py-2 text-right font-medium">Importe</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {facturas.map((f) => {
                  const vencida = f.status === 'pendiente' && f.due_date && f.due_date < hoy;
                  const est = vencida
                    ? { label: 'Vencida', tone: 'destructive' as const }
                    : ESTADO_FACTURA[f.status] ?? ESTADO_FACTURA.pendiente;
                  return (
                    <tr key={f.id}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-foreground">{f.concept}</p>
                        {f.number && <p className="text-xs text-muted-foreground">Nº {f.number}</p>}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {new Date(f.issue_date).toLocaleDateString('es-ES')}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {f.due_date ? new Date(f.due_date).toLocaleDateString('es-ES') : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-foreground">{euros(f.amount, f.currency)}</td>
                      <td className="px-3 py-2">
                        <Badge variant={est.tone}>{est.label}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          {f.url && (
                            <a
                              href={f.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-primary hover:bg-primary-soft"
                            >
                              <Download className="h-3.5 w-3.5" /> PDF
                            </a>
                          )}
                          {gestion && <FacturaAcciones factura={f} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Documentos del acuerdo */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <FileText className="h-4 w-4" /> Contratos y documentos
        </h2>
        {documentos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            Todavía no hay documentos.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {documentos.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {ETIQUETA_DOC_EMPRESA[d.doc_type] ?? d.doc_type} · {new Date(d.created_at).toLocaleDateString('es-ES')}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {d.url && (
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-primary hover:bg-primary-soft"
                    >
                      <Download className="h-3.5 w-3.5" /> Abrir
                    </a>
                  )}
                  {gestion && <BorrarDocumentoEmpresa id={d.id} nombre={d.title} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
