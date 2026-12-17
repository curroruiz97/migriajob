-- ============================================================
-- Migración 0023: valores nuevos en los enums (dic-2026)
-- ============================================================
-- Va sola porque Postgres no deja usar un valor de enum en la misma
-- transacción en la que se añade. La 0024 ya los usa.
--
-- · Dos etapas nuevas del expediente, pedidas por Talnet en el «Primer
--   detalle de ajustes»:
--     - «Notificado», tras «Expediente presentado»: cuando se le entrega al
--       candidato el comprobante de ingreso en Extranjería.
--     - «Detalles migratorios finales», tras «Esperando resolución»: para
--       poder seguir avisando al candidato en ese tramo.
--   Con ellas el recorrido pasa de 11 a 13 etapas.
-- · Estado «withdrawn» (retirada) en las candidaturas: cuando un candidato
--   tiene conformidad en un proceso, sus otras candidaturas se retiran.

alter type public.journey_stage add value if not exists 'notificado' after 'expediente_presentado';
alter type public.journey_stage add value if not exists 'detalles_migratorios_finales' after 'esperando_resolucion';

alter type public.application_status add value if not exists 'withdrawn';
