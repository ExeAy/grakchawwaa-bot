import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { EmbedBuilder } from "discord.js"
import { TWResultRow } from "../../db/tw-client"

export class TWSummaryCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("tw-summary")
        .setDescription("Show recent Territory War results")
        .addIntegerOption((option) =>
          option
            .setName("count")
            .setDescription(
              "Number of recent TWs to show (default 3, max 10)",
            )
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(10),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      await interaction.deferReply()

      const count = interaction.options.getInteger("count") ?? 3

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

      const results = await container.twClient.getRecentTWs(guildId, count)

      if (results.length === 0) {
        return interaction.editReply({
          content: "No Territory War results found for your guild.",
        })
      }

      // Build overview embed showing all TW results
      const overviewEmbed = this.buildOverviewEmbed(results)
      await interaction.editReply({ embeds: [overviewEmbed] })

      // For the most recent TW, show per-player stats
      const latestTW = results[0]!
      const playerResults = await container.twClient.getPlayerResults(
        guildId,
        latestTW.tw_id,
      )

      if (playerResults.length > 0) {
        const playerEmbed = new EmbedBuilder()
          .setColor(0xff6600)
          .setTitle("Latest TW - Player Stats")
          .setTimestamp(
            latestTW.end_time ? new Date(latestTW.end_time) : new Date(),
          )

        const lines: string[] = []
        const displayResults = playerResults.slice(0, 25)

        for (const pr of displayResults) {
          const winRate =
            pr.attacks > 0
              ? Math.round((pr.wins / pr.attacks) * 100)
              : 0
          const defenseIcon = pr.defense_set ? "\u2705" : "\u274C"
          lines.push(
            `**${pr.player_name}**: ${pr.attacks} atk (${pr.wins}W/${pr.losses}L, ${winRate}%) | ` +
              `Def: ${defenseIcon}` +
              (pr.losses_with_tm > 0
                ? ` | TM losses: ${pr.losses_with_tm}`
                : ""),
          )
        }

        if (playerResults.length > 25) {
          lines.push(
            `\n*...and ${playerResults.length - 25} more members*`,
          )
        }

        playerEmbed.setDescription(lines.join("\n").slice(0, 4096))
        await interaction.followUp({ embeds: [playerEmbed] })
      }
    } catch (error) {
      console.error("Error in tw-summary command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while fetching TW results. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while fetching TW results. Please try again later.",
      })
    }
  }

  private buildOverviewEmbed(results: TWResultRow[]): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setColor(0xff6600)
      .setTitle("Territory War Results")
      .setTimestamp()

    const lines: string[] = []

    for (const tw of results) {
      const isWin = tw.score > tw.opponent_score
      const resultIcon = isWin ? "\u2705 WIN" : "\u274C LOSS"
      const endDate = tw.end_time
        ? new Date(tw.end_time).toISOString().slice(0, 10)
        : "Unknown date"
      const power = tw.power.toLocaleString()

      lines.push(
        `**${endDate}** - ${resultIcon}\n` +
          `Score: **${tw.score.toLocaleString()}** vs **${tw.opponent_score.toLocaleString()}** | ` +
          `GP: ${power}`,
      )
    }

    // Calculate win/loss record
    const wins = results.filter((r) => r.score > r.opponent_score).length
    const losses = results.length - wins

    embed.setDescription(lines.join("\n\n"))
    embed.setFooter({
      text: `Record: ${wins}W - ${losses}L (last ${results.length} wars)`,
    })

    return embed
  }
}
