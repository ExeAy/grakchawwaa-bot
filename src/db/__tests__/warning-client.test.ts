/* eslint-disable @typescript-eslint/no-explicit-any */
import { WarningPGClient, WarningRow } from "../warning-client"

const originalConsoleLog = console.log
const originalConsoleError = console.error
const originalConsoleWarn = console.warn

beforeAll(() => {
  console.log = jest.fn()
  console.error = jest.fn()
  console.warn = jest.fn()
})

afterEach(() => {
  ;(console.log as jest.Mock).mockClear()
  ;(console.error as jest.Mock).mockClear()
  ;(console.warn as jest.Mock).mockClear()
})

afterAll(() => {
  console.log = originalConsoleLog
  console.error = originalConsoleError
  console.warn = originalConsoleWarn
})

describe("WarningPGClient", () => {
  let mockQuery: jest.Mock
  let mockRelease: jest.Mock
  let mockPool: any
  let client: WarningPGClient

  beforeEach(() => {
    mockQuery = jest.fn()
    mockRelease = jest.fn()
    mockPool = {
      connect: jest.fn().mockResolvedValue({
        query: mockQuery,
        release: mockRelease,
      }),
    } as any

    client = new WarningPGClient(mockPool)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe("addWarning", () => {
    it("should return a WarningRow on successful insert", async () => {
      // Arrange
      const mockWarningRow: WarningRow = {
        id: 1,
        guild_id: "guild123",
        player_id: "player456",
        player_name: "Test Player",
        discord_id: "discord789",
        warning_type: "TICKETS",
        severity: 2,
        reason: "Missed tickets: 300/600",
        is_auto: true,
        created_at: new Date("2026-02-16T12:00:00Z"),
        created_by: null,
      }

      mockQuery.mockResolvedValue({ rows: [mockWarningRow], rowCount: 1 })

      // Act
      const result = await client.addWarning(
        "guild123",
        "player456",
        "Test Player",
        "discord789",
        "TICKETS",
        2,
        "Missed tickets: 300/600",
        true,
        null,
      )

      // Assert
      expect(result).toEqual(mockWarningRow)
      expect(mockPool.connect).toHaveBeenCalledTimes(1)
      expect(mockQuery).toHaveBeenCalledTimes(1)
      expect(mockRelease).toHaveBeenCalledTimes(1)
    })

    it("should return null when required fields are missing", async () => {
      // Arrange - empty guildId
      // Act
      const result = await client.addWarning(
        "",
        "player456",
        "Test Player",
        null,
        "TICKETS",
        1,
        "Reason",
        true,
        null,
      )

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith("Invalid warning data")
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return null when reason is empty", async () => {
      // Act
      const result = await client.addWarning(
        "guild123",
        "player456",
        "Test Player",
        null,
        "MANUAL",
        1,
        "",
        false,
        "admin",
      )

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith("Invalid warning data")
    })

    it("should return null on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB connection failed"))

      // Act
      const result = await client.addWarning(
        "guild123",
        "player456",
        "Test Player",
        null,
        "TICKETS",
        1,
        "Missed tickets",
        true,
        null,
      )

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith(
        "Error adding warning:",
        expect.any(Error),
      )
      expect(mockRelease).toHaveBeenCalledTimes(1)
    })
  })

  describe("getRecentWarnings", () => {
    it("should return warnings ordered by created_at DESC", async () => {
      // Arrange
      const mockRows: WarningRow[] = [
        {
          id: 2,
          guild_id: "guild123",
          player_id: "player2",
          player_name: "Player Two",
          discord_id: null,
          warning_type: "RAID",
          severity: 1,
          reason: "Low raid score",
          is_auto: true,
          created_at: new Date("2026-02-16T14:00:00Z"),
          created_by: null,
        },
        {
          id: 1,
          guild_id: "guild123",
          player_id: "player1",
          player_name: "Player One",
          discord_id: "discord123",
          warning_type: "TICKETS",
          severity: 2,
          reason: "Missed tickets",
          is_auto: true,
          created_at: new Date("2026-02-16T12:00:00Z"),
          created_by: null,
        },
      ]

      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 2 })

      // Act
      const result = await client.getRecentWarnings("guild123", 7)

      // Assert
      expect(result).toEqual(mockRows)
      expect(result[0]!.created_at.getTime()).toBeGreaterThan(
        result[1]!.created_at.getTime(),
      )
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at DESC"),
        ["guild123", 7],
      )
    })

    it("should return empty array when guildId is empty", async () => {
      // Act
      const result = await client.getRecentWarnings("")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return empty array on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.getRecentWarnings("guild123")

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith(
        "Error getting recent warnings:",
        expect.any(Error),
      )
    })
  })

  describe("deleteWarning", () => {
    it("should return true when warning is successfully deleted", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [{ id: 42 }], rowCount: 1 })

      // Act
      const result = await client.deleteWarning(42, "guild123")

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM warnings"),
        [42, "guild123"],
      )
    })

    it("should return false when no matching warning is found", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 0 })

      // Act
      const result = await client.deleteWarning(999, "guild123")

      // Assert
      expect(result).toBe(false)
    })

    it("should return false when id is falsy", async () => {
      // Act
      const result = await client.deleteWarning(0, "guild123")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Invalid warning ID or guild ID",
      )
    })

    it("should return false when guildId is empty", async () => {
      // Act
      const result = await client.deleteWarning(1, "")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Invalid warning ID or guild ID",
      )
    })

    it("should return false on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.deleteWarning(1, "guild123")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Error deleting warning:",
        expect.any(Error),
      )
    })
  })

  describe("countWarningsForPlayer", () => {
    it("should return the correct count", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [{ count: 5 }], rowCount: 1 })

      // Act
      const result = await client.countWarningsForPlayer("guild123", "player456")

      // Assert
      expect(result).toBe(5)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("COUNT(*)"),
        ["guild123", "player456"],
      )
    })

    it("should return 0 when player has no warnings", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [{ count: 0 }], rowCount: 1 })

      // Act
      const result = await client.countWarningsForPlayer("guild123", "player456")

      // Assert
      expect(result).toBe(0)
    })

    it("should return 0 when guildId is empty", async () => {
      // Act
      const result = await client.countWarningsForPlayer("", "player456")

      // Assert
      expect(result).toBe(0)
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return 0 when playerId is empty", async () => {
      // Act
      const result = await client.countWarningsForPlayer("guild123", "")

      // Assert
      expect(result).toBe(0)
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return 0 on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.countWarningsForPlayer("guild123", "player456")

      // Assert
      expect(result).toBe(0)
      expect(console.error).toHaveBeenCalledWith(
        "Error counting warnings:",
        expect.any(Error),
      )
    })
  })

  describe("getWarningsForPlayer", () => {
    it("should return warnings for a specific player", async () => {
      // Arrange
      const mockRows: WarningRow[] = [
        {
          id: 1,
          guild_id: "guild123",
          player_id: "player456",
          player_name: "Test Player",
          discord_id: null,
          warning_type: "TICKETS",
          severity: 1,
          reason: "Missed tickets",
          is_auto: true,
          created_at: new Date(),
          created_by: null,
        },
      ]
      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 1 })

      // Act
      const result = await client.getWarningsForPlayer("guild123", "player456", 10, 0)

      // Assert
      expect(result).toEqual(mockRows)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("WHERE guild_id = $1 AND player_id = $2"),
        ["guild123", "player456", 10, 0],
      )
    })

    it("should return empty array when guildId is missing", async () => {
      // Act
      const result = await client.getWarningsForPlayer("", "player456")

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith("Invalid guild or player ID")
    })
  })

  describe("getWarningsByType", () => {
    it("should return warnings filtered by type", async () => {
      // Arrange
      const mockRows: WarningRow[] = [
        {
          id: 1,
          guild_id: "guild123",
          player_id: "player1",
          player_name: "Player One",
          discord_id: null,
          warning_type: "TICKETS",
          severity: 2,
          reason: "Missed tickets",
          is_auto: true,
          created_at: new Date(),
          created_by: null,
        },
      ]
      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 1 })

      // Act
      const result = await client.getWarningsByType("guild123", "TICKETS", 30)

      // Assert
      expect(result).toEqual(mockRows)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("warning_type = $2"),
        ["guild123", "TICKETS", 30],
      )
    })

    it("should return empty array when guildId is empty", async () => {
      // Act
      const result = await client.getWarningsByType("", "TICKETS")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })
  })
})
