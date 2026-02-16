export interface RegistryPlayer {
  allyCode: string
  discordId: string
  verified: boolean
  primary: boolean
}

export class RegistryClient {
  private apiKey: string
  private apiUrl = "https://mhanndalorianbot.work/api/database"

  constructor() {
    this.apiKey = process.env.SWGOH_REGISTRY_API_KEY || ""
  }

  public isConfigured(): boolean {
    return this.apiKey.length > 0
  }

  public async findPlayer(identifier: string): Promise<RegistryPlayer | null> {
    if (!this.isConfigured()) {
      return null
    }

    try {
      const response = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": this.apiKey,
        },
        body: JSON.stringify({
          user: [identifier],
          endpoint: "find",
        }),
      })

      if (!response.ok) {
        console.error(`Registry API error: ${response.status}`)
        return null
      }

      const data = await response.json()

      if (!data || !Array.isArray(data) || data.length === 0) {
        return null
      }

      const entry = data[0]
      return {
        allyCode: entry.allyCode ?? "",
        discordId: entry.discordId ?? "",
        verified: entry.verified ?? false,
        primary: entry.primary ?? false,
      }
    } catch (error) {
      console.error("Error querying SWGOH Registry:", error)
      return null
    }
  }

  public async findPlayers(identifiers: string[]): Promise<RegistryPlayer[]> {
    if (!this.isConfigured() || identifiers.length === 0) {
      return []
    }

    // API supports up to 50 at a time
    const batches: string[][] = []
    for (let i = 0; i < identifiers.length; i += 50) {
      batches.push(identifiers.slice(i, i + 50))
    }

    const results: RegistryPlayer[] = []

    for (const batch of batches) {
      try {
        const response = await fetch(this.apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-key": this.apiKey,
          },
          body: JSON.stringify({
            user: batch,
            endpoint: "find",
          }),
        })

        if (!response.ok) continue

        const data = await response.json()
        if (Array.isArray(data)) {
          for (const entry of data) {
            if (entry?.allyCode && entry?.discordId) {
              results.push({
                allyCode: entry.allyCode,
                discordId: entry.discordId,
                verified: entry.verified ?? false,
                primary: entry.primary ?? false,
              })
            }
          }
        }
      } catch (error) {
        console.error("Error querying SWGOH Registry batch:", error)
      }
    }

    return results
  }
}
