import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { EmbedBuilder } from "discord.js"

export class TBSummaryCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("tb-summary")
        .setDescription("Show Territory Battle results summary")
        .addStringOption((option) =>
          option
            .setName("event-id")
            .setDescription("TB event ID (defaults to latest)")
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      await interaction.deferReply()

      const eventIdInput = interaction.options.getString("event-id")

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

      // Resolve event ID
      let eventId = eventIdInput
      let tbResult = null

      if (eventId) {
        const results = await container.tbClient.getRecentTBResults(guildId, 20)
        tbResult = results.find((r) => r.event_id === eventId) ?? null
      } else {
        const results = await container.tbClient.getRecentTBResults(guildId, 1)
        if (results.length > 0 && results[0]) {
          tbResult = results[0]
          eventId = tbResult.event_id
        }
      }

      if (!tbResult || !eventId) {
        return interaction.editReply({
          content: "No TB results found for your guild.",
        })
      }

      // Get player results for this TB
      const playerResults = await container.tbClient.getPlayerResults(
        guildId,
        eventId,
      )

      // Get all personal bests for comparison
      const personalBests = await container.tbClient.getAllPersonalBests(guildId)
      const pbMap = new Map(
        personalBests.map((pb) => [pb.player_id, pb.best_waves]),
      )

      // Build the summary embed
      const tbType = tbResult.tb_type ?? "Unknown"
      const totalScore = tbResult.total_score
        ? parseInt(tbResult.total_score).toLocaleString()
        : "N/A"
      const stars = tbResult.stars ?? 0

      const starDisplay = "\u2B50".repeat(stars)

      const embed = new EmbedBuilder()
        .setColor(0x00cc66)
        .setTitle(`Territory Battle - ${tbType}`)
        .setDescription(
          `**Total Score:** ${totalScore}\n**Stars:** ${starDisplay} (${stars})\n**Event:** \`${eventId}\``,
        )
        .setTimestamp(new Date(tbResult.created_at))

      if (playerResults.length > 0) {
        // Show per-player stats (up to 20 to stay within embed limits)
        const displayResults = playerResults.slice(0, 20)
        const lines: string[] = []

        for (const pr of displayResults) {
          const contribution = parseInt(pr.score_contribution).toLocaleString()
          let line =
            `**${pr.player_name}**: ${pr.waves_cleared} waves, ` +
            `${pr.deploys} deploys, ${pr.platoons} platoons ` +
            `(${contribution} pts)`

          // Compare waves to personal best
          const pb = pbMap.get(pr.player_id)
          if (pb !== undefined && pr.waves_cleared > pb) {
            line += " | NEW PB!"
          } else if (pb !== undefined) {
            line += ` | PB: ${pb}`
          }

          lines.push(line)
        }

        if (playerResults.length > 20) {
          lines.push(
            `\n*...and ${playerResults.length - 20} more members*`,
          )
        }

        embed.addFields({
          name: `Player Results (${playerResults.length} members)`,
          value: lines.join("\n").slice(0, 1024),
        })
      } else {
        embed.addFields({
          name: "Player Results",
          value: "No individual player results recorded for this TB.",
        })
      }

      // Show deadlines if any
      const deadlines = await container.tbClient.getDeadlines(guildId, eventId)
      if (deadlines.length > 0) {
        const deadlineLines = deadlines.map((d) => {
          const time = new Date(d.deadline_time)
          const timeStr =
            time.toISOString().replace("T", " ").slice(0, 16) + " UTC"
          const isPast = time.getTime() < Date.now()
          const status = isPast ? "(passed)" : "(upcoming)"
          return `Phase ${d.phase} - ${d.deadline_type}: ${timeStr} ${status}`
        })

        embed.addFields({
          name: "Deadlines",
          value: deadlineLines.join("\n").slice(0, 1024),
        })
      }

      return interaction.editReply({ embeds: [embed] })
    } catch (error) {
      console.error("Error in tb-summary command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while fetching TB results. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while fetching TB results. Please try again later.",
      })
    }
  }
}
