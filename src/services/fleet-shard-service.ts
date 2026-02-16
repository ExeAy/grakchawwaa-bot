import { container } from "@sapphire/pieces"
import { EmbedBuilder } from "discord.js"
import { DiscordBotClient } from "../discord-bot-client"
import { FleetShardMemberRow } from "../db/fleet-shard-client"

export class FleetShardService {
  private client: DiscordBotClient
  private checkInterval: NodeJS.Timeout | null = null
  private isDevMode: boolean
  private remindersSent: Set<string> = new Set() // "discordId:date:hour"
  private static CHECK_FREQUENCY = 5 * 60 * 1000 // 5 minutes
  private static REMINDER_BEFORE_PAYOUT = 60 // minutes

  constructor(client: DiscordBotClient) {
    this.client = client
    this.isDevMode = process.env.NODE_ENV === "development"
  }

  public start(): void {
    console.log(
      `Starting fleet shard service in ${this.isDevMode ? "development" : "production"} mode`,
    )

    if (this.isDevMode) {
      console.log("Fleet shard service: dev mode, skipping reminders")
    } else {
      this.checkInterval = setInterval(() => {
        this.checkPayoutReminders()
      }, FleetShardService.CHECK_FREQUENCY)
    }
  }

  public stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
    this.remindersSent.clear()
  }

  private async checkPayoutReminders(): Promise<void> {
    try {
      const allMembers = await container.fleetShardClient.getAllMembers()
      const now = new Date()
      const todayKey = now.toISOString().slice(0, 10)

      for (const member of allMembers) {
        const reminderKey = `${member.discord_id}:${todayKey}:${member.payout_hour}`
        if (this.remindersSent.has(reminderKey)) continue

        const payoutTimeUTC = this.getPayoutTimeUTC(member, now)
        const minutesUntil = (payoutTimeUTC.getTime() - now.getTime()) / 60000

        if (minutesUntil > 0 && minutesUntil <= FleetShardService.REMINDER_BEFORE_PAYOUT) {
          this.remindersSent.add(reminderKey)
          await this.sendPayoutReminder(member.discord_id, Math.floor(minutesUntil))
        }
      }
    } catch (error) {
      console.error("Error checking payout reminders:", error)
    }
  }

  private getPayoutTimeUTC(member: FleetShardMemberRow, referenceDate: Date): Date {
    // For simplicity, treat payout_hour/payout_minute as UTC
    // A more complete implementation would handle timezone conversion
    const payout = new Date(referenceDate)
    payout.setUTCHours(member.payout_hour, member.payout_minute, 0, 0)
    if (payout < referenceDate) {
      payout.setUTCDate(payout.getUTCDate() + 1)
    }
    return payout
  }

  private async sendPayoutReminder(discordId: string, minutesUntil: number): Promise<void> {
    try {
      const user = await this.client.users.fetch(discordId)
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle("⏰ Fleet Payout Reminder")
        .setDescription(`Your fleet arena payout is in **${minutesUntil} minutes**!`)
        .setTimestamp()

      await user.send({ embeds: [embed] })
    } catch (error) {
      console.warn(`Could not send payout reminder to ${discordId}:`, error)
    }
  }

  public static getPayoutSchedule(
    members: FleetShardMemberRow[],
  ): { member: FleetShardMemberRow; hasConflict: boolean }[] {
    const sorted = [...members].sort((a, b) => {
      const timeA = a.payout_hour * 60 + a.payout_minute
      const timeB = b.payout_hour * 60 + b.payout_minute
      return timeA - timeB
    })

    return sorted.map((member, index) => {
      const memberTime = member.payout_hour * 60 + member.payout_minute
      let hasConflict = false

      for (let i = 0; i < sorted.length; i++) {
        if (i === index) continue
        const otherTime = sorted[i]!.payout_hour * 60 + sorted[i]!.payout_minute
        if (Math.abs(memberTime - otherTime) <= 15) {
          hasConflict = true
          break
        }
      }

      return { member, hasConflict }
    })
  }
}
