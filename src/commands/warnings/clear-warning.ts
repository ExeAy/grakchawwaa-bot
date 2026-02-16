import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"

interface CommandResponse<T = undefined> {
  success: boolean
  response: {
    content: string
    ephemeral?: boolean
  }
  value?: T
}

export class ClearWarningCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("clear-warning")
        .setDescription("Remove a warning by ID")
        .addIntegerOption((option) =>
          option
            .setName("id")
            .setDescription("Warning ID to remove")
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName("ally-code")
            .setDescription(
              "Your ally code to identify your guild (optional)",
            )
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      const warningId = interaction.options.getInteger("id", true)

      const allyCodeResponse = await this.resolveAllyCode(interaction)
      if (!allyCodeResponse.success || !allyCodeResponse.value) {
        return await interaction.reply(allyCodeResponse.response)
      }

      await interaction.deferReply()

      // Get guild ID from the ally code
      const playerData = await container.comlinkClient.getPlayer(
        allyCodeResponse.value,
      )
      if (!playerData?.guildId) {
        return await interaction.editReply({
          content:
            "Could not find your guild. Please make sure your ally code belongs to a guild member.",
        })
      }

      // Delete the warning (requires matching guildId for security)
      const success = await container.warningClient.deleteWarning(
        warningId,
        playerData.guildId,
      )

      if (!success) {
        return await interaction.editReply({
          content: `Could not remove warning #${warningId}. It may not exist or does not belong to your guild.`,
        })
      }

      return await interaction.editReply({
        content: `Successfully removed warning #${warningId}.`,
      })
    } catch (error) {
      if (!interaction.deferred) {
        return await interaction.reply({
          content:
            "An error occurred while processing your request. Please try again later.",
          ephemeral: true,
        })
      }

      console.error("Error in clear-warning command:", error)
      return await interaction.editReply({
        content:
          "An error occurred while processing your request. Please try again later.",
      })
    }
  }

  private async resolveAllyCode(
    interaction: Command.ChatInputCommandInteraction,
  ): Promise<CommandResponse<string>> {
    const inputAllyCode = interaction.options.getString("ally-code")
    const allyCode = inputAllyCode?.replace(/-/g, "") ?? null

    if (!allyCode) {
      const player = await container.playerClient.getPlayer(
        interaction.user.id,
      )
      if (!player?.allyCode) {
        return {
          success: false,
          response: {
            content:
              "You don't have a registered ally code. Please provide an ally code or register with `/register-player`.",
            ephemeral: true,
          },
        }
      }
      return {
        success: true,
        response: { content: "" },
        value: player.allyCode,
      }
    }

    return {
      success: true,
      response: { content: "" },
      value: allyCode,
    }
  }
}
