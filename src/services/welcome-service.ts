import { container } from "@sapphire/pieces"
import { EmbedBuilder, TextChannel } from "discord.js"
import { DiscordBotClient } from "../discord-bot-client"
import { formatAllyCode } from "../utils/ally-code"

export class WelcomeService {
  private client: DiscordBotClient

  constructor(client: DiscordBotClient) {
    this.client = client
  }

  public async handlePlayerRegistered(params: {
    guildId: string
    discordGuildId: string
    discordUserId: string
    playerName: string
    allyCode: string
  }): Promise<void> {
    const guildConfig = await container.ticketChannelClient.getGuildMessageChannels(params.guildId)
    if (!guildConfig) return

    // Send welcome message
    if (guildConfig.welcome_channel_id) {
      await this.sendWelcomeMessage(
        guildConfig.welcome_channel_id,
        params.discordUserId,
        params.playerName,
        params.allyCode,
      )
    }

    // Assign role
    if (guildConfig.welcome_role_id) {
      await this.assignRole(
        params.discordGuildId,
        params.discordUserId,
        guildConfig.welcome_role_id,
      )
    }
  }

  private async sendWelcomeMessage(
    channelId: string,
    discordUserId: string,
    playerName: string,
    allyCode: string,
  ): Promise<void> {
    try {
      const channel = (await this.client.channels.fetch(channelId)) as TextChannel
      if (!channel?.isTextBased()) return

      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle("🎉 Welcome to the Guild!")
        .setDescription(
          `<@${discordUserId}> (${playerName}) has been registered!\n` +
          `Ally Code: **${formatAllyCode(allyCode)}**`,
        )
        .setTimestamp()

      await channel.send({ embeds: [embed] })
    } catch (error) {
      console.error(`Error sending welcome message to channel ${channelId}:`, error)
    }
  }

  private async assignRole(
    discordGuildId: string,
    discordUserId: string,
    roleId: string,
  ): Promise<void> {
    try {
      const guild = await this.client.guilds.fetch(discordGuildId)
      const member = await guild.members.fetch(discordUserId)
      await member.roles.add(roleId)
      console.log(`Assigned role ${roleId} to user ${discordUserId}`)
    } catch (error) {
      console.error(`Error assigning role ${roleId} to user ${discordUserId}:`, error)
    }
  }
}
