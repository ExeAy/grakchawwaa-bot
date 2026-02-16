import { Pool, QueryResult, QueryResultRow } from "pg"

export interface TBResultRow extends QueryResultRow {
  id: number
  guild_id: string
  event_id: string
  tb_type: string | null
  total_score: string | null
  stars: number | null
  created_at: Date
}

export interface TBPlayerResultRow extends QueryResultRow {
  id: number
  guild_id: string
  event_id: string
  player_id: string
  player_name: string
  deploys: number
  platoons: number
  waves_cleared: number
  score_contribution: string
  created_at: Date
}

export interface TBDeadlineRow extends QueryResultRow {
  id: number
  guild_id: string
  event_id: string
  phase: number
  deadline_type: string
  deadline_time: Date
  set_by: string
  created_at: Date
}

export interface TBPersonalBestRow extends QueryResultRow {
  guild_id: string
  player_id: string
  best_waves: number
  achieved_at: Date
}

const QUERIES = {
  UPSERT_TB_RESULT: `
    INSERT INTO tb_results (guild_id, event_id, tb_type, total_score, stars)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (event_id) DO UPDATE
    SET total_score = $4, stars = $5;
  `,
  GET_RECENT_TB_RESULTS: `
    SELECT * FROM tb_results
    WHERE guild_id = $1
    ORDER BY created_at DESC
    LIMIT $2;
  `,
  UPSERT_PLAYER_RESULT: `
    INSERT INTO tb_player_results (guild_id, event_id, player_id, player_name, deploys, platoons, waves_cleared, score_contribution)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (guild_id, event_id, player_id) DO UPDATE
    SET deploys = $5, platoons = $6, waves_cleared = $7, score_contribution = $8;
  `,
  GET_PLAYER_RESULTS: `
    SELECT * FROM tb_player_results
    WHERE guild_id = $1 AND event_id = $2
    ORDER BY waves_cleared DESC, deploys DESC;
  `,
  SET_DEADLINE: `
    INSERT INTO tb_deadlines (guild_id, event_id, phase, deadline_type, deadline_time, set_by)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (guild_id, event_id, phase, deadline_type) DO UPDATE
    SET deadline_time = $5, set_by = $6;
  `,
  GET_DEADLINES: `
    SELECT * FROM tb_deadlines
    WHERE guild_id = $1 AND event_id = $2
    ORDER BY phase, deadline_type;
  `,
  GET_UPCOMING_DEADLINES: `
    SELECT * FROM tb_deadlines
    WHERE guild_id = $1
      AND deadline_time > NOW()
      AND deadline_time <= NOW() + make_interval(hours => $2)
    ORDER BY deadline_time;
  `,
  UPSERT_PERSONAL_BEST: `
    INSERT INTO tb_personal_bests (guild_id, player_id, best_waves, achieved_at)
    VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
    ON CONFLICT (guild_id, player_id) DO UPDATE
    SET best_waves = GREATEST(tb_personal_bests.best_waves, $3),
        achieved_at = CASE WHEN $3 > tb_personal_bests.best_waves THEN CURRENT_TIMESTAMP ELSE tb_personal_bests.achieved_at END;
  `,
  GET_PERSONAL_BEST: `
    SELECT * FROM tb_personal_bests
    WHERE guild_id = $1 AND player_id = $2;
  `,
  GET_ALL_PERSONAL_BESTS: `
    SELECT * FROM tb_personal_bests
    WHERE guild_id = $1;
  `,
} as const

export class TBPGClient {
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

  public async upsertTBResult(
    guildId: string,
    eventId: string,
    tbType: string | null,
    totalScore: string | null,
    stars: number | null,
  ): Promise<boolean> {
    if (!guildId || !eventId) {
      console.error("Invalid TB result data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_TB_RESULT, [guildId, eventId, tbType, totalScore, stars])
      return true
    } catch (error) {
      console.error("Error upserting TB result:", error)
      return false
    }
  }

  public async getRecentTBResults(guildId: string, limit: number = 5): Promise<TBResultRow[]> {
    if (!guildId) return []

    try {
      const result = await this.query<TBResultRow>(QUERIES.GET_RECENT_TB_RESULTS, [guildId, limit])
      return result.rows
    } catch (error) {
      console.error("Error getting recent TB results:", error)
      return []
    }
  }

  public async upsertPlayerResult(
    guildId: string,
    eventId: string,
    playerId: string,
    playerName: string,
    deploys: number,
    platoons: number,
    wavesCleared: number,
    scoreContribution: string,
  ): Promise<boolean> {
    if (!guildId || !eventId || !playerId) {
      console.error("Invalid TB player result data")
      return false
    }

    try {
      await this.query(QUERIES.UPSERT_PLAYER_RESULT, [
        guildId, eventId, playerId, playerName, deploys, platoons, wavesCleared, scoreContribution,
      ])
      return true
    } catch (error) {
      console.error("Error upserting TB player result:", error)
      return false
    }
  }

  public async getPlayerResults(guildId: string, eventId: string): Promise<TBPlayerResultRow[]> {
    if (!guildId || !eventId) return []

    try {
      const result = await this.query<TBPlayerResultRow>(QUERIES.GET_PLAYER_RESULTS, [guildId, eventId])
      return result.rows
    } catch (error) {
      console.error("Error getting TB player results:", error)
      return []
    }
  }

  public async setDeadline(
    guildId: string,
    eventId: string,
    phase: number,
    deadlineType: string,
    deadlineTime: Date,
    setBy: string,
  ): Promise<boolean> {
    if (!guildId || !eventId || !deadlineType) {
      console.error("Invalid TB deadline data")
      return false
    }

    try {
      await this.query(QUERIES.SET_DEADLINE, [guildId, eventId, phase, deadlineType, deadlineTime, setBy])
      return true
    } catch (error) {
      console.error("Error setting TB deadline:", error)
      return false
    }
  }

  public async getDeadlines(guildId: string, eventId: string): Promise<TBDeadlineRow[]> {
    if (!guildId || !eventId) return []

    try {
      const result = await this.query<TBDeadlineRow>(QUERIES.GET_DEADLINES, [guildId, eventId])
      return result.rows
    } catch (error) {
      console.error("Error getting TB deadlines:", error)
      return []
    }
  }

  public async getUpcomingDeadlines(guildId: string, hoursAhead: number = 2): Promise<TBDeadlineRow[]> {
    if (!guildId) return []

    try {
      const result = await this.query<TBDeadlineRow>(QUERIES.GET_UPCOMING_DEADLINES, [guildId, hoursAhead])
      return result.rows
    } catch (error) {
      console.error("Error getting upcoming TB deadlines:", error)
      return []
    }
  }

  public async upsertPersonalBest(guildId: string, playerId: string, waves: number): Promise<boolean> {
    if (!guildId || !playerId) return false

    try {
      await this.query(QUERIES.UPSERT_PERSONAL_BEST, [guildId, playerId, waves])
      return true
    } catch (error) {
      console.error("Error upserting TB personal best:", error)
      return false
    }
  }

  public async getPersonalBest(guildId: string, playerId: string): Promise<TBPersonalBestRow | null> {
    if (!guildId || !playerId) return null

    try {
      const result = await this.query<TBPersonalBestRow>(QUERIES.GET_PERSONAL_BEST, [guildId, playerId])
      return result.rows[0] ?? null
    } catch (error) {
      console.error("Error getting TB personal best:", error)
      return null
    }
  }

  public async getAllPersonalBests(guildId: string): Promise<TBPersonalBestRow[]> {
    if (!guildId) return []

    try {
      const result = await this.query<TBPersonalBestRow>(QUERIES.GET_ALL_PERSONAL_BESTS, [guildId])
      return result.rows
    } catch (error) {
      console.error("Error getting all TB personal bests:", error)
      return []
    }
  }
}
