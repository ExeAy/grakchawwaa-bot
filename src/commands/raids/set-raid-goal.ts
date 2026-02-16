import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"

const RAID_CHOICES = [
  { name: "Sith Triumvirate", value: "sith" },
  { name: "Heroic Rancor", value: "rancor" },
  { name: "Krayt Dragon", value: "krayt" },
] as const

export class SetRaidGoalCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("set-raid-goal")
        .setDescription("Set a raid score goal for a player or guild-wide")
        .addStringOption((option) =>
          option
            .setName("raid")
            .setDescription("The raid to set a goal for")
            .setRequired(true)
            .addChoices(...RAID_CHOICES),
        )
        .addIntegerOption((option) =>
          option
            .setName("score")
            .setDescription("Target score to achieve")
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName("player-name")
            .setDescription(
              "Player name to set the goal for (omit for guild-wide goal)",
            )
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      await interaction.deferReply()

      const raid = interaction.options.getString("raid", true)
      const score = interaction.options.getInteger("score", true)
      const playerName = interaction.options.getString("player-name")

      if (score < 0) {
        return interaction.editReply({
          content: "Score must be a positive number.",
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

      // Resolve player ID if a player name was provided
      let resolvedPlayerId: string | null = null
      if (playerName) {
        const guildData = await container.comlinkClient.getGuild(guildId, true)
        const member = guildData?.guild?.member?.find(
          (m) => m.playerName.toLowerCase() === playerName.toLowerCase(),
        )
        if (!member) {
          return interaction.editReply({
            content: `Could not find a guild member named "${playerName}".`,
          })
        }
        resolvedPlayerId = member.playerId
      }

      const success = await container.raidClient.upsertGoal(
        guildId,
        resolvedPlayerId,
        raid,
        score,
        interaction.user.id,
      )

      if (!success) {
        return interaction.editReply({
          content: "Failed to set the raid goal. Please try again later.",
        })
      }

      const raidLabel =
        RAID_CHOICES.find((c) => c.value === raid)?.name ?? raid
      const targetLabel = playerName
        ? `player **${playerName}**`
        : "the **entire guild**"
      const formattedScore = score.toLocaleString()

      return interaction.editReply({
        content: `Set ${raidLabel} goal of **${formattedScore}** for ${targetLabel}.`,
      })
    } catch (error) {
      console.error("Error in set-raid-goal command:", error)

      if (!interaction.deferred) {
        return interaction.reply({
          content:
            "An error occurred while setting the raid goal. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.editReply({
        content:
          "An error occurred while setting the raid goal. Please try again later.",
      })
    }
  }
}
