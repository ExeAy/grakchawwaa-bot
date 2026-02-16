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

interface ComlinkGuildMember {
  playerId: string
  playerName: string
  memberLevel: number
}

interface ComlinkPlayerData {
  playerId: string
  allyCode: number
  guildId?: string
  guildName?: string
}

interface ComlinkGuildData {
  member?: ComlinkGuildMember[]
}

export class SyncRegistryCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("sync-registry")
        .setDescription(
          "Sync guild members with SWGOH Registry for auto-registration",
        )
        .addStringOption((option) =>
          option
            .setName("ally-code")
            .setDescription("Ally code of a guild member (optional)")
            .setRequired(false),
        ),
    )
  }

  public override async chatInputRun(
    interaction: Command.ChatInputCommandInteraction,
  ) {
    try {
      const allyCodeResponse = await this.resolveAllyCode(interaction)
      if (!allyCodeResponse.success || !allyCodeResponse.value) {
        return await interaction.reply(allyCodeResponse.response)
      }

      await interaction.deferReply()

      // Check if the registry client is configured
      if (!container.registryClient.isConfigured()) {
        return await interaction.editReply({
          content:
            "SWGOH Registry integration is not configured. Please contact the bot administrator.",
        })
      }

      // Fetch guild data
      const guildData = await this.fetchGuildData(allyCodeResponse.value)
      if (!guildData.success || !guildData.value) {
        return await interaction.editReply(guildData.response)
      }

      // Verify officer permission
      const hasPermission = await this.checkGuildPermission(
        guildData.value.playerData,
        guildData.value.guild,
      )
      if (!hasPermission.success) {
        return await interaction.editReply(hasPermission.response)
      }

      const members = guildData.value.guild.member ?? []
      if (members.length === 0) {
        return await interaction.editReply({
          content: "No guild members found to sync.",
        })
      }

      // Iterate through guild members and sync with registry
      let syncedCount = 0
      let skippedCount = 0
      let failedCount = 0

      for (const member of members) {
        try {
          // Get this member's full player data to get ally code
          const memberPlayerData =
            await container.cachedComlinkClient.getPlayer(
              member.playerId,
            )
          if (!memberPlayerData?.allyCode) {
            skippedCount++
            continue
          }

          const allyCodeStr = memberPlayerData.allyCode.toString()

          // Check if already registered in our system
          const existingDiscordId =
            await container.playerClient.findDiscordIdByAllyCode(allyCodeStr)
          if (existingDiscordId) {
            skippedCount++
            continue
          }

          // Look up in SWGOH Registry
          const registryPlayer =
            await container.registryClient.findPlayer(allyCodeStr)
          if (!registryPlayer?.discordId) {
            skippedCount++
            continue
          }

          // Auto-register the player
          const saved = await container.playerClient.addUserById(
            registryPlayer.discordId,
            allyCodeStr,
          )

          if (saved) {
            syncedCount++
          } else {
            failedCount++
          }
        } catch {
          failedCount++
        }
      }

      const totalMembers = members.length
      const lines = [
        `**Registry Sync Complete** for guild: ${guildData.value.guildName}`,
        "",
        `Total members: ${totalMembers}`,
        `Newly synced: ${syncedCount}`,
        `Skipped (already registered or not in registry): ${skippedCount}`,
      ]

      if (failedCount > 0) {
        lines.push(`Failed: ${failedCount}`)
      }

      return await interaction.editReply({
        content: lines.join("\n"),
      })
    } catch (error) {
      if (!interaction.deferred) {
        return await interaction.reply({
          content:
            "An error occurred while processing your request. Please try again later.",
          ephemeral: true,
        })
      }

      console.error("Error in sync-registry command:", error)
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

  private async fetchGuildData(allyCode: string): Promise<
    CommandResponse<{
      guildId: string
      guildName: string
      playerData: ComlinkPlayerData
      guild: ComlinkGuildData
    }>
  > {
    const playerData = await container.comlinkClient.getPlayer(allyCode)
    if (!playerData?.guildId) {
      return {
        success: false,
        response: {
          content: `Could not find a guild for ally code ${allyCode}. Please make sure the ally code belongs to a guild member.`,
        },
      }
    }

    const guildData = await container.comlinkClient.getGuild(
      playerData.guildId,
      true,
    )
    if (!guildData?.guild) {
      return {
        success: false,
        response: {
          content: `Could not retrieve guild data for guild: ${
            playerData.guildName || "Unknown Guild"
          }. Please try again later.`,
        },
      }
    }

    return {
      success: true,
      response: { content: "" },
      value: {
        guildId: playerData.guildId,
        guildName: playerData.guildName || "Unknown Guild",
        playerData,
        guild: guildData.guild,
      },
    }
  }

  private async checkGuildPermission(
    playerData: ComlinkPlayerData,
    guildData: ComlinkGuildData,
  ): Promise<CommandResponse> {
    const guildMember = guildData.member?.find(
      (m: ComlinkGuildMember) => m.playerId === playerData.playerId,
    )
    if (!guildMember || guildMember.memberLevel < 3) {
      return {
        success: false,
        response: {
          content:
            "Only guild leaders and officers can sync guild members with the registry.",
        },
      }
    }
    return { success: true, response: { content: "" } }
  }
}
