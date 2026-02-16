import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { EmbedBuilder } from "discord.js"
import { WarningRow, WarningType } from "../../db/warning-client"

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

const WARNINGS_PER_PAGE = 10

export class WarningsCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("warnings")
        .setDescription("View warning history")
        .addStringOption((option) =>
          option
            .setName("player-name")
            .setDescription("Filter by player name (optional)")
            .setRequired(false),
        )
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Filter by warning type (optional)")
            .setRequired(false)
            .addChoices(...WARNING_TYPE_CHOICES),
        )
        .addIntegerOption((option) =>
          option
            .setName("days")
            .setDescription("Number of days to look back (default: 30)")
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(365),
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
      const playerName = interaction.options.getString("player-name")
      const warningType = interaction.options.getString("type")
      const days = interaction.options.getInteger("days") ?? 30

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

      // Fetch warnings based on filters
      let warnings: WarningRow[]

      if (warningType) {
        warnings = await container.warningClient.getWarningsByType(
          playerData.guildId,
          warningType as WarningType,
          days,
        )
      } else {
        warnings = await container.warningClient.getRecentWarnings(
          playerData.guildId,
          days,
        )
      }

      // Filter by player name if provided
      if (playerName) {
        warnings = warnings.filter(
          (w) =>
            w.player_name.toLowerCase().includes(playerName.toLowerCase()),
        )
      }

      if (warnings.length === 0) {
        const filterDesc = this.buildFilterDescription(
          playerName,
          warningType,
          days,
        )
        return await interaction.editReply({
          content: `No warnings found${filterDesc}.`,
        })
      }

      // Paginate: show first page
      const totalPages = Math.ceil(warnings.length / WARNINGS_PER_PAGE)
      const pageWarnings = warnings.slice(0, WARNINGS_PER_PAGE)

      const embed = this.buildWarningsEmbed(
        pageWarnings,
        1,
        totalPages,
        warnings.length,
        playerName,
        warningType,
        days,
        playerData.guildName || "Unknown Guild",
      )

      return await interaction.editReply({ embeds: [embed] })
    } catch (error) {
      if (!interaction.deferred) {
        return await interaction.reply({
          content:
            "An error occurred while processing your request. Please try again later.",
          ephemeral: true,
        })
      }

      console.error("Error in warnings command:", error)
      return await interaction.editReply({
        content:
          "An error occurred while processing your request. Please try again later.",
      })
    }
  }

  private buildWarningsEmbed(
    warnings: WarningRow[],
    page: number,
    totalPages: number,
    totalCount: number,
    playerName: string | null,
    warningType: string | null,
    days: number,
    guildName: string,
  ): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle(`Warnings - ${guildName}`)
      .setColor(0xff9900)
      .setFooter({
        text: `Page ${page}/${totalPages} | ${totalCount} total warnings | Last ${days} days`,
      })
      .setTimestamp()

    const filterParts: string[] = []
    if (playerName) filterParts.push(`Player: ${playerName}`)
    if (warningType) filterParts.push(`Type: ${warningType}`)
    if (filterParts.length > 0) {
      embed.setDescription(`Filters: ${filterParts.join(" | ")}`)
    }

    for (const warning of warnings) {
      const severityLabel =
        ["Low", "Medium", "High"][warning.severity - 1] ?? "Unknown"
      const date = new Date(warning.created_at).toLocaleDateString()
      const autoTag = warning.is_auto ? " [Auto]" : ""

      embed.addFields({
        name: `#${warning.id} - ${warning.player_name}${autoTag}`,
        value:
          `**Type:** ${warning.warning_type} | **Severity:** ${severityLabel} (${warning.severity})\n` +
          `**Reason:** ${warning.reason}\n` +
          `**Date:** ${date}`,
        inline: false,
      })
    }

    return embed
  }

  private buildFilterDescription(
    playerName: string | null,
    warningType: string | null,
    days: number,
  ): string {
    const parts: string[] = []
    if (playerName) parts.push(`player "${playerName}"`)
    if (warningType) parts.push(`type "${warningType}"`)
    parts.push(`last ${days} days`)
    return ` for ${parts.join(", ")}`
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
