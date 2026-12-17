/**
 * Datos estructurados JobPosting (schema.org) para que Google for Jobs
 * recoja las ofertas publicadas sin tener que darlas de alta a mano
 * (ajustes de Talnet, punto 2). Google exige título, descripción, fecha de
 * publicación, empresa y lugar (o teletrabajo).
 *
 * Se escapa «<» para que ningún texto de la oferta pueda cerrar la etiqueta
 * <script> y meter HTML en la página.
 */

const TIPO_EMPLEO: Record<string, string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  contract: 'CONTRACTOR',
  internship: 'INTERN',
  freelance: 'CONTRACTOR',
};

const PAISES: Record<string, string> = {
  españa: 'ES',
  spain: 'ES',
  perú: 'PE',
  peru: 'PE',
};

export function JobJsonLd({
  job,
  url,
}: {
  job: {
    title: string;
    description: string | null;
    requirements?: string | null;
    benefits?: string | null;
    location: string | null;
    country?: string | null;
    job_type: string;
    work_mode: string;
    salary_min: number | null;
    salary_max: number | null;
    currency: string | null;
    published_at?: string | null;
    created_at?: string | null;
    expires_at?: string | null;
    company: { name: string; website?: string | null; logo_url?: string | null } | null;
  };
  url: string;
}) {
  const pais = PAISES[(job.country ?? 'España').trim().toLowerCase()] ?? (job.country?.length === 2 ? job.country.toUpperCase() : 'ES');
  const descripcion = [job.description, job.requirements && `Requisitos:\n${job.requirements}`, job.benefits && `Ofrecemos:\n${job.benefits}`]
    .filter(Boolean)
    .join('\n\n')
    .replace(/\n/g, '<br>');

  const datos: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: descripcion || job.title,
    datePosted: (job.published_at ?? job.created_at ?? new Date().toISOString()).slice(0, 10),
    employmentType: TIPO_EMPLEO[job.job_type] ?? 'FULL_TIME',
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company?.name ?? 'Talnet',
      ...(job.company?.website ? { sameAs: job.company.website } : {}),
      ...(job.company?.logo_url ? { logo: job.company.logo_url } : {}),
    },
    url,
    directApply: true,
  };
  if (job.expires_at) datos.validThrough = job.expires_at;

  if (job.work_mode === 'remote') {
    datos.jobLocationType = 'TELECOMMUTE';
    datos.applicantLocationRequirements = { '@type': 'Country', name: pais };
  } else {
    datos.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        ...(job.location ? { addressLocality: job.location } : {}),
        addressCountry: pais,
      },
    };
  }

  if (job.salary_min || job.salary_max) {
    datos.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: job.currency ?? 'EUR',
      value: {
        '@type': 'QuantitativeValue',
        ...(job.salary_min ? { minValue: job.salary_min } : {}),
        ...(job.salary_max ? { maxValue: job.salary_max } : {}),
        unitText: 'YEAR',
      },
    };
  }

  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: necesario para JSON-LD
      dangerouslySetInnerHTML={{ __html: JSON.stringify(datos).replace(/</g, '\\u003c') }}
    />
  );
}
