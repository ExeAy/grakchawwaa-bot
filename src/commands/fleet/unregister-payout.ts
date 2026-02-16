import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"

export class UnregisterPayoutCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("unregister-payout")
        .setDescription("Remove your fleet arena payout registration"),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      if (!interaction.guildId) {
        return interaction.reply({
          content: "This command can only be used in a server.",
          ephemeral: true,
        })
      }

      const success = await container.fleetShardClient.unregisterPayout(
        interaction.user.id,
        interaction.guildId,
      )

      if (!success) {
        return interaction.reply({
          content:
            "Failed to remove your payout registration. Please try again later.",
          ephemeral: true,
        })
      }

      return interaction.reply({
        content: "Your fleet arena payout registration has been removed.",
      })
    } catch (error) {
      console.error("Error in unregister-payout command:", error)
      return interaction.reply({
        content:
          "An error occurred while removing your payout. Please try again later.",
        ephemeral: true,
      })
    }
  }
}
