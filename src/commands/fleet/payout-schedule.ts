import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { EmbedBuilder, userMention } from "discord.js"

/**
 * Converts a payout time from a given timezone to UTC minutes-from-midnight.
 * Falls back to treating the timezone offset as hours if Intl fails.
 */
function toUTCMinutes(hour: number, minute: number, timezone: string): number {
  try {
    // Use a reference date to calculate the UTC offset for the timezone
    const refDate = new Date("2026-01-15T12:00:00Z")
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    })
    const parts = formatter.formatToParts(refDate)
    const localHour = parseInt(
      parts.find((p) => p.type === "hour")?.value ?? "12",
      10,
    )
    const localMinute = parseInt(
      parts.find((p) => p.type === "minute")?.value ?? "0",
      10,
    )

    // Offset in minutes: local - UTC
    const offsetMinutes = (localHour * 60 + localMinute) - (12 * 60)

    // Convert the member's local payout time to UTC
    const localTotalMinutes = hour * 60 + minute
    let utcTotalMinutes = localTotalMinutes - offsetMinutes
    // Wrap around midnight
    utcTotalMinutes = ((utcTotalMinutes % 1440) + 1440) % 1440
    return utcTotalMinutes
  } catch {
    // If timezone is not recognized, assume it is UTC
    return ((hour * 60 + minute) % 1440 + 1440) % 1440
  }
}

function formatMinutesAsTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24
  const m = totalMinutes % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

export class PayoutScheduleCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("payout-schedule")
        .setDescription("Show all fleet payout times for this server"),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      await interaction.deferReply()

      if (!interaction.guildId) {
        return interaction.editReply({
          content: "This command can only be used in a server.",
        })
      }

      const members = await container.fleetShardClient.getServerMembers(
        interaction.guildId,
      )

      if (members.length === 0) {
        return interaction.editReply({
          content:
            "No payout registrations found for this server. Use `/register-payout` to add yours.",
        })
      }

      // Calculate UTC times and sort
      const membersWithUTC = members.map((m) => ({
        ...m,
        utcMinutes: toUTCMinutes(m.payout_hour, m.payout_minute, m.timezone),
      }))

      membersWithUTC.sort((a, b) => a.utcMinutes - b.utcMinutes)

      // Detect conflicts (payouts within +/- 15 minutes of each other)
      const conflictSet = new Set<string>()
      for (let i = 0; i < membersWithUTC.length; i++) {
        for (let j = i + 1; j < membersWithUTC.length; j++) {
          const memberI = membersWithUTC[i]!
          const memberJ = membersWithUTC[j]!
          const diff = Math.abs(memberI.utcMinutes - memberJ.utcMinutes)
          // Account for midnight wrap-around
          const wrappedDiff = Math.min(diff, 1440 - diff)
          if (wrappedDiff <= 15) {
            conflictSet.add(memberI.discord_id)
            conflictSet.add(memberJ.discord_id)
          }
        }
      }

      // Build embed
      const embed = new EmbedBuilder()
        .setColor(0x3399ff)
        .setTitle("Fleet Arena Payout Schedule")
        .setDescription(`${members.length} members registered`)
        .setTimestamp()

      const lines: string[] = []

      for (const member of membersWithUTC) {
        const utcTime = formatMinutesAsTime(member.utcMinutes)
        const localTime = `${String(member.payout_hour).padStart(2, "0")}:${String(member.payout_minute).padStart(2, "0")}`
        const mention = userMention(member.discord_id)
        const hasConflict = conflictSet.has(member.discord_id)
        const conflictWarning = hasConflict ? " \u26A0\uFE0F" : ""

        lines.push(
          `**${utcTime} UTC** (${localTime} ${member.timezone}) - ${mention}${conflictWarning}`,
        )
      }

      embed.addFields({
        name: "Payout Times",
        value: lines.join("\n").slice(0, 1024),
      })

      if (conflictSet.size > 0) {
        embed.setFooter({
          text: "\u26A0\uFE0F indicates payouts within 15 minutes of another member",
        })
      }

      return interaction.editReply({ embeds: [embed] })
    } catch (error) {
      console.error("Error in payout-schedule command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while fetching the payout schedule. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while fetching the payout schedule. Please try again later.",
      })
    }
  }
}
