import { countries as CODIGOS_CON_BANDERA } from 'country-flag-icons';
import { cn } from '@/lib/utils';

/**
 * Banderas de país.
 *
 * Son SVG servidos desde /public/flags (copiados de country-flag-icons), no
 * emojis: Windows no dibuja emojis de bandera y escribía las dos letras
 * («PE»), que encima se montaban sobre la foto. Al ser ficheros sueltos hay
 * bandera para cualquier país sin cargar las 250 en cada página.
 */

// Nombre en castellano para los países con los que más trabaja Talnet.
const COUNTRY_NAMES: Record<string, string> = {
  AR: 'Argentina', BO: 'Bolivia', BR: 'Brasil', CL: 'Chile', CO: 'Colombia',
  CR: 'Costa Rica', CU: 'Cuba', DO: 'Rep. Dominicana', EC: 'Ecuador',
  SV: 'El Salvador', GT: 'Guatemala', HN: 'Honduras', MX: 'México',
  NI: 'Nicaragua', PA: 'Panamá', PY: 'Paraguay', PE: 'Perú',
  PR: 'Puerto Rico', UY: 'Uruguay', VE: 'Venezuela', ES: 'España',
};

const CON_BANDERA = new Set<string>(CODIGOS_CON_BANDERA);

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Nombre → código. En la base hay códigos («PE») y nombres escritos a mano
 * en varios idiomas («Perú», «Brazil», «Algérie», «تركيا»): se reconocen los
 * nombres oficiales en castellano, inglés, francés, portugués y árabe.
 */
const NAME_TO_CODE: Record<string, string> = {};
const IDIOMAS = ['es', 'en', 'fr', 'pt', 'ar'];
for (const lang of IDIOMAS) {
  let nombres: Intl.DisplayNames | null = null;
  try {
    nombres = new Intl.DisplayNames([lang], { type: 'region' });
  } catch {
    nombres = null;
  }
  if (!nombres) continue;
  for (const code of CODIGOS_CON_BANDERA) {
    if (code.length !== 2) continue;
    try {
      const n = nombres.of(code);
      if (n && n !== code) NAME_TO_CODE[normalize(n)] ??= code;
    } catch {
      // código que este navegador no sabe nombrar: se ignora
    }
  }
}
for (const [code, name] of Object.entries(COUNTRY_NAMES)) NAME_TO_CODE[normalize(name)] = code;
// Alias que la gente escribe y no son el nombre oficial.
const ALIAS: Record<string, string> = {
  'República Dominicana': 'DO', 'Republica Dominicana': 'DO', 'Bissau': 'GW',
  'Estados Unidos': 'US', 'EEUU': 'US', 'USA': 'US', 'Reino Unido': 'GB',
  'Inglaterra': 'GB', 'Rusia': 'RU', 'Turquía': 'TR', 'Argelia': 'DZ', 'السعودية': 'SA',
};
for (const [name, code] of Object.entries(ALIAS)) NAME_TO_CODE[normalize(name)] = code;

/** Resuelve el código ISO a partir de un código o de un nombre de país. */
export function resolveCountryCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z]{2}$/i.test(trimmed)) {
    const cc = trimmed.toUpperCase();
    return CON_BANDERA.has(cc) ? cc : null;
  }
  return NAME_TO_CODE[normalize(trimmed)] ?? null;
}

/**
 * País de origen que se enseña con bandera.
 *
 * Si el candidato no lo puso, o eligió «Otra» porque su país no estaba en la
 * lista (pasaba con Honduras, Guatemala, Brasil…), se usa el país donde vive,
 * que casi siempre es el suyo. España no cuenta: vivir aquí no dice de dónde
 * es nadie.
 */
export function paisDeOrigen(
  origen: string | null | undefined,
  dondeVive?: string | null
): string | null {
  if (resolveCountryCode(origen)) return origen ?? null;
  const sinDato = !origen || !origen.trim() || normalize(origen) === 'otra';
  if (!sinDato) return null;
  const cc = resolveCountryCode(dondeVive);
  return cc && cc !== 'ES' ? dondeVive ?? null : null;
}

/**
 * Las formas en que un país puede estar guardado en la base, para filtrar
 * por él: el código y sus nombres en cada idioma reconocido.
 */
export function variantesDePais(code: string): string[] {
  const cc = code.toUpperCase();
  const set = new Set<string>([cc]);
  if (COUNTRY_NAMES[cc]) set.add(COUNTRY_NAMES[cc]);
  for (const lang of IDIOMAS) {
    try {
      const n = new Intl.DisplayNames([lang], { type: 'region' }).of(cc);
      if (n && n !== cc) {
        set.add(n);
        set.add(n.normalize('NFD').replace(/\p{Diacritic}/gu, ''));
      }
    } catch {
      // idem
    }
  }
  for (const [name, c] of Object.entries(ALIAS)) if (c === cc) set.add(name);
  return [...set];
}

export function countryName(code: string | null | undefined): string {
  if (!code) return '';
  const resolved = resolveCountryCode(code);
  if (!resolved) return code; // mejor el texto original que un código basura
  if (COUNTRY_NAMES[resolved]) return COUNTRY_NAMES[resolved];
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(resolved) ?? resolved;
  } catch {
    return resolved;
  }
}

/**
 * Bandera de país. code: código ISO 3166-1 («PE») o nombre («Perú»).
 */
export function CountryFlag({
  code,
  size = 'md',
  showName = false,
  className,
}: {
  code: string | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showName?: boolean;
  className?: string;
}) {
  if (!code) return null;
  const cc = resolveCountryCode(code);
  if (!cc) return null;

  // Alto de la bandera (3:2) parecido al del emoji de antes en cada tamaño.
  const sizeClass = {
    xs: 'h-2.5',
    sm: 'h-3',
    md: 'h-3.5',
    lg: 'h-5',
  }[size];

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático diminuto */}
      <img
        src={`/flags/${cc}.svg`}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className={cn(sizeClass, 'aspect-[3/2] w-auto shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]')}
      />
      {showName && <span className="text-xs text-muted-foreground">{countryName(cc)}</span>}
    </span>
  );
}
