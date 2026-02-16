import { container } from "@sapphire/pieces"
import { ComlinkTWResult } from "@swgoh-utils/comlink"
import { TextChannel } from "discord.js"
import { DiscordBotClient } from "../discord-bot-client"

export class TWMonitorService {
  private client: DiscordBotClient
  private checkInterval: NodeJS.Timeout | null = null
  private isDevMode: boolean
  private processedTWIds: Set<string> = new Set()
  private joinRemindersSent: Set<string> = new Set()
  private attackWarningsSent: Set<string> = new Set()
  private static CHECK_FREQUENCY = 10 * 60 * 1000 // 10 minutes
  private static ATTACK_WARNING_HOURS = [6, 12, 18]

  constructor(client: DiscordBotClient) {
    this.client = client
    this.isDevMode = process.env.NODE_ENV === "development"
  }

  public start(): void {
    console.log(
      `Starting TW monitor service in ${this.isDevMode ? "development" : "production"} mode`,
    )

    if (this.isDevMode) {
      this.checkTWStatus()
    } else {
      this.checkInterval = setInterval(() => {
        this.checkTWStatus()
      }, TWMonitorService.CHECK_FREQUENCY)
    }
  }

  public stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
    this.processedTWIds.clear()
    this.joinRemindersSent.clear()
    this.attackWarningsSent.clear()
  }

  private async checkTWStatus(): Promise<void> {
    try {
      const guilds = await container.ticketChannelClient.getAllGuilds()

      for (const guild of guilds) {
        if (!guild.ticket_collection_channel_id) continue

        const guildData = await container.cachedComlinkClient.getGuild(guild.guild_id, true)
        if (!guildData?.guild?.recentTerritoryWarResult) continue

        for (const tw of guildData.guild.recentTerritoryWarResult) {
          const twKey = `${guild.guild_id}:${tw.territoryWarId}`
          if (this.processedTWIds.has(twKey)) continue

          this.processedTWIds.add(twKey)
          await this.processCompletedTW(
            guild.guild_id,
            guild.ticket_collection_channel_id,
            guildData.guild.profile.name,
            tw,
          )
        }
      }
    } catch (error) {
      console.error("Error checking TW status:", error)
    }
  }

  private async processCompletedTW(
    guildId: string,
    channelId: string,
    guildName: string,
    tw: ComlinkTWResult,
  ): Promise<void> {
    try {
      const endTime = tw.endTimeSeconds
        ? new Date(parseInt(tw.endTimeSeconds) * 1000)
        : null

      await container.twClient.upsertTWResult(
        guildId,
        tw.territoryWarId,
        tw.score,
        tw.opponentScore,
        tw.power,
        endTime,
      )

      // Send summary to channel
      const won = tw.score > tw.opponentScore
      const result = won ? "Victory! 🎉" : "Defeat 😔"

      try {
        const channel = (await this.client.channels.fetch(channelId)) as TextChannel
        if (channel?.isTextBased()) {
          await channel.send({
            content: [
              `⚔️ **Territory War Result for ${guildName}**: ${result}`,
              `Score: **${tw.score}** vs ${tw.opponentScore}`,
              `Total GP Deployed: ${tw.power.toLocaleString()}`,
            ].join("\n"),
          })
        }
      } catch (error) {
        console.error(`Error sending TW summary:`, error)
      }

      console.log(`Processed TW ${tw.territoryWarId} for guild ${guildId}`)
    } catch (error) {
      console.error(`Error processing completed TW for guild ${guildId}:`, error)
    }
  }
}
