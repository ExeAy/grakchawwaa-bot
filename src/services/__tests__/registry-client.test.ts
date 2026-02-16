import { RegistryClient, RegistryPlayer } from "../registry-client"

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

// Mock global fetch
const mockFetch = jest.fn()
global.fetch = mockFetch

describe("RegistryClient", () => {
  const originalEnv = process.env.SWGOH_REGISTRY_API_KEY

  afterEach(() => {
    jest.clearAllMocks()
    // Restore original env
    if (originalEnv !== undefined) {
      process.env.SWGOH_REGISTRY_API_KEY = originalEnv
    } else {
      delete process.env.SWGOH_REGISTRY_API_KEY
    }
  })

  describe("isConfigured", () => {
    it("should return false when no API key is set", () => {
      // Arrange
      delete process.env.SWGOH_REGISTRY_API_KEY
      const client = new RegistryClient()

      // Act & Assert
      expect(client.isConfigured()).toBe(false)
    })

    it("should return false when API key is empty string", () => {
      // Arrange
      process.env.SWGOH_REGISTRY_API_KEY = ""
      const client = new RegistryClient()

      // Act & Assert
      expect(client.isConfigured()).toBe(false)
    })

    it("should return true when API key is set", () => {
      // Arrange
      process.env.SWGOH_REGISTRY_API_KEY = "test-api-key-123"
      const client = new RegistryClient()

      // Act & Assert
      expect(client.isConfigured()).toBe(true)
    })
  })

  describe("findPlayer", () => {
    let client: RegistryClient

    beforeEach(() => {
      process.env.SWGOH_REGISTRY_API_KEY = "test-api-key-123"
      client = new RegistryClient()
    })

    it("should return player data on successful lookup", async () => {
      // Arrange
      const mockPlayerData = [
        {
          allyCode: "123456789",
          discordId: "discord_abc",
          verified: true,
          primary: true,
        },
      ]

      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(mockPlayerData),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toEqual({
        allyCode: "123456789",
        discordId: "discord_abc",
        verified: true,
        primary: true,
      } satisfies RegistryPlayer)

      expect(mockFetch).toHaveBeenCalledWith(
        "https://mhanndalorianbot.work/api/database",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-key": "test-api-key-123",
          },
          body: JSON.stringify({
            user: ["123456789"],
            endpoint: "find",
          }),
        },
      )
    })

    it("should return null on 404 (API returns non-ok response)", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        json: jest.fn(),
      })

      // Act
      const result = await client.findPlayer("999999999")

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith(
        "Registry API error: 404",
      )
    })

    it("should return null on network error", async () => {
      // Arrange
      mockFetch.mockRejectedValue(new Error("Network error"))

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith(
        "Error querying SWGOH Registry:",
        expect.any(Error),
      )
    })

    it("should return null when API key is not configured", async () => {
      // Arrange
      delete process.env.SWGOH_REGISTRY_API_KEY
      const unconfiguredClient = new RegistryClient()

      // Act
      const result = await unconfiguredClient.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it("should return null when API returns empty array", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue([]),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
    })

    it("should return null when API returns null data", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue(null),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
    })

    it("should return null when API returns non-array data", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({ error: "not found" }),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
    })

    it("should handle missing fields with defaults", async () => {
      // Arrange - partial data from API
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue([
          {
            allyCode: "123456789",
            // discordId, verified, primary are missing
          },
        ]),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toEqual({
        allyCode: "123456789",
        discordId: "",
        verified: false,
        primary: false,
      })
    })

    it("should return null on 500 server error", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        json: jest.fn(),
      })

      // Act
      const result = await client.findPlayer("123456789")

      // Assert
      expect(result).toBeNull()
      expect(console.error).toHaveBeenCalledWith(
        "Registry API error: 500",
      )
    })
  })

  describe("findPlayers", () => {
    let client: RegistryClient

    beforeEach(() => {
      process.env.SWGOH_REGISTRY_API_KEY = "test-api-key-123"
      client = new RegistryClient()
    })

    it("should return empty array when not configured", async () => {
      // Arrange
      delete process.env.SWGOH_REGISTRY_API_KEY
      const unconfiguredClient = new RegistryClient()

      // Act
      const result = await unconfiguredClient.findPlayers(["123456789"])

      // Assert
      expect(result).toEqual([])
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it("should return empty array when identifiers list is empty", async () => {
      // Act
      const result = await client.findPlayers([])

      // Assert
      expect(result).toEqual([])
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it("should return player data for multiple identifiers", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue([
          {
            allyCode: "111111111",
            discordId: "discord_1",
            verified: true,
            primary: true,
          },
          {
            allyCode: "222222222",
            discordId: "discord_2",
            verified: false,
            primary: false,
          },
        ]),
      })

      // Act
      const result = await client.findPlayers(["111111111", "222222222"])

      // Assert
      expect(result.length).toBe(2)
      expect(result[0]!.allyCode).toBe("111111111")
      expect(result[1]!.allyCode).toBe("222222222")
    })

    it("should skip entries with missing allyCode or discordId", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue([
          { allyCode: "111111111", discordId: "discord_1" },
          { allyCode: null, discordId: "discord_2" }, // missing allyCode
          { allyCode: "333333333" }, // missing discordId
        ]),
      })

      // Act
      const result = await client.findPlayers(["111111111", "222222222", "333333333"])

      // Assert
      expect(result.length).toBe(1)
      expect(result[0]!.allyCode).toBe("111111111")
    })

    it("should handle fetch errors in batch gracefully", async () => {
      // Arrange
      mockFetch.mockRejectedValue(new Error("Network error"))

      // Act
      const result = await client.findPlayers(["111111111"])

      // Assert
      expect(result).toEqual([])
      expect(console.error).toHaveBeenCalledWith(
        "Error querying SWGOH Registry batch:",
        expect.any(Error),
      )
    })

    it("should continue on non-ok response in batch", async () => {
      // Arrange
      mockFetch.mockResolvedValue({
        ok: false,
        status: 429,
      })

      // Act
      const result = await client.findPlayers(["111111111"])

      // Assert
      expect(result).toEqual([])
      // No error logged for non-ok batch responses (just continues)
    })
  })
})
