import { Pool, QueryResult, QueryResultRow } from "pg"

export interface FleetShardMemberRow extends QueryResultRow {
  id: number
  discord_id: string
  server_id: string
  payout_hour: number
  payout_minute: number
  timezone: string
  created_at: Date
}

const QUERIES = {
  REGISTER_PAYOUT: `
    INSERT INTO fleet_shard_members (discord_id, server_id, payout_hour, payout_minute, timezone)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (discord_id, server_id) DO UPDATE
    SET payout_hour = $3, payout_minute = $4, timezone = $5;
  `,
  UNREGISTER_PAYOUT: `
    DELETE FROM fleet_shard_members WHERE discord_id = $1 AND server_id = $2;
  `,
  GET_SERVER_MEMBERS: `
    SELECT * FROM fleet_shard_members
    WHERE server_id = $1
    ORDER BY payout_hour, payout_minute;
  `,
  GET_ALL_MEMBERS: `
    SELECT * FROM fleet_shard_members;
  `,
} as const

export class FleetShardPGClient {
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

  public async registerPayout(
    discordId: string,
    serverId: string,
    payoutHour: number,
    payoutMinute: number,
    timezone: string = "UTC",
  ): Promise<boolean> {
    if (!discordId || !serverId || payoutHour < 0 || payoutHour > 23 || payoutMinute < 0 || payoutMinute > 59) {
      console.error("Invalid payout data")
      return false
    }

    try {
      await this.query(QUERIES.REGISTER_PAYOUT, [
        discordId, serverId, payoutHour, payoutMinute, timezone,
      ])
      return true
    } catch (error) {
      console.error("Error registering payout:", error)
      return false
    }
  }

  public async unregisterPayout(discordId: string, serverId: string): Promise<boolean> {
    if (!discordId || !serverId) {
      console.error("Invalid discord or server ID")
      return false
    }

    try {
      await this.query(QUERIES.UNREGISTER_PAYOUT, [discordId, serverId])
      return true
    } catch (error) {
      console.error("Error unregistering payout:", error)
      return false
    }
  }

  public async getServerMembers(serverId: string): Promise<FleetShardMemberRow[]> {
    if (!serverId) return []

    try {
      const result = await this.query<FleetShardMemberRow>(QUERIES.GET_SERVER_MEMBERS, [serverId])
      return result.rows
    } catch (error) {
      console.error("Error getting server members:", error)
      return []
    }
  }

  public async getAllMembers(): Promise<FleetShardMemberRow[]> {
    try {
      const result = await this.query<FleetShardMemberRow>(QUERIES.GET_ALL_MEMBERS)
      return result.rows
    } catch (error) {
      console.error("Error getting all fleet shard members:", error)
      return []
    }
  }
}
