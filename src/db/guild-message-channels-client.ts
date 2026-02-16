import { Pool, QueryResult, QueryResultRow } from "pg"

export interface GuildChannelRow extends QueryResultRow {
  guild_id: string
  ticket_collection_channel_id: string
  next_ticket_collection_refresh_time: string
  ticket_reminder_channel_id: string | null
  anniversary_channel_id: string | null
  welcome_channel_id: string | null
  welcome_role_id: string | null
  warning_channel_id: string | null
}

const QUERIES = {
  REGISTER_TICKET_COLLECTION_CHANNEL: `
    INSERT INTO guildMessageChannels (guild_id, ticket_collection_channel_id, next_ticket_collection_refresh_time, ticket_reminder_channel_id)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id) DO UPDATE
    SET ticket_collection_channel_id = EXCLUDED.ticket_collection_channel_id,
        next_ticket_collection_refresh_time = EXCLUDED.next_ticket_collection_refresh_time,
        ticket_reminder_channel_id = COALESCE(
          EXCLUDED.ticket_reminder_channel_id,
          guildMessageChannels.ticket_reminder_channel_id
        );
  `,
  REGISTER_ANNIVERSARY_CHANNEL: `
    INSERT INTO guildMessageChannels (guild_id, anniversary_channel_id)
    VALUES ($1, $2)
    ON CONFLICT (guild_id) DO UPDATE
    SET anniversary_channel_id = $2;
  `,
  UNREGISTER_ANNIVERSARY_CHANNEL: `
    UPDATE guildMessageChannels
    SET anniversary_channel_id = NULL
    WHERE guild_id = $1;
  `,
  REGISTER_WELCOME_CHANNEL: `
    INSERT INTO guildMessageChannels (guild_id, welcome_channel_id, welcome_role_id)
    VALUES ($1, $2, $3)
    ON CONFLICT (guild_id) DO UPDATE
    SET welcome_channel_id = $2, welcome_role_id = $3;
  `,
  UNREGISTER_WELCOME_CHANNEL: `
    UPDATE guildMessageChannels
    SET welcome_channel_id = NULL, welcome_role_id = NULL
    WHERE guild_id = $1;
  `,
  REGISTER_WARNING_CHANNEL: `
    INSERT INTO guildMessageChannels (guild_id, warning_channel_id)
    VALUES ($1, $2)
    ON CONFLICT (guild_id) DO UPDATE
    SET warning_channel_id = $2;
  `,
  GET_GUILD_MESSAGE_CHANNELS: `
    SELECT guild_id, ticket_collection_channel_id, next_ticket_collection_refresh_time,
           ticket_reminder_channel_id, anniversary_channel_id,
           welcome_channel_id, welcome_role_id, warning_channel_id
    FROM guildMessageChannels
    WHERE guild_id = $1;
  `,
  GET_ALL_GUILDS: `
    SELECT guild_id, ticket_collection_channel_id, next_ticket_collection_refresh_time,
           ticket_reminder_channel_id, anniversary_channel_id,
           welcome_channel_id, welcome_role_id, warning_channel_id
    FROM guildMessageChannels;
  `,
  UNREGISTER_CHANNEL: `
    DELETE FROM guildMessageChannels
    WHERE guild_id = $1;
  `,
} as const

export class GuildMessageChannelsClient {
  private pool: Pool

  constructor(pool: Pool) {
    this.pool = pool
  }

  private async query<T extends QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>> {
    const client = await this.pool.connect()
    try {
      return await client.query<T>(text, params)
    } finally {
      client.release()
    }
  }

  public async registerTicketCollectionChannel(
    guildId: string,
    channelId: string,
    nextRefreshTime: string,
    reminderChannelId?: string | null,
  ): Promise<boolean> {
    if (!guildId || !channelId || !nextRefreshTime) {
      console.error("Invalid guild, channel ID, or refresh time")
      return false
    }

    try {
      await this.query(QUERIES.REGISTER_TICKET_COLLECTION_CHANNEL, [
        guildId,
        channelId,
        nextRefreshTime,
        reminderChannelId ?? null,
      ])
      return true
    } catch (error) {
      console.error("Error registering ticket collection channel:", error)
      return false
    }
  }

  public async registerAnniversaryChannel(
    guildId: string,
    channelId: string,
  ): Promise<boolean> {
    if (!guildId || !channelId) {
      console.error("Invalid guild or channel ID")
      return false
    }

    try {
      await this.query(QUERIES.REGISTER_ANNIVERSARY_CHANNEL, [
        guildId,
        channelId,
      ])
      return true
    } catch (error) {
      console.error("Error registering anniversary channel:", error)
      return false
    }
  }

  public async unregisterAnniversaryChannel(guildId: string): Promise<boolean> {
    if (!guildId) {
      console.error("Invalid guild ID")
      return false
    }

    try {
      await this.query(QUERIES.UNREGISTER_ANNIVERSARY_CHANNEL, [guildId])
      return true
    } catch (error) {
      console.error("Error unregistering anniversary channel:", error)
      return false
    }
  }

  public async registerWelcomeChannel(
    guildId: string,
    channelId: string,
    roleId: string,
  ): Promise<boolean> {
    if (!guildId || !channelId || !roleId) {
      console.error("Invalid guild, channel, or role ID")
      return false
    }

    try {
      await this.query(QUERIES.REGISTER_WELCOME_CHANNEL, [
        guildId,
        channelId,
        roleId,
      ])
      return true
    } catch (error) {
      console.error("Error registering welcome channel:", error)
      return false
    }
  }

  public async unregisterWelcomeChannel(guildId: string): Promise<boolean> {
    if (!guildId) {
      console.error("Invalid guild ID")
      return false
    }

    try {
      await this.query(QUERIES.UNREGISTER_WELCOME_CHANNEL, [guildId])
      return true
    } catch (error) {
      console.error("Error unregistering welcome channel:", error)
      return false
    }
  }

  public async registerWarningChannel(
    guildId: string,
    channelId: string,
  ): Promise<boolean> {
    if (!guildId || !channelId) {
      console.error("Invalid guild or channel ID")
      return false
    }

    try {
      await this.query(QUERIES.REGISTER_WARNING_CHANNEL, [guildId, channelId])
      return true
    } catch (error) {
      console.error("Error registering warning channel:", error)
      return false
    }
  }

  public async getAllGuilds(): Promise<GuildChannelRow[]> {
    try {
      const result = await this.query<GuildChannelRow>(QUERIES.GET_ALL_GUILDS)
      return result.rows
    } catch (error) {
      console.error("Error getting all guild ticket collections:", error)
      return []
    }
  }

  public async getGuildMessageChannels(
    guildId: string,
  ): Promise<GuildChannelRow | null> {
    if (!guildId) {
      console.error("Invalid guild ID")
      return null
    }

    try {
      const result = await this.query<GuildChannelRow>(
        QUERIES.GET_GUILD_MESSAGE_CHANNELS,
        [guildId],
      )
      return result.rows[0] || null
    } catch (error) {
      console.error("Error getting guild message channels:", error)
      return null
    }
  }

  public async unregisterTicketCollectionChannel(
    guildId: string,
  ): Promise<boolean> {
    if (!guildId) {
      console.error("Invalid guild ID")
      return false
    }

    try {
      await this.query(QUERIES.UNREGISTER_CHANNEL, [guildId])
      return true
    } catch (error) {
      console.error("Error unregistering ticket collection channel:", error)
      return false
    }
  }
}
