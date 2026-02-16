/* eslint-disable @typescript-eslint/no-explicit-any */
import { WelcomeService } from "../welcome-service"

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

// Mock discord.js
const mockSetColor = jest.fn().mockReturnThis()
const mockSetTitle = jest.fn().mockReturnThis()
const mockSetDescription = jest.fn().mockReturnThis()
const mockSetTimestamp = jest.fn().mockReturnThis()

jest.mock("discord.js", () => ({
  EmbedBuilder: jest.fn().mockImplementation(() => ({
    setColor: mockSetColor,
    setTitle: mockSetTitle,
    setDescription: mockSetDescription,
    setTimestamp: mockSetTimestamp,
  })),
  TextChannel: jest.fn(),
}))

// Mock formatAllyCode utility
jest.mock("../../utils/ally-code", () => ({
  formatAllyCode: jest.fn((code: string) => {
    // Simple formatting: "123456789" -> "123-456-789"
    return code.replace(/(\d{3})(\d{3})(\d{3})/, "$1-$2-$3")
  }),
}))

// Mock DiscordBotClient
jest.mock("../../discord-bot-client", () => ({
  DiscordBotClient: jest.fn().mockImplementation(() => ({
    channels: {
      fetch: jest.fn(),
    },
    guilds: {
      fetch: jest.fn(),
    },
  })),
}))

// Mock the container
jest.mock("@sapphire/pieces", () => ({
  container: {
    ticketChannelClient: {
      getGuildMessageChannels: jest.fn(),
    },
  },
}))

// Import the mocks after they are defined
const mockContainer = jest.requireMock("@sapphire/pieces").container
const { DiscordBotClient } = jest.requireMock("../../discord-bot-client")

describe("WelcomeService", () => {
  let service: WelcomeService
  let mockClient: any
  let mockChannel: any
  let mockGuild: any
  let mockMember: any

  const baseParams = {
    guildId: "guild123",
    discordGuildId: "discordGuild456",
    discordUserId: "user789",
    playerName: "Test Player",
    allyCode: "123456789",
  }

  beforeEach(() => {
    jest.clearAllMocks()

    // Create mocked channel
    mockChannel = {
      isTextBased: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue(undefined),
    }

    // Create mocked member with roles
    mockMember = {
      roles: {
        add: jest.fn().mockResolvedValue(undefined),
      },
    }

    // Create mocked guild
    mockGuild = {
      members: {
        fetch: jest.fn().mockResolvedValue(mockMember),
      },
    }

    // Create mocked client
    mockClient = new DiscordBotClient()
    mockClient.channels.fetch.mockResolvedValue(mockChannel)
    mockClient.guilds.fetch.mockResolvedValue(mockGuild)
    service = new WelcomeService(mockClient)
  })

  describe("handlePlayerRegistered", () => {
    it("should send welcome embed when channel is configured", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: "welcome_channel_123",
        welcome_role_id: null,
      })

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(
        mockContainer.ticketChannelClient.getGuildMessageChannels,
      ).toHaveBeenCalledWith("guild123")
      expect(mockClient.channels.fetch).toHaveBeenCalledWith(
        "welcome_channel_123",
      )
      expect(mockChannel.send).toHaveBeenCalledWith({
        embeds: [expect.anything()],
      })

      // Verify embed was built with correct data
      expect(mockSetColor).toHaveBeenCalledWith(0x57f287)
      expect(mockSetDescription).toHaveBeenCalledWith(
        expect.stringContaining("user789"),
      )
      expect(mockSetDescription).toHaveBeenCalledWith(
        expect.stringContaining("Test Player"),
      )
    })

    it("should assign role when role is configured", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: null,
        welcome_role_id: "role_abc",
      })

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(mockClient.guilds.fetch).toHaveBeenCalledWith("discordGuild456")
      expect(mockGuild.members.fetch).toHaveBeenCalledWith("user789")
      expect(mockMember.roles.add).toHaveBeenCalledWith("role_abc")
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("Assigned role role_abc to user user789"),
      )
    })

    it("should send welcome message and assign role when both are configured", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: "welcome_channel_123",
        welcome_role_id: "role_abc",
      })

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(mockClient.channels.fetch).toHaveBeenCalledWith(
        "welcome_channel_123",
      )
      expect(mockChannel.send).toHaveBeenCalledTimes(1)
      expect(mockMember.roles.add).toHaveBeenCalledWith("role_abc")
    })

    it("should do nothing when no channel and no role are configured", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: null,
        welcome_role_id: null,
      })

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(mockClient.channels.fetch).not.toHaveBeenCalled()
      expect(mockClient.guilds.fetch).not.toHaveBeenCalled()
      expect(mockChannel.send).not.toHaveBeenCalled()
    })

    it("should do nothing when getGuildMessageChannels returns null", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue(
        null,
      )

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(mockClient.channels.fetch).not.toHaveBeenCalled()
      expect(mockClient.guilds.fetch).not.toHaveBeenCalled()
    })

    it("should handle channel fetch error gracefully", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: "welcome_channel_123",
        welcome_role_id: null,
      })
      mockClient.channels.fetch.mockRejectedValue(
        new Error("Unknown Channel"),
      )

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("Error sending welcome message"),
        expect.any(Error),
      )
    })

    it("should handle non-text channel gracefully", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: "welcome_channel_123",
        welcome_role_id: null,
      })
      mockClient.channels.fetch.mockResolvedValue({
        isTextBased: jest.fn().mockReturnValue(false),
        send: jest.fn(),
      })

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      // Should not attempt to send - non-text channel returns early
      expect(mockChannel.send).not.toHaveBeenCalled()
    })

    it("should handle role assignment error gracefully", async () => {
      // Arrange
      mockContainer.ticketChannelClient.getGuildMessageChannels.mockResolvedValue({
        welcome_channel_id: null,
        welcome_role_id: "role_abc",
      })
      mockGuild.members.fetch.mockRejectedValue(
        new Error("Unknown Member"),
      )

      // Act
      await service.handlePlayerRegistered(baseParams)

      // Assert
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("Error assigning role role_abc to user user789"),
        expect.any(Error),
      )
    })
  })
})
