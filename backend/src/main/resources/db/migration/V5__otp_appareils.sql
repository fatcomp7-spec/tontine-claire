-- Codes à usage unique envoyés par SMS (inscription, connexion depuis un nouveau téléphone)
-- et téléphones déjà vérifiés, pour ne pas redemander de SMS à chaque connexion.

create table codes_otp (
  id uuid primary key default gen_random_uuid(),
  telephone text not null,
  but text not null check (but in ('inscription', 'connexion')),
  code_hash text not null,                 -- jamais le code en clair
  expire_le timestamptz not null,
  essais int not null default 0,           -- essais ratés sur ce code
  utilise boolean not null default false,
  cree_le timestamptz not null default now()
);
create index codes_otp_telephone on codes_otp (telephone, but, cree_le desc);

create table appareils (
  id uuid primary key default gen_random_uuid(),
  utilisateur uuid not null references utilisateurs(id) on delete cascade,
  jeton_hash text not null unique,         -- empreinte SHA-256 du jeton gardé sur le téléphone
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now()
);
create index appareils_utilisateur on appareils (utilisateur);
