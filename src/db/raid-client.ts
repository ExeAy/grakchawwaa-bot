import { Pool, QueryResult, QueryResultRow } from "pg"

export interface RaidResultRow extends QueryResultRow {
  id: number
  guild_id: string
  raid_id: string
  raid_instance_id: string
  end_time: Date
  member_results: Record<string, { progress: number; rank: number; attempts?: number }>
  created_at: Date
}

export interface RaidGoalRow extends QueryResultRow {
  id: number
  guild_id: string
  player_id: string | null
  raid_id: string
  goal_score: number
  set_by: string
  created_at: Date
}

export interface RaidPersonalBestRow extends QueryResultRow {
  guild_id: string
  player_id: string
  raid_id: string
  best_score: number
  achieved_at: Date
}

const QUERIES = {
  UPSERT_RAID_RESULT: `
    INSERT INTO raid_results (guild_id, raid_id, raid_instance_id, end_time, member_results)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (raid_instance_id) DO NOTHING;
  `,
  GET_RECENT_RAIDS: `
    SELECT * FROM raid_results
    WHERE guild_id = $1
    ORDER BY end_time DESC
    LIMIT $2;
  `,
  UPSERT_GOAL: `
    INSERT INTO raid_goals (guild_id, player_id, raid_id, goal_score, set_by)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (guild_id, player_id, raid_id) DO UPDATE
    SET goal_score = $4, set_by = $5;
  `,
  GET_GOALS: `
    SELECT * FROM raid_goals WHERE guild_id = $1 AND raid_id = $2;
  `,
  GET_GUILD_WIDE_GOAL: `
    SELECT * FROM raid_goals WHERE guild_id = $1 AND player_id IS NULL AND raid_id = $2;
  `,
  UPSERT_PERSONAL_BEST: `
    INSERT INTO raid_personal_bests (guild_id, player_id, raid_id, best_score, achieved_at)
    VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
    ON CONFLICT (guild_id, player_id, raid_id) DO UPDATE
    SET best_score = GREATEST(raid_personal_bests.best_score, $4),
        achieved_at = CASE WHEN $4 > raid_personal_bests.best_score THEN CURRENT_TIMESTAMP ELSE raid_personal_bests.achieved_at END;
  `,
  GET_PERSONAL_BEST: `
    SELECT * FROM raid_personal_bests
    WHERE guild_id = $1 AND player_id = $2 AND raid_id = $3;
  `,
  GET_ALL_PERSONAL_BESTS: `
    SELECT * FROM raid_personal_bests
    WHERE guild_id = $1 AND raid_id = $2;
  `,
} as const

export class RaidPGClient {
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

  public async upsertRaidResult(
    guildId: string,
    raidId: string,
    raidInstanceId: string,
    endTime: Date,
    memberResults: Record<string, { progress: number; rank: number; attempts?: number }>,
  ): Promise<boolean> {
    if (!guildId || !raidId || !raidInstanceId) {
      console.error("Invalid raid result data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_RAID_RESULT, [
        guildId,
        raidId,
        raidInstanceId,
        endTime,
        JSON.stringify(memberResults),
      ])
      return true
    } catch (error) {
      console.error("Error upserting raid result:", error)
      return false
    }
  }

  public async getRecentRaids(
    guildId: string,
    limit: number = 5,
  ): Promise<RaidResultRow[]> {
    if (!guildId) {
      return []
    }

    try {
      const result = await this.query<RaidResultRow>(QUERIES.GET_RECENT_RAIDS, [
        guildId,
        limit,
      ])
      return result.rows
    } catch (error) {
      console.error("Error getting recent raids:", error)
      return []
    }
  }

  public async upsertGoal(
    guildId: string,
    playerId: string | null,
    raidId: string,
    goalScore: number,
    setBy: string,
  ): Promise<boolean> {
    if (!guildId || !raidId || goalScore < 0) {
      console.error("Invalid raid goal data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_GOAL, [
        guildId,
        playerId,
        raidId,
        goalScore,
        setBy,
      ])
      return true
    } catch (error) {
      console.error("Error upserting raid goal:", error)
      return false
    }
  }

  public async getGoals(guildId: string, raidId: string): Promise<RaidGoalRow[]> {
    if (!guildId || !raidId) {
      return []
    }

    try {
      const result = await this.query<RaidGoalRow>(QUERIES.GET_GOALS, [guildId, raidId])
      return result.rows
    } catch (error) {
      console.error("Error getting raid goals:", error)
      return []
    }
  }

  public async getGuildWideGoal(
    guildId: string,
    raidId: string,
  ): Promise<RaidGoalRow | null> {
    if (!guildId || !raidId) {
      return null
    }

    try {
      const result = await this.query<RaidGoalRow>(QUERIES.GET_GUILD_WIDE_GOAL, [
        guildId,
        raidId,
      ])
      return result.rows[0] ?? null
    } catch (error) {
      console.error("Error getting guild-wide raid goal:", error)
      return null
    }
  }

  public async upsertPersonalBest(
    guildId: string,
    playerId: string,
    raidId: string,
    score: number,
  ): Promise<boolean> {
    if (!guildId || !playerId || !raidId) {
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_PERSONAL_BEST, [
        guildId,
        playerId,
        raidId,
        score,
      ])
      return true
    } catch (error) {
      console.error("Error upserting raid personal best:", error)
      return false
    }
  }

  public async getPersonalBest(
    guildId: string,
    playerId: string,
    raidId: string,
  ): Promise<RaidPersonalBestRow | null> {
    if (!guildId || !playerId || !raidId) {
      return null
    }

    try {
      const result = await this.query<RaidPersonalBestRow>(QUERIES.GET_PERSONAL_BEST, [
        guildId,
        playerId,
        raidId,
      ])
      return result.rows[0] ?? null
    } catch (error) {
      console.error("Error getting raid personal best:", error)
      return null
    }
  }

  public async getAllPersonalBests(
    guildId: string,
    raidId: string,
  ): Promise<RaidPersonalBestRow[]> {
    if (!guildId || !raidId) {
      return []
    }

    try {
      const result = await this.query<RaidPersonalBestRow>(
        QUERIES.GET_ALL_PERSONAL_BESTS,
        [guildId, raidId],
      )
      return result.rows
    } catch (error) {
      console.error("Error getting all raid personal bests:", error)
      return []
    }
  }
}
