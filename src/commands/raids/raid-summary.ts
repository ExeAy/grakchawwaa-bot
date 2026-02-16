import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { EmbedBuilder } from "discord.js"
import { RaidResultRow } from "../../db/raid-client"

const RAID_NAMES: Record<string, string> = {
  sith: "Sith Triumvirate",
  rancor: "Heroic Rancor",
  krayt: "Krayt Dragon",
}

export class RaidSummaryCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("raid-summary")
        .setDescription("Show recent raid results")
        .addIntegerOption((option) =>
          option
            .setName("count")
            .setDescription("Number of recent raids to show (default 5, max 10)")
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

      const count = interaction.options.getInteger("count") ?? 5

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

      const results = await container.raidClient.getRecentRaids(guildId, count)

      if (results.length === 0) {
        return interaction.editReply({
          content: "No raid results found for your guild.",
        })
      }

      // Send first embed as editReply, rest as followUp
      const embeds = await this.buildRaidEmbeds(results, guildId)

      if (embeds.length === 0) {
        return interaction.editReply({
          content: "No raid results found for your guild.",
        })
      }

      await interaction.editReply({ embeds: [embeds[0]!] })

      for (let i = 1; i < embeds.length; i++) {
        await interaction.followUp({ embeds: [embeds[i]!] })
      }
    } catch (error) {
      console.error("Error in raid-summary command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while fetching raid results. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while fetching raid results. Please try again later.",
      })
    }
  }

  private async buildRaidEmbeds(
    results: RaidResultRow[],
    guildId: string,
  ): Promise<EmbedBuilder[]> {
    const embeds: EmbedBuilder[] = []

    for (const raid of results) {
      const raidName = RAID_NAMES[raid.raid_id] ?? raid.raid_id
      const endDate = new Date(raid.end_time)
      const dateStr = endDate.toISOString().slice(0, 10)

      // Get goals for this raid
      const goals = await container.raidClient.getGoals(guildId, raid.raid_id)
      const guildWideGoal = goals.find((g) => g.player_id === null)
      const playerGoals = new Map(
        goals
          .filter((g) => g.player_id !== null)
          .map((g) => [g.player_id!, g.goal_score]),
      )

      // Get personal bests for this raid
      const personalBests = await container.raidClient.getAllPersonalBests(
        guildId,
        raid.raid_id,
      )
      const pbMap = new Map(
        personalBests.map((pb) => [pb.player_id, pb.best_score]),
      )

      const embed = new EmbedBuilder()
        .setColor(0x0099ff)
        .setTitle(`${raidName} - ${dateStr}`)
        .setTimestamp(endDate)

      // Sort members by score descending
      const memberEntries = Object.entries(raid.member_results)
      memberEntries.sort(([, a], [, b]) => b.progress - a.progress)

      // Show top performers (up to 15 to stay within embed limits)
      const topPerformers = memberEntries.slice(0, 15)
      const lines: string[] = []

      for (const [playerId, result] of topPerformers) {
        const score = result.progress
        const formattedScore = score.toLocaleString()
        let line = `**#${result.rank}** ${playerId}: ${formattedScore}`

        // Check against goals
        const playerGoal = playerGoals.get(playerId) ?? guildWideGoal?.goal_score
        if (playerGoal !== undefined) {
          if (score >= playerGoal) {
            line += ` (goal: ${playerGoal.toLocaleString()} - exceeded)`
          } else {
            line += ` (goal: ${playerGoal.toLocaleString()} - missed)`
          }
        }

        // Check personal best
        const pb = pbMap.get(playerId)
        if (pb !== undefined && score > pb) {
          line += " | NEW PB!"
        }

        lines.push(line)
      }

      if (memberEntries.length > 15) {
        lines.push(`\n*...and ${memberEntries.length - 15} more members*`)
      }

      embed.setDescription(lines.join("\n") || "No member results recorded.")

      if (guildWideGoal) {
        embed.setFooter({
          text: `Guild-wide goal: ${guildWideGoal.goal_score.toLocaleString()}`,
        })
      }

      embeds.push(embed)
    }

    return embeds
  }
}
