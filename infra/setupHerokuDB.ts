import { Client } from "pg"
import { CREATE_TABLES_QUERY, ALTER_GUILD_CHANNELS_QUERY } from "./db-schema"

const initializeHerokuDatabase = async (): Promise<void> => {
  const cleanupTriggersQuery = `
    -- Ticket violations cleanup (>3 months)
    CREATE OR REPLACE FUNCTION delete_old_ticket_violations() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM ticketViolations
      WHERE date < NOW() - INTERVAL '3 months';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_violations ON ticketViolations;
    CREATE TRIGGER cleanup_old_violations
      AFTER INSERT ON ticketViolations
      EXECUTE PROCEDURE delete_old_ticket_violations();

    -- Warnings cleanup (>6 months)
    CREATE OR REPLACE FUNCTION delete_old_warnings() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM warnings
      WHERE created_at < NOW() - INTERVAL '6 months';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_warnings ON warnings;
    CREATE TRIGGER cleanup_old_warnings
      AFTER INSERT ON warnings
      EXECUTE PROCEDURE delete_old_warnings();

    -- Raid results cleanup (>3 months)
    CREATE OR REPLACE FUNCTION delete_old_raid_results() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM raid_results
      WHERE created_at < NOW() - INTERVAL '3 months';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_raid_results ON raid_results;
    CREATE TRIGGER cleanup_old_raid_results
      AFTER INSERT ON raid_results
      EXECUTE PROCEDURE delete_old_raid_results();

    -- TB results cleanup (>3 months)
    CREATE OR REPLACE FUNCTION delete_old_tb_results() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM tb_results
      WHERE created_at < NOW() - INTERVAL '3 months';
      DELETE FROM tb_player_results
      WHERE created_at < NOW() - INTERVAL '3 months';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_tb_results ON tb_results;
    CREATE TRIGGER cleanup_old_tb_results
      AFTER INSERT ON tb_results
      EXECUTE PROCEDURE delete_old_tb_results();

    -- TW results cleanup (>3 months)
    CREATE OR REPLACE FUNCTION delete_old_tw_results() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM tw_results
      WHERE created_at < NOW() - INTERVAL '3 months';
      DELETE FROM tw_player_results
      WHERE created_at < NOW() - INTERVAL '3 months';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_tw_results ON tw_results;
    CREATE TRIGGER cleanup_old_tw_results
      AFTER INSERT ON tw_results
      EXECUTE PROCEDURE delete_old_tw_results();

    -- TB deadlines cleanup (>1 month)
    CREATE OR REPLACE FUNCTION delete_old_tb_deadlines() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      DELETE FROM tb_deadlines
      WHERE created_at < NOW() - INTERVAL '1 month';
      RETURN NULL;
    END;
    $$;
    DROP TRIGGER IF EXISTS cleanup_old_tb_deadlines ON tb_deadlines;
    CREATE TRIGGER cleanup_old_tb_deadlines
      AFTER INSERT ON tb_deadlines
      EXECUTE PROCEDURE delete_old_tb_deadlines();

    -- Initial cleanup of old records
    DELETE FROM ticketViolations WHERE date < NOW() - INTERVAL '3 months';
    DELETE FROM warnings WHERE created_at < NOW() - INTERVAL '6 months';
    DELETE FROM raid_results WHERE created_at < NOW() - INTERVAL '3 months';
    DELETE FROM tb_results WHERE created_at < NOW() - INTERVAL '3 months';
    DELETE FROM tb_player_results WHERE created_at < NOW() - INTERVAL '3 months';
    DELETE FROM tw_results WHERE created_at < NOW() - INTERVAL '3 months';
    DELETE FROM tw_player_results WHERE created_at < NOW() - INTERVAL '3 months';
    DELETE FROM tb_deadlines WHERE created_at < NOW() - INTERVAL '1 month';
  `

  const client = new Client({
    connectionString: process.env.PG_DATABASE_URL,
    ssl: {
      rejectUnauthorized: false,
    },
  })

  try {
    await client.connect()
    // Create all tables
    await client.query(CREATE_TABLES_QUERY)
    // Alter existing tables (add new columns if missing)
    await client.query(ALTER_GUILD_CHANNELS_QUERY)
    // Create cleanup triggers
    await client.query(cleanupTriggersQuery)
    console.log("Heroku database tables created successfully.")
  } catch (error) {
    console.error("Error creating Heroku database tables:", error)
  } finally {
    await client.end()
  }
}

;(async () => {
  try {
    await initializeHerokuDatabase()
    console.log("Heroku database initialization complete.")
  } catch (error) {
    console.error("Error during Heroku database initialization:", error)
  }
})()
