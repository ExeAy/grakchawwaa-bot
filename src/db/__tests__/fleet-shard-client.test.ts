/* eslint-disable @typescript-eslint/no-explicit-any */
import { FleetShardPGClient, FleetShardMemberRow } from "../fleet-shard-client"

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

describe("FleetShardPGClient", () => {
  let mockQuery: jest.Mock
  let mockRelease: jest.Mock
  let mockPool: any
  let client: FleetShardPGClient

  beforeEach(() => {
    mockQuery = jest.fn()
    mockRelease = jest.fn()
    mockPool = {
      connect: jest.fn().mockResolvedValue({
        query: mockQuery,
        release: mockRelease,
      }),
    } as any

    client = new FleetShardPGClient(mockPool)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe("registerPayout", () => {
    it("should return true on successful upsert", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.registerPayout(
        "discord123",
        "server456",
        18,
        30,
        "US/Eastern",
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO fleet_shard_members"),
        ["discord123", "server456", 18, 30, "US/Eastern"],
      )
      expect(mockRelease).toHaveBeenCalledTimes(1)
    })

    it("should use UTC as default timezone", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.registerPayout(
        "discord123",
        "server456",
        12,
        0,
      )

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.any(String),
        ["discord123", "server456", 12, 0, "UTC"],
      )
    })

    it("should return false when discordId is empty", async () => {
      // Act
      const result = await client.registerPayout("", "server456", 12, 0)

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid payout data")
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return false when serverId is empty", async () => {
      // Act
      const result = await client.registerPayout("discord123", "", 12, 0)

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Invalid payout data")
    })

    it("should return false when payoutHour is out of range", async () => {
      // Act
      const result1 = await client.registerPayout("discord123", "server456", -1, 0)
      const result2 = await client.registerPayout("discord123", "server456", 24, 0)

      // Assert
      expect(result1).toBe(false)
      expect(result2).toBe(false)
    })

    it("should return false when payoutMinute is out of range", async () => {
      // Act
      const result1 = await client.registerPayout("discord123", "server456", 12, -1)
      const result2 = await client.registerPayout("discord123", "server456", 12, 60)

      // Assert
      expect(result1).toBe(false)
      expect(result2).toBe(false)
    })

    it("should return false on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.registerPayout(
        "discord123",
        "server456",
        12,
        0,
      )

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Error registering payout:",
        expect.any(Error),
      )
    })
  })

  describe("unregisterPayout", () => {
    it("should return true on successful removal", async () => {
      // Arrange
      mockQuery.mockResolvedValue({ rows: [], rowCount: 1 })

      // Act
      const result = await client.unregisterPayout("discord123", "server456")

      // Assert
      expect(result).toBe(true)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM fleet_shard_members"),
        ["discord123", "server456"],
      )
      expect(mockRelease).toHaveBeenCalledTimes(1)
    })

    it("should return false when discordId is empty", async () => {
      // Act
      const result = await client.unregisterPayout("", "server456")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Invalid discord or server ID",
      )
    })

    it("should return false when serverId is empty", async () => {
      // Act
      const result = await client.unregisterPayout("discord123", "")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Invalid discord or server ID",
      )
    })

    it("should return false on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.unregisterPayout("discord123", "server456")

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        "Error unregistering payout:",
        expect.any(Error),
      )
    })
  })

  describe("getServerMembers", () => {
    it("should return members sorted by payout time", async () => {
      // Arrange
      const mockRows: FleetShardMemberRow[] = [
        {
          id: 1,
          discord_id: "user1",
          server_id: "server456",
          payout_hour: 12,
          payout_minute: 0,
          timezone: "UTC",
          created_at: new Date(),
        },
        {
          id: 2,
          discord_id: "user2",
          server_id: "server456",
          payout_hour: 18,
          payout_minute: 30,
          timezone: "US/Eastern",
          created_at: new Date(),
        },
      ]

      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 2 })

      // Act
      const result = await client.getServerMembers("server456")

      // Assert
      expect(result).toEqual(mockRows)
      expect(result.length).toBe(2)
      expect(result[0]!.payout_hour).toBeLessThanOrEqual(result[1]!.payout_hour)
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY payout_hour, payout_minute"),
        ["server456"],
      )
    })

    it("should return empty array when serverId is empty", async () => {
      // Act
      const result = await client.getServerMembers("")

      // Assert
      expect(result).toEqual([])
      expect(mockPool.connect).not.toHaveBeenCalled()
    })

    it("should return empty array on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.getServerMembers("server456")

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith(
        "Error getting server members:",
        expect.any(Error),
      )
    })
  })

  describe("getAllMembers", () => {
    it("should return all fleet shard members", async () => {
      // Arrange
      const mockRows: FleetShardMemberRow[] = [
        {
          id: 1,
          discord_id: "user1",
          server_id: "server1",
          payout_hour: 12,
          payout_minute: 0,
          timezone: "UTC",
          created_at: new Date(),
        },
        {
          id: 2,
          discord_id: "user2",
          server_id: "server2",
          payout_hour: 18,
          payout_minute: 30,
          timezone: "US/Eastern",
          created_at: new Date(),
        },
      ]

      mockQuery.mockResolvedValue({ rows: mockRows, rowCount: 2 })

      // Act
      const result = await client.getAllMembers()

      // Assert
      expect(result).toEqual(mockRows)
      expect(result.length).toBe(2)
    })

    it("should return empty array on database error", async () => {
      // Arrange
      mockQuery.mockRejectedValue(new Error("DB error"))

      // Act
      const result = await client.getAllMembers()

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith(
        "Error getting all fleet shard members:",
        expect.any(Error),
      )
    })
  })
})
