import { container } from "@sapphire/pieces"
import { ComlinkGuildRaidResult } from "@swgoh-utils/comlink"
import { DiscordBotClient } from "../discord-bot-client"

export class RaidMonitorService {
  private client: DiscordBotClient
  private checkInterval: NodeJS.Timeout | null = null
  private isDevMode: boolean
  private processedRaidIds: Set<string> = new Set()
  private static CHECK_FREQUENCY = 5 * 60 * 1000 // 5 minutes

  constructor(client: DiscordBotClient) {
    this.client = client
    this.isDevMode = process.env.NODE_ENV === "development"
  }

  public start(): void {
    console.log(
      `Starting raid monitor service in ${this.isDevMode ? "development" : "production"} mode`,
    )

    if (this.isDevMode) {
      this.checkForCompletedRaids()
    } else {
      this.checkInterval = setInterval(() => {
        this.checkForCompletedRaids()
      }, RaidMonitorService.CHECK_FREQUENCY)
    }
  }

  public stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
    this.processedRaidIds.clear()
  }

  private async checkForCompletedRaids(): Promise<void> {
    try {
      const guilds = await container.ticketChannelClient.getAllGuilds()

      for (const guild of guilds) {
        if (!guild.ticket_collection_channel_id) continue

        const guildData = await container.cachedComlinkClient.getGuild(guild.guild_id, true)
        if (!guildData?.guild?.recentRaidResult) continue

        for (const raid of guildData.guild.recentRaidResult) {
          const raidKey = `${guild.guild_id}:${raid.raidId}:${raid.endTime}`
          if (this.processedRaidIds.has(raidKey)) continue

          this.processedRaidIds.add(raidKey)
          await this.processRaidResult(
            guild.guild_id,
            guild.ticket_collection_channel_id,
            guildData.guild.profile.name,
            raid,
          )
        }
      }
    } catch (error) {
      console.error("Error checking for completed raids:", error)
    }
  }

  private async processRaidResult(
    guildId: string,
    channelId: string,
    guildName: string,
    raid: ComlinkGuildRaidResult,
  ): Promise<void> {
    try {
      const memberResults: Record<string, { progress: number; rank: number; attempts?: number }> = {}

      for (const member of raid.raidMember) {
        memberResults[member.playerId] = {
          progress: member.memberProgress,
          rank: member.memberRank ?? 0,
          attempts: member.memberAttempt,
        }
      }

      const raidInstanceId = `${guildId}:${raid.raidId}:${raid.endTime}`
      const endTime = new Date(parseInt(raid.endTime) * 1000)

      await container.raidClient.upsertRaidResult(
        guildId,
        raid.raidId,
        raidInstanceId,
        endTime,
        memberResults,
      )

      // Update personal bests and check goals
      for (const member of raid.raidMember) {
        await container.raidClient.upsertPersonalBest(
          guildId,
          member.playerId,
          raid.raidId,
          member.memberProgress,
        )
      }

      // Check goals and issue warnings
      await this.checkGoalsAndWarn(guildId, raid)

      console.log(`Processed raid ${raid.raidId} for guild ${guildId}`)
    } catch (error) {
      console.error(`Error processing raid result for guild ${guildId}:`, error)
    }
  }

  private async checkGoalsAndWarn(
    guildId: string,
    raid: ComlinkGuildRaidResult,
  ): Promise<void> {
    try {
      const guildWideGoal = await container.raidClient.getGuildWideGoal(guildId, raid.raidId)
      const playerGoals = await container.raidClient.getGoals(guildId, raid.raidId)
      const personalBests = await container.raidClient.getAllPersonalBests(guildId, raid.raidId)

      const playerGoalMap = new Map(
        playerGoals.filter((g) => g.player_id).map((g) => [g.player_id, g.goal_score]),
      )
      const bestMap = new Map(personalBests.map((b) => [b.player_id, b.best_score]))

      for (const member of raid.raidMember) {
        const score = member.memberProgress

        // Level 3: Below guild-wide minimum
        if (guildWideGoal && score < guildWideGoal.goal_score) {
          await container.warningService?.issueWarning({
            guildId,
            playerId: member.playerId,
            playerName: member.playerId, // Name resolved from guild data if available
            discordId: null,
            warningType: "RAID",
            severity: 3,
            reason: `Raid ${raid.raidId}: Score ${score.toLocaleString()} below minimum ${guildWideGoal.goal_score.toLocaleString()}`,
            isAuto: true,
            createdBy: null,
          })
          continue
        }

        // Level 2: Below personal goal
        const personalGoal = playerGoalMap.get(member.playerId)
        if (personalGoal && score < personalGoal) {
          await container.warningService?.issueWarning({
            guildId,
            playerId: member.playerId,
            playerName: member.playerId,
            discordId: null,
            warningType: "RAID",
            severity: 2,
            reason: `Raid ${raid.raidId}: Score ${score.toLocaleString()} below goal ${personalGoal.toLocaleString()}`,
            isAuto: true,
            createdBy: null,
          })
          continue
        }

        // Level 1: Below all-time high
        const best = bestMap.get(member.playerId)
        if (best && score < best) {
          await container.warningService?.issueWarning({
            guildId,
            playerId: member.playerId,
            playerName: member.playerId,
            discordId: null,
            warningType: "RAID",
            severity: 1,
            reason: `Raid ${raid.raidId}: Score ${score.toLocaleString()} below personal best ${best.toLocaleString()}`,
            isAuto: true,
            createdBy: null,
          })
        }
      }
    } catch (error) {
      console.error(`Error checking raid goals for guild ${guildId}:`, error)
    }
  }
}
