/* eslint-disable @typescript-eslint/no-explicit-any */
import { WarningService } from "../warning-service"
import { WarningType } from "../../db/warning-client"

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

// Mock discord.js
const mockSetColor = jest.fn().mockReturnThis()
const mockSetTitle = jest.fn().mockReturnThis()
const mockSetDescription = jest.fn().mockReturnThis()
const mockSetTimestamp = jest.fn().mockReturnThis()
const mockAddFields = jest.fn().mockReturnThis()
const mockSetFooter = jest.fn().mockReturnThis()

jest.mock("discord.js", () => ({
  EmbedBuilder: jest.fn().mockImplementation(() => ({
    setColor: mockSetColor,
    setTitle: mockSetTitle,
    setDescription: mockSetDescription,
    setTimestamp: mockSetTimestamp,
    addFields: mockAddFields,
    setFooter: mockSetFooter,
  })),
  TextChannel: jest.fn(),
  userMention: jest.fn((id: string) => `<@${id}>`),
}))

// Mock DiscordBotClient
jest.mock("../../discord-bot-client", () => ({
  DiscordBotClient: jest.fn().mockImplementation(() => ({
    channels: {
      fetch: jest.fn(),
    },
    users: {
      fetch: jest.fn(),
    },
  })),
}))

// Mock the container
jest.mock("@sapphire/pieces", () => ({
  container: {
    warningClient: {
      addWarning: jest.fn(),
    },
    ticketChannelClient: {
      getGuildMessageChannels: jest.fn(),
    },
    comlinkClient: {
      getPlayer: jest.fn(),
    },
    playerClient: {
      findDiscordIdByAllyCode: jest.fn(),
    },
  },
}))

// Import the mocks after they are defined
const mockContainer = jest.requireMock("@sapphire/pieces").container
const { DiscordBotClient } = jest.requireMock("../../discord-bot-client")

describe("WarningService", () => {
  let service: WarningService
  let mockClient: any
  let mockChannel: any
  let mockUser: any

  beforeEach(() => {
    jest.clearAllMocks()

    // Create a mocked channel
    mockChannel = {
      isTextBased: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue(undefined),
    }

    // Create a mocked user for DMs
    mockUser = {
      send: jest.fn().mockResolvedValue(undefined),
    }

    // Create a mocked client
    mockClient = new DiscordBotClient()
    mockClient.channels.fetch.mockResolvedValue(mockChannel)
    mockClient.users.fetch.mockResolvedValue(mockUser)
    service = new WarningService(mockClient)
  })

  describe("issueWarning", () => {
    const baseWarningParams = {
      guildId: "guild123",
      playerId: "player456",
      playerName: "Test Player",
      discordId: null as string | null,
      warningType: "TICKETS" as WarningType,
      severity: 2,
      reason: "Missed tickets: 300/600",
      isAuto: true,
      createdBy: null as string | null,
    }

    it("should save warning and post to channel when channel is configured", async () => {
      // Arrange
      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        ...baseWarningParams,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: "warn_channel_123",
      })

      // Act
      const result = await service.issueWarning(baseWarningParams)

      // Assert
      expect(result).toBe(true)
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledWith(
        "guild123",
        "player456",
        "Test Player",
        null,
        "TICKETS",
        2,
        "Missed tickets: 300/600",
        true,
        null,
      )
      expect(mockClient.channels.fetch).toHaveBeenCalledWith("warn_channel_123")
      expect(mockChannel.send).toHaveBeenCalledWith({
        embeds: [expect.anything()],
      })
    })

    it("should DM the player when discordId is present", async () => {
      // Arrange
      const paramsWithDiscord = {
        ...baseWarningParams,
        discordId: "discord789",
      }

      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        ...paramsWithDiscord,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: "warn_channel_123",
      })

      // Act
      const result = await service.issueWarning(paramsWithDiscord)

      // Assert
      expect(result).toBe(true)
      expect(mockClient.users.fetch).toHaveBeenCalledWith("discord789")
      expect(mockUser.send).toHaveBeenCalledWith({
        embeds: [expect.anything()],
      })
    })

    it("should not DM when discordId is null", async () => {
      // Arrange
      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        ...baseWarningParams,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: "warn_channel_123",
      })

      // Act
      const result = await service.issueWarning(baseWarningParams)

      // Assert
      expect(result).toBe(true)
      expect(mockClient.users.fetch).not.toHaveBeenCalled()
    })

    it("should return false when addWarning fails", async () => {
      // Arrange
      mockContainer.warningClient.addWarning.mockResolvedValue(null)

      // Act
      const result = await service.issueWarning(baseWarningParams)

      // Assert
      expect(result).toBe(false)
      expect(console.error).toHaveBeenCalledWith("Failed to save warning")
      expect(mockClient.channels.fetch).not.toHaveBeenCalled()
    })

    it("should not post to channel when no warning channel is configured", async () => {
      // Arrange
      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        ...baseWarningParams,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: null,
      })

      // Act
      const result = await service.issueWarning(baseWarningParams)

      // Assert
      expect(result).toBe(true)
      expect(mockClient.channels.fetch).not.toHaveBeenCalled()
    })

    it("should handle DM failure gracefully", async () => {
      // Arrange
      const paramsWithDiscord = {
        ...baseWarningParams,
        discordId: "discord789",
      }

      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        ...paramsWithDiscord,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: null,
      })

      // DMs disabled for this user
      mockClient.users.fetch.mockRejectedValue(new Error("Cannot send messages to this user"))

      // Act
      const result = await service.issueWarning(paramsWithDiscord)

      // Assert
      expect(result).toBe(true) // Should still succeed
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining("Could not DM warning to user discord789"),
        expect.any(Error),
      )
    })
  })

  describe("generateTicketWarnings", () => {
    beforeEach(() => {
      // Mock resolveDiscordId dependencies
      mockContainer.comlinkClient.getPlayer.mockResolvedValue({
        allyCode: 123456789,
      })
      mockContainer.playerClient.findDiscordIdByAllyCode.mockResolvedValue(null)

      // Mock warning save success
      mockContainer.warningClient.addWarning.mockResolvedValue({
        id: 1,
        created_at: new Date(),
      })
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        warning_channel_id: null,
      })
    })

    it("should create severity 3 warnings for tickets below 200", async () => {
      // Arrange
      const violators = [
        { playerId: "p1", playerName: "Slacker", tickets: 100 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledWith(
        "guild123",
        "p1",
        "Slacker",
        null, // discordId is null when player can't be resolved
        "TICKETS",
        3, // severity 3 for < 200
        "Missed tickets: 100/600",
        true,
        null,
      )
    })

    it("should create severity 2 warnings for tickets between 200 and 399", async () => {
      // Arrange
      const violators = [
        { playerId: "p1", playerName: "Almost", tickets: 350 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledWith(
        "guild123",
        "p1",
        "Almost",
        null,
        "TICKETS",
        2, // severity 2 for >= 200 and < 400
        "Missed tickets: 350/600",
        true,
        null,
      )
    })

    it("should create severity 1 warnings for tickets 400 and above", async () => {
      // Arrange
      const violators = [
        { playerId: "p1", playerName: "Close", tickets: 500 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledWith(
        "guild123",
        "p1",
        "Close",
        null,
        "TICKETS",
        1, // severity 1 for >= 400
        "Missed tickets: 500/600",
        true,
        null,
      )
    })

    it("should process multiple violators", async () => {
      // Arrange
      const violators = [
        { playerId: "p1", playerName: "Bad", tickets: 50 },
        { playerId: "p2", playerName: "Medium", tickets: 300 },
        { playerId: "p3", playerName: "Almost", tickets: 550 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledTimes(3)
    })

    it("should resolve discord IDs for violators", async () => {
      // Arrange
      mockContainer.comlinkClient.getPlayer.mockResolvedValue({
        allyCode: 123456789,
      })
      mockContainer.playerClient.findDiscordIdByAllyCode.mockResolvedValue(
        "discord_resolved",
      )

      const violators = [
        { playerId: "p1", playerName: "Player", tickets: 100 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      expect(mockContainer.comlinkClient.getPlayer).toHaveBeenCalledWith(
        undefined,
        "p1",
      )
      expect(
        mockContainer.playerClient.findDiscordIdByAllyCode,
      ).toHaveBeenCalledWith("123456789")
    })

    it("should handle resolveDiscordId failure gracefully", async () => {
      // Arrange
      mockContainer.comlinkClient.getPlayer.mockRejectedValue(
        new Error("API error"),
      )

      const violators = [
        { playerId: "p1", playerName: "Player", tickets: 100 },
      ]

      // Act
      await service.generateTicketWarnings("guild123", violators)

      // Assert
      // Should still issue warning with null discordId
      expect(mockContainer.warningClient.addWarning).toHaveBeenCalledWith(
        "guild123",
        "p1",
        "Player",
        null,
        "TICKETS",
        3,
        "Missed tickets: 100/600",
        true,
        null,
      )
    })
  })
})
