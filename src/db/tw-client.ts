import { Pool, QueryResult, QueryResultRow } from "pg"

export interface TWResultRow extends QueryResultRow {
  id: number
  guild_id: string
  tw_id: string
  score: number
  opponent_score: number
  power: number
  end_time: Date | null
  created_at: Date
}

export interface TWPlayerResultRow extends QueryResultRow {
  id: number
  guild_id: string
  tw_id: string
  player_id: string
  player_name: string
  attacks: number
  wins: number
  losses: number
  losses_with_tm: number
  defense_set: boolean
  created_at: Date
}

const QUERIES = {
  UPSERT_TW_RESULT: `
    INSERT INTO tw_results (guild_id, tw_id, score, opponent_score, power, end_time)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (tw_id) DO UPDATE
    SET score = $3, opponent_score = $4, power = $5, end_time = $6;
  `,
  GET_RECENT_TWS: `
    SELECT * FROM tw_results
    WHERE guild_id = $1
    ORDER BY end_time DESC NULLS LAST
    LIMIT $2;
  `,
  UPSERT_PLAYER_RESULT: `
    INSERT INTO tw_player_results (guild_id, tw_id, player_id, player_name, attacks, wins, losses, losses_with_tm, defense_set)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (guild_id, tw_id, player_id) DO UPDATE
    SET attacks = $5, wins = $6, losses = $7, losses_with_tm = $8, defense_set = $9;
  `,
  GET_PLAYER_RESULTS: `
    SELECT * FROM tw_player_results
    WHERE guild_id = $1 AND tw_id = $2
    ORDER BY attacks DESC, wins DESC;
  `,
} as const

export class TWPGClient {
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

  public async upsertTWResult(
    guildId: string,
    twId: string,
    score: number,
    opponentScore: number,
    power: number,
    endTime: Date | null,
  ): Promise<boolean> {
    if (!guildId || !twId) {
      console.error("Invalid TW result data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_TW_RESULT, [
        guildId, twId, score, opponentScore, power, endTime,
      ])
      return true
    } catch (error) {
      console.error("Error upserting TW result:", error)
      return false
    }
  }

  public async getRecentTWs(guildId: string, limit: number = 5): Promise<TWResultRow[]> {
    if (!guildId) return []

    try {
      const result = await this.query<TWResultRow>(QUERIES.GET_RECENT_TWS, [guildId, limit])
      return result.rows
    } catch (error) {
      console.error("Error getting recent TWs:", error)
      return []
    }
  }

  public async upsertPlayerResult(
    guildId: string,
    twId: string,
    playerId: string,
    playerName: string,
    attacks: number,
    wins: number,
    losses: number,
    lossesWithTm: number,
    defenseSet: boolean,
  ): Promise<boolean> {
    if (!guildId || !twId || !playerId) {
      console.error("Invalid TW player result data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_PLAYER_RESULT, [
        guildId, twId, playerId, playerName, attacks, wins, losses, lossesWithTm, defenseSet,
      ])
      return true
    } catch (error) {
      console.error("Error upserting TW player result:", error)
      return false
    }
  }

  public async getPlayerResults(guildId: string, twId: string): Promise<TWPlayerResultRow[]> {
    if (!guildId || !twId) return []

    try {
      const result = await this.query<TWPlayerResultRow>(QUERIES.GET_PLAYER_RESULTS, [guildId, twId])
      return result.rows
    } catch (error) {
      console.error("Error getting TW player results:", error)
      return []
    }
  }
}
