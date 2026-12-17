'use client';

import { useRef, useState, useTransition } from 'react';
import { KeyRound, Loader2, Plus, Trash2, X } from 'lucide-react';
import {
  actualizarServicioAction,
  borrarDocumentoEmpresaAction,
  borrarFacturaAction,
  borrarServicioAction,
  crearFacturaAction,
  crearServicioAction,
  estadoFacturaAction,
  nuevaClaveEmpresaAction,
  registrarDocumentoEmpresaAction,
} from '@/app/admin/empresas/actions';
import { ACCEPT_ARCHIVOS, subirArchivoPrivado } from '@/lib/storage/subir-cliente';
import type { Factura, Servicio } from '@/lib/db/empresa-cliente';

const campo =
  'mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none';
const botonPrimario =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50';

type Resultado = { error?: string } | { ok: true } | undefined;
function errorDe(res: unknown): string | null {
  if (res && typeof res === 'object' && 'error' in res) return (res as { error?: string }).error ?? 'Algo ha fallado.';
  return null;
}

// ---------- Acciones por fila ----------

export function ServicioAcciones({ servicio }: { servicio: Servicio }) {
  const [pct, setPct] = useState(servicio.progress_pct);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function guardar(cambios: Parameters<typeof actualizarServicioAction>[1]) {
    setError(null);
    startTransition(async () => {
      setError(errorDe(await actualizarServicioAction(servicio.id, cambios)));
    });
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
      <label className="flex items-center gap-2 text-muted-foreground">
        Avance
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={pct}
          onChange={(e) => setPct(Number(e.target.value))}
          className="w-32"
        />
        <span className="w-9 font-semibold text-foreground">{pct} %</span>
      </label>
      <button
        type="button"
        disabled={isPending || pct === servicio.progress_pct}
        onClick={() => guardar({ progress_pct: pct })}
        className="rounded border border-primary/40 px-2 py-1 font-medium text-primary hover:bg-primary-soft disabled:opacity-40"
      >
        Guardar avance
      </button>
      <select
        defaultValue={servicio.status}
        onChange={(e) => guardar({ status: e.target.value as 'activo' | 'completado' | 'cancelado' })}
        className="rounded border border-border bg-surface px-2 py-1"
        aria-label="Estado del servicio"
      >
        <option value="activo">En curso</option>
        <option value="completado">Completado</option>
        <option value="cancelado">Cancelado</option>
      </select>
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          if (!confirm(`¿Borrar el servicio «${servicio.concept}»? Sus facturas se quedan, sin servicio asignado.`)) return;
          startTransition(async () => setError(errorDe(await borrarServicioAction(servicio.id))));
        }}
        className="ml-auto text-muted-foreground hover:text-destructive"
        aria-label="Borrar servicio"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
      {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      {error && <span className="w-full text-destructive">{error}</span>}
    </div>
  );
}

export function FacturaAcciones({ factura }: { factura: Factura }) {
  const [isPending, startTransition] = useTransition();
  const ejecutar = (fn: () => Promise<Resultado>) =>
    startTransition(async () => {
      const e = errorDe(await fn());
      if (e) alert(e);
    });

  return (
    <div className="flex items-center gap-1">
      {factura.status !== 'pagada' && factura.status !== 'anulada' && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => ejecutar(() => estadoFacturaAction(factura.id, 'pagada'))}
          className="rounded border border-success/40 px-2 py-1 text-xs font-medium text-success hover:bg-success-soft disabled:opacity-50"
        >
          Cobrada
        </button>
      )}
      {factura.status === 'pagada' && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => ejecutar(() => estadoFacturaAction(factura.id, 'pendiente'))}
          className="rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
        >
          Deshacer cobro
        </button>
      )}
      {factura.status !== 'anulada' && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (confirm('¿Anular esta factura?')) ejecutar(() => estadoFacturaAction(factura.id, 'anulada'));
          }}
          className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
        >
          Anular
        </button>
      )}
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          if (confirm('¿Borrar esta factura y su archivo?')) ejecutar(() => borrarFacturaAction(factura.id));
        }}
        className="p-1 text-muted-foreground hover:text-destructive"
        aria-label="Borrar factura"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function BorrarDocumentoEmpresa({ id, nombre }: { id: string; nombre: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (!confirm(`¿Borrar «${nombre}»?`)) return;
        startTransition(async () => {
          const e = errorDe(await borrarDocumentoEmpresaAction(id));
          if (e) alert(e);
        });
      }}
      className="p-1 text-muted-foreground hover:text-destructive"
      aria-label="Borrar documento"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}

// ---------- Formularios de alta ----------

function Desplegable({ titulo, children }: { titulo: string; children: (cerrar: () => void) => React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-muted"
      >
        <Plus className="h-4 w-4" /> {titulo}
      </button>
    );
  }
  return (
    <div className="w-full rounded-xl border border-primary/30 bg-primary-soft/10 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">{titulo}</span>
        <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
          <X className="h-4 w-4" />
        </button>
      </div>
      {children(() => setAbierto(false))}
    </div>
  );
}

export function NuevoServicioForm({ companyId }: { companyId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  return (
    <Desplegable titulo="Nuevo servicio">
      {(cerrar) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const v = (k: string) => ((fd.get(k) as string) ?? '').trim();
            setError(null);
            startTransition(async () => {
              const err = errorDe(
                await crearServicioAction({
                  company_id: companyId,
                  concept: v('concept'),
                  description: v('description'),
                  amount: Number(v('amount') || 0),
                  progress_pct: Number(v('progress_pct') || 0),
                  started_at: v('started_at') || null,
                })
              );
              if (err) setError(err);
              else cerrar();
            });
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Servicio *
            <input name="concept" required placeholder="Selección International · 5 vacantes de pescadero" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Importe acordado (€)
            <input name="amount" type="number" step="0.01" min="0" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Avance inicial (%)
            <input name="progress_pct" type="number" min="0" max="100" defaultValue={0} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Fecha de inicio
            <input name="started_at" type="date" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Detalle
            <input name="description" className={campo} />
          </label>
          {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={isPending} className={botonPrimario}>
              {isPending ? 'Guardando…' : 'Guardar servicio'}
            </button>
          </div>
        </form>
      )}
    </Desplegable>
  );
}

export function NuevaFacturaForm({ companyId, servicios }: { companyId: string; servicios: Servicio[] }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <Desplegable titulo="Nueva factura">
      {(cerrar) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const v = (k: string) => ((fd.get(k) as string) ?? '').trim();
            setError(null);
            startTransition(async () => {
              let file: { path: string; name: string } | null = null;
              const f = archivo.current?.files?.[0];
              if (f) {
                const subido = await subirArchivoPrivado('empresas', `${companyId}/facturas`, f);
                if ('error' in subido) {
                  setError(subido.error);
                  return;
                }
                file = { path: subido.path, name: subido.name };
              }
              const err = errorDe(
                await crearFacturaAction({
                  company_id: companyId,
                  service_id: v('service_id') || null,
                  number: v('number'),
                  concept: v('concept'),
                  issue_date: v('issue_date') || undefined,
                  due_date: v('due_date') || null,
                  amount: Number(v('amount')),
                  file_path: file?.path ?? null,
                  file_name: file?.name ?? null,
                })
              );
              if (err) setError(err);
              else cerrar();
            });
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Concepto *
            <input name="concept" required className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Nº de factura
            <input name="number" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Importe (€) *
            <input name="amount" type="number" step="0.01" min="0.01" required className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Fecha de emisión
            <input name="issue_date" type="date" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Vencimiento
            <input name="due_date" type="date" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Servicio
            <select name="service_id" className={campo}>
              <option value="">— Ninguno —</option>
              {servicios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.concept}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Archivo de la factura (PDF)
            <input ref={archivo} type="file" accept={ACCEPT_ARCHIVOS} className={campo} />
          </label>
          {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={isPending} className={botonPrimario}>
              {isPending ? 'Guardando…' : 'Guardar factura'}
            </button>
          </div>
        </form>
      )}
    </Desplegable>
  );
}

export function NuevoDocumentoEmpresaForm({ companyId, servicios }: { companyId: string; servicios: Servicio[] }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <Desplegable titulo="Subir contrato o documento">
      {(cerrar) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const v = (k: string) => ((fd.get(k) as string) ?? '').trim();
            setError(null);
            startTransition(async () => {
              const subido = await subirArchivoPrivado('empresas', `${companyId}/documentos`, archivo.current?.files?.[0]);
              if ('error' in subido) {
                setError(subido.error);
                return;
              }
              const err = errorDe(
                await registrarDocumentoEmpresaAction({
                  company_id: companyId,
                  service_id: v('service_id') || null,
                  doc_type: (v('doc_type') || 'otro') as 'contrato' | 'acuerdo' | 'propuesta' | 'otro',
                  title: v('title'),
                  file_path: subido.path,
                  file_name: subido.name,
                  file_type: subido.type,
                  file_size: subido.size,
                })
              );
              if (err) setError(err);
              else cerrar();
            });
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-xs font-medium text-muted-foreground">
            Tipo
            <select name="doc_type" className={campo}>
              <option value="contrato">Contrato</option>
              <option value="acuerdo">Acuerdo</option>
              <option value="propuesta">Propuesta</option>
              <option value="otro">Otro</option>
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Título
            <input name="title" placeholder="Contrato de servicios 2027" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Servicio
            <select name="service_id" className={campo}>
              <option value="">— Ninguno —</option>
              {servicios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.concept}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Archivo *
            <input ref={archivo} type="file" required accept={ACCEPT_ARCHIVOS} className={campo} />
          </label>
          {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={isPending} className={botonPrimario}>
              {isPending ? 'Subiendo…' : 'Subir documento'}
            </button>
          </div>
        </form>
      )}
    </Desplegable>
  );
}

/** Genera una contraseña nueva para la cuenta de la empresa y la enseña una vez. */
export function NuevaClaveButton({ companyId }: { companyId: string }) {
  const [clave, setClave] = useState<{ email: string; clave: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  if (clave) {
    return (
      <div className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-xs">
        <p className="font-medium text-foreground">Nuevas credenciales (cópialas ahora, no se vuelven a mostrar):</p>
        <p className="mt-1 font-mono">
          {clave.email} · {clave.clave}
        </p>
      </div>
    );
  }
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (!confirm('Se generará una contraseña nueva y la actual dejará de funcionar. ¿Seguir?')) return;
        startTransition(async () => {
          const res = await nuevaClaveEmpresaAction(companyId);
          if (res && 'clave' in res && res.clave) setClave({ email: res.email ?? '', clave: res.clave });
          else alert(errorDe(res) ?? 'No se pudo generar la clave.');
        });
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
    >
      <KeyRound className="h-4 w-4" /> Nueva contraseña
    </button>
  );
}
