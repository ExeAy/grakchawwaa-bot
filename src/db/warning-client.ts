import { Pool, QueryResult, QueryResultRow } from "pg"

export interface WarningRow extends QueryResultRow {
  id: number
  guild_id: string
  player_id: string
  player_name: string
  discord_id: string | null
  warning_type: string
  severity: number
  reason: string
  is_auto: boolean
  created_at: Date
  created_by: string | null
}

export type WarningType =
  | "TICKETS"
  | "RAID"
  | "TB_DEPLOY"
  | "TB_PLATOON"
  | "TB_DEADLINE"
  | "TW_JOIN"
  | "TW_DEFENSE"
  | "TW_ATTACK"
  | "MANUAL"

const QUERIES = {
  ADD_WARNING: `
    INSERT INTO warnings (guild_id, player_id, player_name, discord_id, warning_type, severity, reason, is_auto, created_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *;
  `,
  GET_WARNINGS_FOR_PLAYER: `
    SELECT * FROM warnings
    WHERE guild_id = $1 AND player_id = $2
    ORDER BY created_at DESC
    LIMIT $3 OFFSET $4;
  `,
  COUNT_WARNINGS_FOR_PLAYER: `
    SELECT COUNT(*)::integer as count FROM warnings
    WHERE guild_id = $1 AND player_id = $2;
  `,
  DELETE_WARNING: `
    DELETE FROM warnings WHERE id = $1 AND guild_id = $2 RETURNING *;
  `,
  GET_WARNINGS_BY_TYPE: `
    SELECT * FROM warnings
    WHERE guild_id = $1 AND warning_type = $2
      AND created_at >= NOW() - make_interval(days => $3)
    ORDER BY created_at DESC;
  `,
  GET_RECENT_WARNINGS: `
    SELECT * FROM warnings
    WHERE guild_id = $1
      AND created_at >= NOW() - make_interval(days => $2)
    ORDER BY created_at DESC
    LIMIT 50;
  `,
} as const

export class WarningPGClient {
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

  public async addWarning(
    guildId: string,
    playerId: string,
    playerName: string,
    discordId: string | null,
    warningType: WarningType,
    severity: number,
    reason: string,
    isAuto: boolean,
    createdBy: string | null,
  ): Promise<WarningRow | null> {
    if (!guildId || !playerId || !warningType || !reason) {
      console.error("Invalid warning data")
      return null
    }

    try {
      const result = await this.query<WarningRow>(QUERIES.ADD_WARNING, [
        guildId,
        playerId,
        playerName,
        discordId,
        warningType,
        severity,
        reason,
        isAuto,
        createdBy,
      ])
      return result.rows[0] ?? null
    } catch (error) {
      console.error("Error adding warning:", error)
      return null
    }
  }

  public async getWarningsForPlayer(
    guildId: string,
    playerId: string,
    limit: number = 10,
    offset: number = 0,
  ): Promise<WarningRow[]> {
    if (!guildId || !playerId) {
      console.error("Invalid guild or player ID")
      return []
    }

    try {
      const result = await this.query<WarningRow>(QUERIES.GET_WARNINGS_FOR_PLAYER, [
        guildId,
        playerId,
        limit,
        offset,
      ])
      return result.rows
    } catch (error) {
      console.error("Error getting warnings for player:", error)
      return []
    }
  }

  public async countWarningsForPlayer(
    guildId: string,
    playerId: string,
  ): Promise<number> {
    if (!guildId || !playerId) {
      return 0
    }

    try {
      const result = await this.query<{ count: number }>(
        QUERIES.COUNT_WARNINGS_FOR_PLAYER,
        [guildId, playerId],
      )
      return result.rows[0]?.count ?? 0
    } catch (error) {
      console.error("Error counting warnings:", error)
      return 0
    }
  }

  public async deleteWarning(id: number, guildId: string): Promise<boolean> {
    if (!id || !guildId) {
      console.error("Invalid warning ID or guild ID")
      return false
    }

    try {
      const result = await this.query<WarningRow>(QUERIES.DELETE_WARNING, [id, guildId])
      return result.rowCount !== null && result.rowCount > 0
    } catch (error) {
      console.error("Error deleting warning:", error)
      return false
    }
  }

  public async getWarningsByType(
    guildId: string,
    warningType: WarningType,
    days: number = 30,
  ): Promise<WarningRow[]> {
    if (!guildId || !warningType) {
      return []
    }

    try {
      const result = await this.query<WarningRow>(QUERIES.GET_WARNINGS_BY_TYPE, [
        guildId,
        warningType,
        days,
      ])
      return result.rows
    } catch (error) {
      console.error("Error getting warnings by type:", error)
      return []
    }
  }

  public async getRecentWarnings(
    guildId: string,
    days: number = 30,
  ): Promise<WarningRow[]> {
    if (!guildId) {
      return []
    }

    try {
      const result = await this.query<WarningRow>(QUERIES.GET_RECENT_WARNINGS, [
        guildId,
        days,
      ])
      return result.rows
    } catch (error) {
      console.error("Error getting recent warnings:", error)
      return []
    }
  }
}
