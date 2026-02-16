/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  RaidPGClient,
  RaidResultRow,
  RaidGoalRow,
  RaidPersonalBestRow,
} from "../raid-client"

const originalConsoleLog = console.log
const originalConsoleError = console.error

beforeAll(() => {
  console.log = jest.fn()
  console.error = jest.fn()
})

afterEach(() => {
  ;(console.log as jest.Mock).mockClear()
  ;(console.error as jest.Mock).mockClear()
})

afterAll(() => {
  console.log = originalConsoleLog
  console.error = originalConsoleError
})

describe("RaidPGClient", () => {
  let mockQuery: jest.Mock
  let mockRelease: jest.Mock
  let mockPool: any
  let client: RaidPGClient

  beforeEach(() => {
    mockQuery = jest.fn()
    mockRelease = jest.fn()
    mockPool = {
      connect: jest.fn().mockResolvedValue({
        query: mockQuery,
        release: mockRelease,
      }),
    } as any

    client = new RaidPGClient(mockPool)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe("upsertRaidResult", () => {
    it("should return true on successful upsert with valid data", async () => {
      // Arrange
      const endTime = new Date("2026-02-16T12:00:00Z")
      const memberResults = {
        player1: { progress: 5000000, rank: 1 },
        player2: { progress: 3000000, rank: 2, attempts: 4 },
      }

      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.upsertRaidResult(
        "guild123",
        "raid_krayt",
        "instance_abc",
        endTime,
        memberResults,
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO raid_results"),
        [
          "guild123",
          "raid_krayt",
          "instance_abc",
          endTime,
          JSON.stringify(memberResults),
        ],
      )
      expect(mockRelease).toHaveBeenCalledTimes(1)
    })

    it("should return false when guildId is empty", async () => {
      // Act
      const result = await client.upsertRaidResult(
        "",
        "raid_krayt",
        "instance_abc",
        new Date(),
        {},
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid result data")
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return false when raidId is empty", async () => {
      // Act
      const result = await client.upsertRaidResult(
        "guild123",
        "",
        "instance_abc",
        new Date(),
        {},
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid result data")
    })

    it("should return false when raidInstanceId is empty", async () => {
      // Act
      const result = await client.upsertRaidResult(
        "guild123",
        "raid_krayt",
        "",
        new Date(),
        {},
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid result data")
    })

    it("should return false on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.upsertRaidResult(
        "guild123",
        "raid_krayt",
        "instance_abc",
        new Date(),
        { player1: { progress: 100, rank: 1 } },
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Error upserting raid result:",
        expect.any(Error),
      )
    })
  })

  describe("getRecentRaids", () => {
    it("should return raid results sorted by end_time DESC", async () => {
      // Arrange
      const mockRows: RaidResultRow[] = [
        {
          id: 2,
          guild_id: "guild123",
          raid_id: "raid_krayt",
          raid_instance_id: "instance_2",
          end_time: new Date("2026-02-16T14:00:00Z"),
          member_results: { player1: { progress: 6000000, rank: 1 } },
          created_at: new Date(),
        },
        {
          id: 1,
          guild_id: "guild123",
          raid_id: "raid_krayt",
          raid_instance_id: "instance_1",
          end_time: new Date("2026-02-15T14:00:00Z"),
          member_results: { player1: { progress: 5000000, rank: 1 } },
          created_at: new Date(),
        },
      ]

      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 2 })

      // Act
      const result = await client.getRecentRaids("guild123", 5)

      // Assert
      expect(result).toEqual(mockRows)
      expect(result.length).toBe(2)
      expect(result[0]!.end_time.getTime()).toBeGreaterThan(
        result[1]!.end_time.getTime(),
      )
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY end_time DESC"),
        ["guild123", 5],
      )
    })

    it("should return empty array when guildId is empty", async () => {
      // Act
      const result = await client.getRecentRaids("")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should use default limit of 5", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 0 })

      // Act
      await client.getRecentRaids("guild123")

      // Assert
      expect(mockQuery).toHaveBeenCalledWith(expect.any(String), [
        "guild123",
        5,
      ])
    })

    it("should return empty array on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.getRecentRaids("guild123")

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith(
        "Error getting recent raids:",
        expect.any(Error),
      )
    })
  })

  describe("upsertGoal", () => {
    it("should return true on successful guild-wide goal upsert", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.upsertGoal(
        "guild123",
        null,
        "raid_krayt",
        5000000,
        "admin_user",
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO raid_goals"),
        ["guild123", null, "raid_krayt", 5000000, "admin_user"],
      )
    })

    it("should return true on successful player-specific goal upsert", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.upsertGoal(
        "guild123",
        "player456",
        "raid_krayt",
        3000000,
        "officer_user",
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("ON CONFLICT"),
        ["guild123", "player456", "raid_krayt", 3000000, "officer_user"],
      )
    })

    it("should return false when guildId is empty", async () => {
      // Act
      const result = await client.upsertGoal(
        "",
        null,
        "raid_krayt",
        5000000,
        "admin",
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid goal data")
    })

    it("should return false when raidId is empty", async () => {
      // Act
      const result = await client.upsertGoal(
        "guild123",
        null,
        "",
        5000000,
        "admin",
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid goal data")
    })

    it("should return false when goalScore is negative", async () => {
      // Act
      const result = await client.upsertGoal(
        "guild123",
        null,
        "raid_krayt",
        -1,
        "admin",
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid raid goal data")
    })

    it("should return false on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.upsertGoal(
        "guild123",
        null,
        "raid_krayt",
        5000000,
        "admin",
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Error upserting raid goal:",
        expect.any(Error),
      )
    })
  })

  describe("getPersonalBest", () => {
    it("should return personal best row when found", async () => {
      // Arrange
      const mockRow: RaidPersonalBestRow = {
        guild_id: "guild123",
        player_id: "player456",
        raid_id: "raid_krayt",
        best_score: 7500000,
        achieved_at: new Date("2026-02-10T12:00:00Z"),
      }

      mockQuery.mockResolvedValue({ rows: [mockRow], rowCount: 1 })

      // Act
      const result = await client.getPersonalBest(
        "guild123",
        "player456",
        "raid_krayt",
      )

      // Assert
      expect(result).toEqual(mockRow)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("FROM raid_personal_bests"),
        ["guild123", "player456", "raid_krayt"],
      )
    })

    it("should return null when no personal best exists", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 0 })

      // Act
      const result = await client.getPersonalBest(
        "guild123",
        "player456",
        "raid_krayt",
      )

      // Assert
      expect(result).toBeNull()
    })

    it("should return null when guildId is empty", async () => {
      // Act
      const result = await client.getPersonalBest("", "player456", "raid_krayt")

      // Assert
      expect(result).toBeNull()
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return null when playerId is empty", async () => {
      // Act
      const result = await client.getPersonalBest("guild123", "", "raid_krayt")

      // Assert
      expect(result).toBeNull()
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return null when raidId is empty", async () => {
      // Act
      const result = await client.getPersonalBest("guild123", "player456", "")

      // Assert
      expect(result).toBeNull()
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return null on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.getPersonalBest(
        "guild123",
        "player456",
        "raid_krayt",
      )

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith(
        "Error getting raid personal best:",
        expect.any(Error),
      )
    })
  })

  describe("upsertPersonalBest", () => {
    it("should return true on successful upsert", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.upsertPersonalBest(
        "guild123",
        "player456",
        "raid_krayt",
        8000000,
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO raid_personal_bests"),
        ["guild123", "player456", "raid_krayt", 8000000],
      )
    })

    it("should return false when guildId is empty", async () => {
      // Act
      const result = await client.upsertPersonalBest(
        "",
        "player456",
        "raid_krayt",
        8000000,
      )

      // Assert
      expect(result).toBe(false)
    })

    it("should return false when playerId is empty", async () => {
      // Act
      const result = await client.upsertPersonalBest(
        "guild123",
        "",
        "raid_krayt",
        8000000,
      )

      // Assert
      expect(result).toBe(false)
    })
  })

  describe("getGoals", () => {
    it("should return goals for a guild and raid", async () => {
      // Arrange
      const mockRows: RaidGoalRow[] = [
        {
          id: 1,
          guild_id: "guild123",
          player_id: null,
          raid_id: "raid_krayt",
          goal_score: 5000000,
          set_by: "admin",
          created_at: new Date(),
        },
        {
          id: 2,
          guild_id: "guild123",
          player_id: "player1",
          raid_id: "raid_krayt",
          goal_score: 3000000,
          set_by: "officer",
          created_at: new Date(),
        },
      ]

      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 2 })

      // Act
      const result = await client.getGoals("guild123", "raid_krayt")

      // Assert
      expect(result).toEqual(mockRows)
      expect(result.length).toBe(2)
    })

    it("should return empty array when guildId is empty", async () => {
      // Act
      const result = await client.getGoals("", "raid_krayt")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return empty array when raidId is empty", async () => {
      // Act
      const result = await client.getGoals("guild123", "")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })
  })

  describe("getGuildWideGoal", () => {
    it("should return the guild-wide goal when found", async () => {
      // Arrange
      const mockRow: RaidGoalRow = {
        id: 1,
        guild_id: "guild123",
        player_id: null,
        raid_id: "raid_krayt",
        goal_score: 5000000,
        set_by: "admin",
        created_at: new Date(),
      }

      mockQuery.mockResolvedValue({ rows: [mockRow], rowCount: 1 })

      // Act
      const result = await client.getGuildWideGoal("guild123", "raid_krayt")

      // Assert
      expect(result).toEqual(mockRow)
      expect(result!.player_id).toBeNull()
    })

    it("should return null when no guild-wide goal exists", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 0 })

      // Act
      const result = await client.getGuildWideGoal("guild123", "raid_krayt")

      // Assert
      expect(result).toBeNull()
    })

    it("should return null when guildId is empty", async () => {
      // Act
      const result = await client.getGuildWideGoal("", "raid_krayt")

      // Assert
      expect(result).toBeNull()
    })
  })
})
