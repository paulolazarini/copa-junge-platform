-- Curated from CJ7_GROUP_MATCHES in modules/pickem-core.mjs (official published schedule).
-- Only future group matches; no participants/proposals/results are created.
-- Acceptance closes one minute before the published start.
insert into apostuca_private.matches(title,starts_at,closes_at,outcomes)
select title,starts_at,starts_at-interval '1 minute',outcomes
from (values
('SEMXOCAH × GNUS GLADIATORS','2026-10-18T19:00:00-03:00'::timestamptz,array['SEMXOCAH vence','GNUS GLADIATORS vence']),
('PINA × NATUS VINTCHERE','2026-10-18T21:00:00-03:00'::timestamptz,array['PINA vence','NATUS VINTCHERE vence']),
('LUMINOIA × REFLUXO','2026-10-19T21:00:00-03:00'::timestamptz,array['LUMINOIA vence','REFLUXO vence']),
('NATUS VINTCHERE × REFLUXO','2026-10-25T19:00:00-03:00'::timestamptz,array['NATUS VINTCHERE vence','REFLUXO vence']),
('GNUS GLADIATORS × LUMINOIA','2026-10-25T21:00:00-03:00'::timestamptz,array['GNUS GLADIATORS vence','LUMINOIA vence']),
('SEMXOCAH × PINA','2026-10-26T21:00:00-03:00'::timestamptz,array['SEMXOCAH vence','PINA vence']),
('PINA × LUMINOIA','2026-11-08T19:00:00-03:00'::timestamptz,array['PINA vence','LUMINOIA vence']),
('GNUS GLADIATORS × REFLUXO','2026-11-08T21:00:00-03:00'::timestamptz,array['GNUS GLADIATORS vence','REFLUXO vence']),
('SEMXOCAH × NATUS VINTCHERE','2026-11-09T21:00:00-03:00'::timestamptz,array['SEMXOCAH vence','NATUS VINTCHERE vence']),
('PINA × REFLUXO','2026-11-15T19:00:00-03:00'::timestamptz,array['PINA vence','REFLUXO vence']),
('SEMXOCAH × LUMINOIA','2026-11-15T21:00:00-03:00'::timestamptz,array['SEMXOCAH vence','LUMINOIA vence']),
('GNUS GLADIATORS × NATUS VINTCHERE','2026-11-16T21:00:00-03:00'::timestamptz,array['GNUS GLADIATORS vence','NATUS VINTCHERE vence']),
('NATUS VINTCHERE × LUMINOIA','2026-11-22T19:00:00-03:00'::timestamptz,array['NATUS VINTCHERE vence','LUMINOIA vence']),
('SEMXOCAH × REFLUXO','2026-11-22T21:00:00-03:00'::timestamptz,array['SEMXOCAH vence','REFLUXO vence']),
('GNUS GLADIATORS × PINA','2026-11-23T21:00:00-03:00'::timestamptz,array['GNUS GLADIATORS vence','PINA vence'])
) as schedule(title,starts_at,outcomes)
where starts_at > clock_timestamp()+interval '1 minute'
and not exists(select 1 from apostuca_private.matches current where current.title=schedule.title and current.starts_at=schedule.starts_at);
