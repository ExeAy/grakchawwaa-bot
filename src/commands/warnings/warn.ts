import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { WarningType } from "../../db/warning-client"

interface CommandResponse<T = undefined> {
  success: boolean
  response: {
    content: string
    ephemeral?: boolean
  }
  value?: T
}

const WARNING_TYPE_CHOICES = [
  { name: "Tickets", value: "TICKETS" },
  { name: "Raid", value: "RAID" },
  { name: "TB Deploy", value: "TB_DEPLOY" },
  { name: "TB Platoon", value: "TB_PLATOON" },
  { name: "TW Defense", value: "TW_DEFENSE" },
  { name: "TW Attack", value: "TW_ATTACK" },
  { name: "General", value: "MANUAL" },
] as const

export class WarnCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("warn")
        .setDescription("Issue a manual warning to a player")
        .addStringOption((option) =>
          option
            .setName("player-name")
            .setDescription("In-game name of the player to warn")
            .setRequired(true),
        )
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Type of warning")
            .setRequired(true)
            .addChoices(...WARNING_TYPE_CHOICES),
        )
        .addIntegerOption((option) =>
          option
            .setName("severity")
            .setDescription("Severity level (1 = low, 2 = medium, 3 = high)")
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(3),
        )
        .addStringOption((option) =>
          option
            .setName("reason")
            .setDescription("Reason for the warning")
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
      const playerName = interaction.options.getString("player-name", true)
      const warningType = interaction.options.getString(
        "type",
        true,
      ) as WarningType
      const severity = interaction.options.getInteger("severity", true)
      const reason = interaction.options.getString("reason", true)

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

      // Find the warned player in the guild to get their playerId
      const guildData = await container.comlinkClient.getGuild(
        playerData.guildId,
        false,
      )
      if (!guildData?.guild?.member) {
        return await interaction.editReply({
          content:
            "Could not retrieve guild data. Please try again later.",
        })
      }

      // Find the target player by name (case-insensitive)
      const targetMember = guildData.guild.member.find(
        (m) => m.playerName.toLowerCase() === playerName.toLowerCase(),
      )

      if (!targetMember) {
        return await interaction.editReply({
          content: `Could not find player "${playerName}" in your guild. Please check the spelling.`,
        })
      }

      // Try to find their discord ID
      const targetAllyCodeData = await container.cachedComlinkClient.getPlayer(
        targetMember.playerId,
      )
      let discordId: string | null = null
      if (targetAllyCodeData?.allyCode) {
        discordId = await container.playerClient.findDiscordIdByAllyCode(
          targetAllyCodeData.allyCode.toString(),
        )
      }

      // Add the warning
      const warning = await container.warningClient.addWarning(
        playerData.guildId,
        targetMember.playerId,
        targetMember.playerName,
        discordId,
        warningType,
        severity,
        reason,
        false,
        interaction.user.id,
      )

      if (!warning) {
        return await interaction.editReply({
          content: "Failed to issue warning. Please try again later.",
        })
      }

      const severityLabel = ["Low", "Medium", "High"][severity - 1] ?? "Unknown"

      return await interaction.editReply({
        content:
          `Warning #${warning.id} issued to **${targetMember.playerName}**\n` +
          `Type: ${warningType} | Severity: ${severityLabel} (${severity})\n` +
          `Reason: ${reason}`,
      })
    } catch (error) {
      if (!interaction.deferred) {
        return await interaction.reply({
          content:
            "An error occurred while processing your request. Please try again later.",
          ephemeral: true,
        })
      }

      console.error("Error in warn command:", error)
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
