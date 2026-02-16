import { Command } from "@sapphire/framework"
import { container } from "@sapphire/pieces"
import { channelMention, roleMention, TextChannel } from "discord.js"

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
  memberLevel: number
}

interface ComlinkPlayerData {
  playerId: string
  guildId?: string
  guildName?: string
}

interface ComlinkGuildData {
  member?: ComlinkGuildMember[]
}

export class RegisterWelcomeCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
    })
  }

  public override registerApplicationCommands(registry: Command.Registry) {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("register-welcome")
        .setDescription(
          "Configure welcome channel and auto-role for new guild members",
        )
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("Discord channel for welcome messages")
            .setRequired(true),
        )
        .addRoleOption((option) =>
          option
            .setName("role")
            .setDescription("Role to auto-assign to new guild members")
            .setRequired(true),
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
      // Validate initial requirements before deferring
      const channel = this.validateChannel(interaction)
      if (!channel.success || !channel.value) {
        return await interaction.reply(channel.response)
      }

      const role = interaction.options.getRole("role")
      if (!role) {
        return await interaction.reply({
          content: "Please provide a valid role.",
          ephemeral: true,
        })
      }

      const allyCodeResponse = await this.resolveAllyCode(interaction)
      if (!allyCodeResponse.success || !allyCodeResponse.value) {
        return await interaction.reply(allyCodeResponse.response)
      }

      // If initial validations pass, defer the reply for longer operations
      await interaction.deferReply()

      const guildData = await this.fetchGuildData(allyCodeResponse.value)
      if (!guildData.success || !guildData.value) {
        return await interaction.editReply(guildData.response)
      }

      const hasPermission = await this.checkGuildPermission(
        guildData.value.playerData,
        guildData.value.guild,
      )
      if (!hasPermission.success) {
        return await interaction.editReply(hasPermission.response)
      }

      const success =
        await container.ticketChannelClient.registerWelcomeChannel(
          guildData.value.guildId,
          channel.value.id,
          role.id,
        )

      if (!success) {
        return await interaction.editReply({
          content:
            "Failed to register welcome channel. Please try again later.",
        })
      }

      return await interaction.editReply({
        content:
          `Successfully configured welcome channel ${channelMention(channel.value.id)} ` +
          `with auto-role ${roleMention(role.id)} for guild: ${guildData.value.guildName}`,
      })
    } catch (error) {
      if (!interaction.deferred) {
        return await interaction.reply({
          content:
            "An error occurred while processing your request. Please try again later.",
          ephemeral: true,
        })
      }

      console.error("Error in register-welcome command:", error)
      return await interaction.editReply({
        content:
          "An error occurred while processing your request. Please try again later.",
      })
    }
  }

  private validateChannel(
    interaction: Command.ChatInputCommandInteraction,
  ): CommandResponse<TextChannel> {
    const channel = interaction.options.getChannel("channel")
    if (!channel || !(channel instanceof TextChannel)) {
      return {
        success: false,
        response: {
          content: "Please provide a valid text channel.",
          ephemeral: true,
        },
      }
    }
    return {
      success: true,
      response: { content: "" },
      value: channel,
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
            "Only guild leaders and officers can configure welcome settings.",
        },
      }
    }
    return { success: true, response: { content: "" } }
  }
}
