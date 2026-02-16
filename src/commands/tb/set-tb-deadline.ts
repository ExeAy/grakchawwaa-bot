import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"

const DEADLINE_TYPE_CHOICES = [
  { name: "Platoon", value: "platoon" },
  { name: "Deploy", value: "deploy" },
  { name: "Combat Missions", value: "combat_missions" },
] as const

/**
 * Parses a time string that can be either:
 * - A relative time like "2h", "30m", "1d", "1d2h", "1d2h30m"
 * - An ISO 8601 timestamp like "2026-02-17T18:00:00Z"
 *
 * Returns a Date object, or null if parsing fails.
 */
function parseTime(input: string): Date | null {
  // Try relative time patterns first
  const relativePattern = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?$/i
  const match = input.trim().match(relativePattern)

  if (match && (match[1] || match[2] || match[3])) {
    const days = parseInt(match[1] ?? "0", 10)
    const hours = parseInt(match[2] ?? "0", 10)
    const minutes = parseInt(match[3] ?? "0", 10)

    const now = new Date()
    now.setDate(now.getDate() + days)
    now.setHours(now.getHours() + hours)
    now.setMinutes(now.getMinutes() + minutes)
    return now
  }

  // Try ISO timestamp
  const parsed = new Date(input.trim())
  if (!isNaN(parsed.getTime())) {
    return parsed
  }

  return null
}

export class SetTBDeadlineCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("set-tb-deadline")
        .setDescription("Set a Territory Battle deadline")
        .addIntegerOption((option) =>
          option
            .setName("phase")
            .setDescription("TB phase number")
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(6),
        )
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Type of deadline")
            .setRequired(true)
            .addChoices(...DEADLINE_TYPE_CHOICES),
        )
        .addStringOption((option) =>
          option
            .setName("time")
            .setDescription(
              'Deadline time - ISO timestamp (2026-02-17T18:00:00Z) or relative (2h, 30m, 1d)',
            )
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName("event-id")
            .setDescription("TB event ID (defaults to current TB)")
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      await interaction.deferReply()

      const phase = interaction.options.getInteger("phase", true)
      const type = interaction.options.getString("type", true)
      const timeInput = interaction.options.getString("time", true)
      const eventIdInput = interaction.options.getString("event-id")

      // Parse the time
      const parsedTime = parseTime(timeInput)
      if (!parsedTime) {
        return interaction.editReply({
          content:
            'Invalid time format. Use an ISO timestamp (e.g. `2026-02-17T18:00:00Z`) or a relative time (e.g. `2h`, `30m`, `1d`).',
        })
      }

      if (parsedTime.getTime() <= Date.now()) {
        return interaction.editReply({
          content: "Deadline must be in the future.",
        })
      }

      // Resolve guildId from the command user
      const player = await container.playerClient.getPlayer(
        interaction.user.id,
      )
      if (!player?.allyCode) {
        return interaction.editReply({
          content:
            "You need to register with `/register-player` first.",
        })
      }

      const playerData = await container.comlinkClient.getPlayer(
        player.allyCode,
      )
      const guildId = playerData?.guildId
      if (!guildId) {
        return interaction.editReply({
          content:
            "Could not find your guild. Make sure your registered ally code is in a guild.",
        })
      }

      // Resolve event ID - use provided or try to find the current TB
      let eventId = eventIdInput
      if (!eventId) {
        const recentResults = await container.tbClient.getRecentTBResults(
          guildId,
          1,
        )
        if (recentResults.length > 0 && recentResults[0]) {
          eventId = recentResults[0].event_id
        } else {
          return interaction.editReply({
            content:
              "No recent TB events found. Please provide an `event-id` manually.",
          })
        }
      }

      const success = await container.tbClient.setDeadline(
        guildId,
        eventId,
        phase,
        type,
        parsedTime,
        interaction.user.id,
      )

      if (!success) {
        return interaction.editReply({
          content:
            "Failed to set the TB deadline. Please try again later.",
        })
      }

      const typeLabel =
        DEADLINE_TYPE_CHOICES.find((c) => c.value === type)?.name ?? type
      const timeStr = parsedTime.toISOString().replace("T", " ").slice(0, 16) + " UTC"

      return interaction.editReply({
        content:
          `Set **${typeLabel}** deadline for **Phase ${phase}** at **${timeStr}** (Event: \`${eventId}\`).`,
      })
    } catch (error) {
      console.error("Error in set-tb-deadline command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while setting the TB deadline. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while setting the TB deadline. Please try again later.",
      })
    }
  }
}
