import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"

export class RegisterPayoutCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("register-payout")
        .setDescription("Register your fleet arena payout time")
        .addIntegerOption((option) =>
          option
            .setName("hour")
            .setDescription("Payout hour (0-23)")
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(23),
        )
        .addIntegerOption((option) =>
          option
            .setName("minute")
            .setDescription("Payout minute (0-59)")
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(59),
        )
        .addStringOption((option) =>
          option
            .setName("timezone")
            .setDescription("Your timezone (default: UTC)")
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      const hour = interaction.options.getInteger("hour", true)
      const minute = interaction.options.getInteger("minute", true)
      const timezone = interaction.options.getString("timezone") ?? "UTC"

      if (!interaction.guildId) {
        return interaction.reply({
          content: "This command can only be used in a server.",
          ephemeral: true,
        })
      }

      const success = await container.fleetShardClient.registerPayout(
        interaction.user.id,
        interaction.guildId,
        hour,
        minute,
        timezone,
      )

      if (!success) {
        return interaction.reply({
          content:
            "Failed to register your payout time. Please try again later.",
          ephemeral: true,
        })
      }

      const formattedTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`

      return interaction.reply({
        content: `Registered your fleet arena payout at **${formattedTime} ${timezone}**.`,
      })
    } catch (error) {
      console.error("Error in register-payout command:", error)
      return interaction.reply({
        content:
          "An error occurred while registering your payout. Please try again later.",
        ephemeral: true,
      })
    }
  }
}
