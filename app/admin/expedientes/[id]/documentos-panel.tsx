'use client';

import { useRef, useState, useTransition } from 'react';
import { FileText, FolderOpen, Loader2, Trash2, Upload } from 'lucide-react';
import { registrarDocumentoAction, borrarDocumentoAction } from '../actions';
import { TIPOS_DOCUMENTO_EXPEDIENTE } from '@/lib/expediente-documentos';
import { ACCEPT_ARCHIVOS, subirArchivoPrivado } from '@/lib/storage/subir-cliente';
import { cn } from '@/lib/utils';

export interface DocumentoExpediente {
  id: string;
  doc_type: string;
  file_name: string;
  notes: string | null;
  created_at: string;
  url: string | null;
}

/**
 * Documentos migratorios del expediente, por tipo. Cada tipo es una fila con
 * sus archivos y un botón para subir otro; así de un vistazo se ve qué falta.
 */
export function DocumentosPanel({
  journeyId,
  documentos,
}: {
  journeyId: string;
  documentos: DocumentoExpediente[];
}) {
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const completos = TIPOS_DOCUMENTO_EXPEDIENTE.filter(
    (t) => t.key !== 'otro' && documentos.some((d) => d.doc_type === t.key)
  ).length;
  const totalTipos = TIPOS_DOCUMENTO_EXPEDIENTE.length - 1;

  async function subir(docType: string, archivo: File | undefined) {
    setError(null);
    setSubiendo(docType);
    const subido = await subirArchivoPrivado('expedientes', `${journeyId}/documentos/${docType}`, archivo);
    if ('error' in subido) {
      setError(subido.error);
      setSubiendo(null);
      return;
    }
    const res = await registrarDocumentoAction({
      journey_id: journeyId,
      doc_type: docType,
      file_path: subido.path,
      file_name: subido.name,
      file_type: subido.type,
      file_size: subido.size,
    });
    if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
    setSubiendo(null);
    if (inputs.current[docType]) inputs.current[docType]!.value = '';
  }

  function borrar(id: string, nombre: string) {
    if (!confirm(`¿Borrar «${nombre}»? No se puede deshacer.`)) return;
    startTransition(async () => {
      const res = await borrarDocumentoAction(id);
      if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
    });
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <FolderOpen className="h-4 w-4" />
          Documentos migratorios
        </h2>
        <span className="text-xs text-muted-foreground">
          {completos} de {totalTipos} tipos con documento
        </span>
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <ul className="divide-y divide-border rounded-lg border border-border">
        {TIPOS_DOCUMENTO_EXPEDIENTE.map((tipo) => {
          const archivos = documentos.filter((d) => d.doc_type === tipo.key);
          const tiene = archivos.length > 0;
          return (
            <li key={tipo.key} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={cn('h-2 w-2 shrink-0 rounded-full', tiene ? 'bg-success' : 'bg-muted-foreground/30')}
                    aria-hidden
                  />
                  <span className="text-sm font-medium text-foreground">{tipo.label}</span>
                </div>
                {tiene && (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5 pl-4">
                    {archivos.map((d) => (
                      <li
                        key={d.id}
                        className="flex items-center gap-1 rounded border border-border bg-surface-muted/30 px-2 py-0.5 text-xs"
                      >
                        <FileText className="h-3 w-3 text-muted-foreground" />
                        {d.url ? (
                          <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                            {d.file_name}
                          </a>
                        ) : (
                          <span>{d.file_name}</span>
                        )}
                        <span className="text-muted-foreground">
                          · {new Date(d.created_at).toLocaleDateString('es-ES')}
                        </span>
                        <button
                          type="button"
                          onClick={() => borrar(d.id, d.file_name)}
                          disabled={isPending}
                          className="ml-0.5 text-muted-foreground hover:text-destructive disabled:opacity-50"
                          aria-label={`Borrar ${d.file_name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <input
                  ref={(el) => {
                    inputs.current[tipo.key] = el;
                  }}
                  type="file"
                  accept={ACCEPT_ARCHIVOS}
                  className="hidden"
                  onChange={(e) => subir(tipo.key, e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => inputs.current[tipo.key]?.click()}
                  disabled={subiendo !== null}
                  className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {subiendo === tipo.key ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {tiene ? 'Añadir' : 'Subir'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-muted-foreground">
        PDF, imagen, Word o Excel, hasta 15 MB. Se guardan en privado: solo el equipo puede abrirlos.
      </p>
    </section>
  );
}
