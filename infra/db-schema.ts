export const CREATE_TABLES_QUERY = `
  CREATE TABLE IF NOT EXISTS players (
    discord_id text NOT NULL PRIMARY KEY,
    ally_code char(9) NOT NULL,
    alt_ally_codes char(9)[],
    registered_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ticketViolations (
    guild_id text NOT NULL,
    date timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ticket_counts jsonb NOT NULL,
    PRIMARY KEY (guild_id, date)
  );

  CREATE TABLE IF NOT EXISTS guildMessageChannels (
    guild_id text NOT NULL PRIMARY KEY,
    ticket_collection_channel_id text,
    next_ticket_collection_refresh_time text,
    ticket_reminder_channel_id text,
    anniversary_channel_id text,
    welcome_channel_id text,
    welcome_role_id text,
    warning_channel_id text
  );

  CREATE TABLE IF NOT EXISTS warnings (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    player_id text NOT NULL,
    player_name text NOT NULL,
    discord_id text,
    warning_type text NOT NULL,
    severity integer NOT NULL DEFAULT 1,
    reason text NOT NULL,
    is_auto boolean NOT NULL DEFAULT false,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by text
  );
  CREATE INDEX IF NOT EXISTS idx_warnings_guild_player ON warnings(guild_id, player_id);
  CREATE INDEX IF NOT EXISTS idx_warnings_guild_date ON warnings(guild_id, created_at);

  CREATE TABLE IF NOT EXISTS raid_results (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    raid_id text NOT NULL,
    raid_instance_id text NOT NULL UNIQUE,
    end_time timestamp NOT NULL,
    member_results jsonb NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_raid_results_guild ON raid_results(guild_id, end_time);

  CREATE TABLE IF NOT EXISTS raid_goals (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    player_id text,
    raid_id text NOT NULL,
    goal_score integer NOT NULL,
    set_by text NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(guild_id, player_id, raid_id)
  );

  CREATE TABLE IF NOT EXISTS raid_personal_bests (
    guild_id text NOT NULL,
    player_id text NOT NULL,
    raid_id text NOT NULL,
    best_score integer NOT NULL DEFAULT 0,
    achieved_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, player_id, raid_id)
  );

  CREATE TABLE IF NOT EXISTS tb_results (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    event_id text NOT NULL UNIQUE,
    tb_type text,
    total_score text,
    stars integer,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS tb_player_results (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    event_id text NOT NULL,
    player_id text NOT NULL,
    player_name text NOT NULL,
    deploys integer NOT NULL DEFAULT 0,
    platoons integer NOT NULL DEFAULT 0,
    waves_cleared integer NOT NULL DEFAULT 0,
    score_contribution text DEFAULT '0',
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(guild_id, event_id, player_id)
  );
  CREATE INDEX IF NOT EXISTS idx_tb_player_guild ON tb_player_results(guild_id, event_id);

  CREATE TABLE IF NOT EXISTS tb_deadlines (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    event_id text NOT NULL,
    phase integer NOT NULL,
    deadline_type text NOT NULL,
    deadline_time timestamp NOT NULL,
    set_by text NOT NULL,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(guild_id, event_id, phase, deadline_type)
  );

  CREATE TABLE IF NOT EXISTS tb_personal_bests (
    guild_id text NOT NULL,
    player_id text NOT NULL,
    best_waves integer NOT NULL DEFAULT 0,
    achieved_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (guild_id, player_id)
  );

  CREATE TABLE IF NOT EXISTS tw_results (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    tw_id text NOT NULL UNIQUE,
    score integer NOT NULL DEFAULT 0,
    opponent_score integer NOT NULL DEFAULT 0,
    power integer NOT NULL DEFAULT 0,
    end_time timestamp,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS tw_player_results (
    id SERIAL PRIMARY KEY,
    guild_id text NOT NULL,
    tw_id text NOT NULL,
    player_id text NOT NULL,
    player_name text NOT NULL,
    attacks integer NOT NULL DEFAULT 0,
    wins integer NOT NULL DEFAULT 0,
    losses integer NOT NULL DEFAULT 0,
    losses_with_tm integer NOT NULL DEFAULT 0,
    defense_set boolean NOT NULL DEFAULT false,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(guild_id, tw_id, player_id)
  );
  CREATE INDEX IF NOT EXISTS idx_tw_player_guild ON tw_player_results(guild_id, tw_id);

  CREATE TABLE IF NOT EXISTS fleet_shard_members (
    id SERIAL PRIMARY KEY,
    discord_id text NOT NULL,
    server_id text NOT NULL,
    payout_hour integer NOT NULL,
    payout_minute integer NOT NULL,
    timezone text NOT NULL DEFAULT 'UTC',
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(discord_id, server_id)
  );
  CREATE INDEX IF NOT EXISTS idx_fleet_shard_server ON fleet_shard_members(server_id);
`

export const ALTER_GUILD_CHANNELS_QUERY = `
  ALTER TABLE guildMessageChannels ADD COLUMN IF NOT EXISTS welcome_channel_id text;
  ALTER TABLE guildMessageChannels ADD COLUMN IF NOT EXISTS welcome_role_id text;
  ALTER TABLE guildMessageChannels ADD COLUMN IF NOT EXISTS warning_channel_id text;
`
