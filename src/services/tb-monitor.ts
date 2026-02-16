import { container } from "@sapphire/pieces"
import { ComlinkTBEvent } from "@swgoh-utils/comlink"
import { TextChannel } from "discord.js"
import { DiscordBotClient } from "../discord-bot-client"

interface PlayerTBData {
  playerId: string
  playerName: string
  deploys: number
  platoons: number
  wavesCleared: number
  totalScore: number
}

export class TBMonitorService {
  private client: DiscordBotClient
  private checkInterval: NodeJS.Timeout | null = null
  private isDevMode: boolean
  private activeTBs: Map<string, string> = new Map() // guildId -> eventId
  private processedTBs: Set<string> = new Set()
  private static CHECK_FREQUENCY = 15 * 60 * 1000 // 15 minutes

  constructor(client: DiscordBotClient) {
    this.client = client
    this.isDevMode = process.env.NODE_ENV === "development"
  }

  public start(): void {
    console.log(
      `Starting TB monitor service in ${this.isDevMode ? "development" : "production"} mode`,
    )

    if (this.isDevMode) {
      this.checkTBStatus()
    } else {
      this.checkInterval = setInterval(() => {
        this.checkTBStatus()
      }, TBMonitorService.CHECK_FREQUENCY)
    }
  }

  public stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
    this.activeTBs.clear()
    this.processedTBs.clear()
  }

  private async checkTBStatus(): Promise<void> {
    try {
      const guilds = await container.ticketChannelClient.getAllGuilds()

      for (const guild of guilds) {
        if (!guild.ticket_collection_channel_id) continue

        const guildData = await container.cachedComlinkClient.getGuild(guild.guild_id, true)
        if (!guildData?.guild) continue

        // Check for active TB events via guildEventTracker
        const tbEvents = guildData.guild.guildEventTracker?.filter(
          (e) => e.definitionId?.startsWith("t0") || e.definitionId?.includes("TB"),
        ) ?? []

        for (const tbEvent of tbEvents) {
          const eventKey = `${guild.guild_id}:${tbEvent.definitionId}`
          if (this.processedTBs.has(eventKey)) continue

          // Check if TB has ended
          const endTime = parseInt(tbEvent.endTime) * 1000
          if (Date.now() > endTime) {
            this.processedTBs.add(eventKey)
            await this.processCompletedTB(
              guild.guild_id,
              guild.ticket_collection_channel_id,
              tbEvent.definitionId,
              tbEvent.completedStars ?? 0,
            )
          } else {
            // TB is active - check deadlines
            this.activeTBs.set(guild.guild_id, tbEvent.definitionId)
            await this.checkDeadlines(guild.guild_id)
          }
        }
      }
    } catch (error) {
      console.error("Error checking TB status:", error)
    }
  }

  private async processCompletedTB(
    guildId: string,
    channelId: string,
    eventId: string,
    stars: number,
  ): Promise<void> {
    try {
      await container.tbClient.upsertTBResult(guildId, eventId, null, null, stars)

      // Try to fetch and parse TB event logs
      const events = await container.cachedComlinkClient.getEvents()
      if (events?.event) {
        const playerData = this.parseTBEventLogs(events.event)

        for (const [playerId, data] of playerData) {
          await container.tbClient.upsertPlayerResult(
            guildId,
            eventId,
            playerId,
            data.playerName,
            data.deploys,
            data.platoons,
            data.wavesCleared,
            String(data.totalScore),
          )

          // Update personal bests
          await container.tbClient.upsertPersonalBest(guildId, playerId, data.wavesCleared)

          // Check against personal best for warnings
          const best = await container.tbClient.getPersonalBest(guildId, playerId)
          if (best && data.wavesCleared < best.best_waves) {
            await container.warningService?.issueWarning({
              guildId,
              playerId,
              playerName: data.playerName,
              discordId: null,
              warningType: "TB_DEPLOY",
              severity: 1,
              reason: `TB waves cleared (${data.wavesCleared}) below personal best (${best.best_waves})`,
              isAuto: true,
              createdBy: null,
            })
          }
        }
      }

      console.log(`Processed completed TB ${eventId} for guild ${guildId}`)
    } catch (error) {
      console.error(`Error processing completed TB for guild ${guildId}:`, error)
    }
  }

  private parseTBEventLogs(events: ComlinkTBEvent[]): Map<string, PlayerTBData> {
    const playerMap = new Map<string, PlayerTBData>()

    for (const event of events) {
      const playerId = event.info.authorId
      const playerName = event.info.authorName
      if (!playerId) continue

      let data = playerMap.get(playerId)
      if (!data) {
        data = { playerId, playerName, deploys: 0, platoons: 0, wavesCleared: 0, totalScore: 0 }
        playerMap.set(playerId, data)
      }

      // Count activity types
      const activityType = event.info.data?.[0]?.type
      if (activityType === "TERRITORY_RECON_ACTIVITY") {
        data.deploys++
      }

      if (event.payload?.platoonId) {
        data.platoons++
      }

      if (event.payload?.zoneData?.scoreDelta) {
        data.totalScore += parseInt(event.payload.zoneData.scoreDelta) || 0
      }
    }

    return playerMap
  }

  private async checkDeadlines(guildId: string): Promise<void> {
    try {
      const deadlines = await container.tbClient.getUpcomingDeadlines(guildId, 2)

      for (const deadline of deadlines) {
        const timeUntil = deadline.deadline_time.getTime() - Date.now()
        const minutesUntil = Math.floor(timeUntil / 60000)

        if (minutesUntil <= 60 && minutesUntil > 0) {
          // Send reminder
          const guildConfig = await container.ticketChannelClient.getGuildMessageChannels(guildId)
          if (guildConfig?.ticket_collection_channel_id) {
            await this.sendDeadlineReminder(
              guildConfig.ticket_collection_channel_id,
              deadline.deadline_type,
              deadline.phase,
              minutesUntil,
            )
          }
        }
      }
    } catch (error) {
      console.error(`Error checking TB deadlines for guild ${guildId}:`, error)
    }
  }

  private async sendDeadlineReminder(
    channelId: string,
    deadlineType: string,
    phase: number,
    minutesUntil: number,
  ): Promise<void> {
    try {
      const channel = (await this.client.channels.fetch(channelId)) as TextChannel
      if (!channel?.isTextBased()) return

      await channel.send({
        content: `⏰ **TB Deadline Reminder**: ${deadlineType} for Phase ${phase} is due in ${minutesUntil} minutes!`,
      })
    } catch (error) {
      console.error(`Error sending TB deadline reminder:`, error)
    }
  }
}
