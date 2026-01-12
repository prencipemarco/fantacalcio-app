-- Enable UUID extension just in case
create extension if not exists "uuid-ossp";

-- 1. REAL TEAMS (Squadre Serie A)
create table real_teams (
  id serial primary key,
  nome text not null unique
);

-- 2. PLAYERS (Giocatori)
create table players (
  id serial primary key,
  nome text not null,
  ruolo text not null check (ruolo in ('P', 'D', 'C', 'A')), -- Portiere, Difensore, Centrocampista, Attaccante
  id_real_team integer references real_teams(id)
);

-- 3. FANTASY TEAMS (Fantasquadre)
create table fantasy_teams (
  id uuid primary key default uuid_generate_v4(),
  nome_team text not null,
  proprietario_id uuid, -- Link to auth.users if needed later
  crediti integer default 0
);

-- 4. ROSTERS (Rose)
create table rosters (
  id_fantasy_team uuid references fantasy_teams(id),
  id_player integer references players(id),
  primary key (id_fantasy_team, id_player)
);

-- 5. GAMEWEEKS (Giornate)
create table gameweeks (
  numero integer primary key,
  data_inizio timestamp with time zone not null
);

-- 6. MATCHES (Partite)
create table matches (
  id uuid primary key default uuid_generate_v4(),
  id_home_team uuid references fantasy_teams(id),
  id_away_team uuid references fantasy_teams(id),
  id_gameweek integer references gameweeks(numero),
  gol_casa integer default 0,
  gol_trasferta integer default 0,
  somma_punti_casa numeric(5, 1) default 0, -- Per calcolo fasce
  somma_punti_trasferta numeric(5, 1) default 0
);

-- 7. LINEUPS (Formazioni)
create table lineups (
  id_fantasy_team uuid references fantasy_teams(id),
  id_gameweek integer references gameweeks(numero),
  id_player integer references players(id),
  stato text check (stato in ('Titolare', 'Panchina')),
  ordine_panchina integer, -- 1, 2, 3... per i panchinari
  primary key (id_fantasy_team, id_gameweek, id_player)
);

-- 8. PLAYER_STATS (Voti)
create table player_stats (
  id_player integer references players(id),
  id_gameweek integer references gameweeks(numero),
  voto numeric(4, 1), -- Può essere null se SV
  gf integer default 0,
  gs integer default 0,
  amm integer default 0,
  esp integer default 0,
  assist integer default 0,
  primary key (id_player, id_gameweek)
);

-- Function to calculate magic points -> goals
-- Meno di 66 punti = 0 Gol
-- Da 66 a 71.5 = 1 Gol
-- Da 72 a 77.5 = 2 Gol
-- Ogni 6 punti un gol extra
create or replace function calculate_goals(points numeric) returns integer as $$
begin
  if points < 66 then
    return 0;
  elsif points >= 66 and points <= 71.5 then
    return 1;
  else
    -- Da 72 in poi: 2 gol + 1 ogni 6 punti oltre i 72
    -- Esempio: 72 -> 2 gol, 78 -> 3 gol
    return 2 + floor((points - 72) / 6);
  end if;
end;
$$ language plpgsql;
