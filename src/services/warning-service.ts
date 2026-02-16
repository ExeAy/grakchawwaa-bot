import { container } from "@sapphire/pieces"
import { EmbedBuilder, TextChannel, userMention } from "discord.js"
import { DiscordBotClient } from "../discord-bot-client"
import { WarningType } from "../db/warning-client"

export class WarningService {
  private client: DiscordBotClient

  constructor(client: DiscordBotClient) {
    this.client = client
  }

  public async issueWarning(params: {
    guildId: string
    playerId: string
    playerName: string
    discordId: string | null
    warningType: WarningType
    severity: number
    reason: string
    isAuto: boolean
    createdBy: string | null
  }): Promise<boolean> {
    const warning = await container.warningClient.addWarning(
      params.guildId,
      params.playerId,
      params.playerName,
      params.discordId,
      params.warningType,
      params.severity,
      params.reason,
      params.isAuto,
      params.createdBy,
    )

    if (!warning) {
      console.error("Failed to save warning")
      return false
    }

    const embed = this.buildWarningEmbed(params)

    // Post in warning channel
    const guildConfig = await container.ticketChannelClient.getGuildMessageChannels(params.guildId)
    if (guildConfig?.warning_channel_id) {
      await this.postToChannel(guildConfig.warning_channel_id, embed)
    }

    // DM the player
    if (params.discordId) {
      await this.sendWarningDM(params.discordId, embed)
    }

    return true
  }

  public async generateTicketWarnings(
    guildId: string,
    violators: { playerId: string; playerName: string; tickets: number }[],
  ): Promise<void> {
    for (const violator of violators) {
      const severity = violator.tickets < 200 ? 3 : violator.tickets < 400 ? 2 : 1
      const discordId = await this.resolveDiscordId(violator.playerId)

      await this.issueWarning({
        guildId,
        playerId: violator.playerId,
        playerName: violator.playerName,
        discordId,
        warningType: "TICKETS",
        severity,
        reason: `Missed tickets: ${violator.tickets}/600`,
        isAuto: true,
        createdBy: null,
      })
    }
  }

  private async resolveDiscordId(playerId: string): Promise<string | null> {
    try {
      const playerData = await container.comlinkClient.getPlayer(undefined, playerId)
      if (!playerData?.allyCode) return null
      const allyCode = String(playerData.allyCode).padStart(9, "0")
      return container.playerClient.findDiscordIdByAllyCode(allyCode)
    } catch {
      return null
    }
  }

  private buildWarningEmbed(params: {
    playerName: string
    discordId: string | null
    warningType: WarningType
    severity: number
    reason: string
    isAuto: boolean
  }): EmbedBuilder {
    const severityColors = [0x57f287, 0xfee75c, 0xed4245] as const
    const severityLabels = ["Low", "Medium", "High"] as const
    const color = severityColors[Math.min(params.severity - 1, 2)] ?? 0xed4245
    const label = severityLabels[Math.min(params.severity - 1, 2)] ?? "High"

    const playerDisplay = params.discordId
      ? userMention(params.discordId)
      : params.playerName

    return new EmbedBuilder()
      .setColor(color)
      .setTitle(`⚠️ Warning: ${params.warningType}`)
      .addFields(
        { name: "Player", value: playerDisplay, inline: true },
        { name: "Severity", value: `${label} (${params.severity})`, inline: true },
        { name: "Type", value: params.warningType, inline: true },
        { name: "Reason", value: params.reason },
      )
      .setFooter({ text: params.isAuto ? "Auto-generated" : "Manual warning" })
      .setTimestamp()
  }

  private async postToChannel(channelId: string, embed: EmbedBuilder): Promise<void> {
    try {
      const channel = (await this.client.channels.fetch(channelId)) as TextChannel
      if (channel?.isTextBased()) {
        await channel.send({ embeds: [embed] })
      }
    } catch (error) {
      console.error(`Error posting warning to channel ${channelId}:`, error)
    }
  }

  private async sendWarningDM(discordId: string, embed: EmbedBuilder): Promise<void> {
    try {
      const user = await this.client.users.fetch(discordId)
      await user.send({ embeds: [embed] })
    } catch (error) {
      // DMs may be disabled - this is expected
      console.warn(`Could not DM warning to user ${discordId}:`, error)
    }
  }
}
