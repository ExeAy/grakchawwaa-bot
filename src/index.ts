import { container } from "@sapphire/pieces"
import { closeSharedPool } from "./db/pool"
import { setupPostgresClients } from "./db/postgres-client"
import { DiscordBotClient } from "./discord-bot-client"
import { AnniversaryMonitorService } from "./services/anniversary-monitor"
import { setupComlinkClient } from "./services/comlink/comlink-service"
import { FleetShardService } from "./services/fleet-shard-service"
import { RaidMonitorService } from "./services/raid-monitor"
import { setupServices } from "./services/setup-services"
import { TBMonitorService } from "./services/tb-monitor"
import { TicketMonitorService } from "./services/ticket-monitor"
import { TWMonitorService } from "./services/tw-monitor"
import { ViolationSummaryService } from "./services/violation-summary"
import { WarningService } from "./services/warning-service"
import { WelcomeService } from "./services/welcome-service"

setupPostgresClients()
setupServices()
setupComlinkClient()

const client = new DiscordBotClient()
const summaryService = new ViolationSummaryService(client)

// Track all services for graceful shutdown
const services: { stop: () => void }[] = []

client.on("clientReady", () => {
  console.log(`Logged in as ${client.user?.tag}!`)

  // Warning service (used by other monitors and commands)
  const warningService = new WarningService(client)
  container.warningService = warningService

  // Welcome service (used by register-player command)
  const welcomeService = new WelcomeService(client)
  container.welcomeService = welcomeService

  // Ticket monitoring
  const ticketMonitor = new TicketMonitorService(client, summaryService, warningService)
  ticketMonitor.start()
  services.push(ticketMonitor)

  // Anniversary monitoring
  const anniversaryMonitor = new AnniversaryMonitorService(client)
  anniversaryMonitor.start()
  services.push(anniversaryMonitor)

  // Raid monitoring (uses container.warningService for auto-warnings)
  const raidMonitor = new RaidMonitorService(client)
  raidMonitor.start()
  services.push(raidMonitor)

  // Territory Battle monitoring (uses container.warningService for auto-warnings)
  const tbMonitor = new TBMonitorService(client)
  tbMonitor.start()
  services.push(tbMonitor)

  // Territory War monitoring (uses container.warningService for auto-warnings)
  const twMonitor = new TWMonitorService(client)
  twMonitor.start()
  services.push(twMonitor)

  // Fleet Shard payout helper
  const fleetShardService = new FleetShardService(client)
  fleetShardService.start()
  services.push(fleetShardService)
})

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isButton()) {
    return
  }

  await summaryService.handleFullListButton(interaction)
})

// Graceful shutdown
const shutdown = async (signal: string) => {
  console.log(`Received ${signal}, shutting down gracefully...`)

  // Stop all monitoring services
  for (const service of services) {
    try {
      service.stop()
    } catch (error) {
      console.error("Error stopping service:", error)
    }
  }

  // Destroy the Discord client
  try {
    client.destroy()
  } catch (error) {
    console.error("Error destroying Discord client:", error)
  }

  // Close the database pool
  try {
    await closeSharedPool()
  } catch (error) {
    console.error("Error closing database pool:", error)
  }

  console.log("Shutdown complete.")
  process.exit(0)
}

process.on("SIGINT", () => shutdown("SIGINT"))
process.on("SIGTERM", () => shutdown("SIGTERM"))

client
  .login(process.env.DISCORD_TOKEN)
  .then(() => {
    console.log("Bot started successfully.")
  })
  .catch((error) => {
    console.error("Error logging in:", error)
  })

console.log("Bot initialization complete, ", process.env.DISCORD_APPLICATION_ID)
