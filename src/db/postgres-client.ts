import { container } from "@sapphire/pieces"
import { getSharedPool } from "./pool"
import { FleetShardPGClient } from "./fleet-shard-client"
import { GuildMessageChannelsClient } from "./guild-message-channels-client"
import { PlayerPGClient } from "./player-client"
import { RaidPGClient } from "./raid-client"
import { TBPGClient } from "./tb-client"
import { TicketViolationPGClient } from "./ticket-violation-client"
import { TWPGClient } from "./tw-client"
import { WarningPGClient } from "./warning-client"

declare module "@sapphire/pieces" {
  interface Container {
    playerClient: PlayerPGClient
    ticketChannelClient: GuildMessageChannelsClient
    ticketViolationClient: TicketViolationPGClient
    warningClient: WarningPGClient
    raidClient: RaidPGClient
    tbClient: TBPGClient
    twClient: TWPGClient
    fleetShardClient: FleetShardPGClient
  }
}

export const setupPostgresClients = (): void => {
  const pool = getSharedPool()

  container.playerClient = new PlayerPGClient(pool)
  container.ticketChannelClient = new GuildMessageChannelsClient(pool)
  container.ticketViolationClient = new TicketViolationPGClient(pool)
  container.warningClient = new WarningPGClient(pool)
  container.raidClient = new RaidPGClient(pool)
  container.tbClient = new TBPGClient(pool)
  container.twClient = new TWPGClient(pool)
  container.fleetShardClient = new FleetShardPGClient(pool)
}
