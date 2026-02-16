import { container } from "@sapphire/pieces"
import { CachedComlinkClient } from "./comlink/cached-comlink-client"
import { RegistryClient } from "./registry-client"
import { WarningService } from "./warning-service"
import { WelcomeService } from "./welcome-service"

declare module "@sapphire/pieces" {
  interface Container {
    cachedComlinkClient: CachedComlinkClient
    registryClient: RegistryClient
    warningService: WarningService
    welcomeService: WelcomeService
  }
}

export const setupServices = (): void => {
  const cachedComlinkClient = CachedComlinkClient.getInstance()
  container.cachedComlinkClient = cachedComlinkClient

  const registryClient = new RegistryClient()
  container.registryClient = registryClient

  // warningService and welcomeService are set in index.ts after client is ready
  // (they require the DiscordBotClient instance)
}
