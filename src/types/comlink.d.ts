/* eslint-disable @typescript-eslint/no-explicit-any */
declare module "@swgoh-utils/comlink" {
  interface ComlinkStubOptions {
    url?: string
    statsUrl?: string
    accessKey?: string
    secretKey?: string
    log?: Console
    compression?: boolean
  }

  export interface ComlinkGuildMemberContribution {
    type: number // 1 = Guild Activities, 2 = Raid Tickets, 3 = Gear Donations
    currentValue: number
    lifetimeValue: number
  }

  export interface ComlinkPlayerSeasonStatus {
    seasonId: string
    eventInstanceId: string
    league: string
    wins: number
    losses: number
    seasonPoints: number
    division: number
    rank: number
    joinTime: string
    endTime: string
  }

  export interface ComlinkGuildMember {
    playerId: string
    playerName: string
    playerLevel: number
    memberLevel: number
    lastActivityTime: string
    squadPower: number
    guildJoinTime: string
    galacticPower: string
    shipGalacticPower?: string
    characterGalacticPower?: string
    playerTitle: string
    playerPortrait: string
    leagueId: string
    memberContribution?: ComlinkGuildMemberContribution[]
    seasonStatus?: ComlinkPlayerSeasonStatus[]
  }

  export interface ComlinkGuildProfile {
    id: string
    name: string
    externalMessageKey: string
    memberCount: number
    memberMax: number
    levelRequirement: number
    guildGalacticPower: string
    bannerColorId: string
    bannerLogoId: string
  }

  export interface ComlinkGuildRaidMember {
    playerId: string
    memberProgress: number
    memberRank: number
    memberAttempt?: number
  }

  export interface ComlinkGuildRaidResult {
    raidId: string
    identifier: Record<string, any>
    duration: string
    endTime: string
    outcome: number
    raidMember: ComlinkGuildRaidMember[]
  }

  // Territory War types
  export interface ComlinkTWResult {
    territoryWarId: string
    score: number
    opponentScore: number
    power: number
    endTimeSeconds?: string
  }

  // Territory Battle zone status types
  export interface ComlinkTBZoneStatus {
    zoneId: string
    zoneState: number // 1=not started, 3=in progress, 4=completed
    score: string
    channelId: string
    commandMessage: string
    commandState: number
  }

  export interface ComlinkTBConflictZoneStatus {
    zoneStatus: ComlinkTBZoneStatus
  }

  export interface ComlinkTerritoryBattleStatus {
    conflictZoneStatus?: ComlinkTBConflictZoneStatus[]
    strikeZoneStatus?: { playersParticipated: number; zoneStatus: ComlinkTBZoneStatus }[]
    reconZoneStatus?: { playersParticipated: number; zoneStatus: ComlinkTBZoneStatus }[]
  }

  // TB Event Log types (from getEvents / guild activity logs)
  export interface ComlinkTBEventUnit {
    squadId: string
    unitIdentifier: string
    level: number
    tier: number
    unitRelicTier: number
  }

  export interface ComlinkTBEventZoneData {
    zoneId: string
    scoreDelta: string
    scoreTotal: string
    state: number
    mapId: string
    mapInstanceId?: string
    participationDelta?: number
    participationTotal?: number
    sourceZoneId?: string
    instanceType?: number
    guildId?: string
  }

  export interface ComlinkTBEventPayload {
    units?: ComlinkTBEventUnit[]
    zoneData?: ComlinkTBEventZoneData
    platoonId?: string
  }

  export interface ComlinkTBEventInfo {
    data: { type: string }[]
    id: string
    channelId: string
    eventType: number
    eventSubtype?: string
    timestamp: string
    authorId: string
    authorName: string
    message: string
    correlationId?: string
  }

  export interface ComlinkTBEvent {
    info: ComlinkTBEventInfo
    payload: ComlinkTBEventPayload
  }

  export interface ComlinkTBEventLog {
    code: number
    instanceId: string
    event: ComlinkTBEvent[]
  }

  // Guild event tracker
  export interface ComlinkGuildEventTracker {
    definitionId: string
    completedStars?: number
    endTime: string
  }

  export interface ComlinkGuildData {
    guild: {
      member: ComlinkGuildMember[]
      recentRaidResult: ComlinkGuildRaidResult[]
      recentTerritoryWarResult?: ComlinkTWResult[]
      territoryBattleStatus?: ComlinkTerritoryBattleStatus[]
      guildEventTracker?: ComlinkGuildEventTracker[]
      profile: ComlinkGuildProfile
      nextChallengesRefresh: string
    }
  }

  export interface ComlinkPlayerUnit {
    id: string
    definitionId: string
    rarity: number
    level: number
    gear: number
    relic: { currentTier: number }
  }

  export interface ComlinkPlayerData {
    name: string
    allyCode: number
    playerId: string
    level: number
    guildId?: string
    guildName?: string
  }

  export interface ComlinkGameUnit {
    id: string
    nameKey: string
    baseId: string
    combatType: number
  }

  export interface ComlinkGameData {
    units: ComlinkGameUnit[]
  }

  export default class ComlinkStub {
    constructor(options?: ComlinkStubOptions)

    getUnitStats(
      requestPayload: any,
      flags?: string[],
      lang?: string,
    ): Promise<any>
    getEnums(): Promise<any>
    getEvents(): Promise<any>
    getGameData(
      version: string,
      includePveUnits?: boolean,
      requestSegment?: number,
    ): Promise<ComlinkGameData>
    getLocalizationBundle(id: string, unzip?: boolean): Promise<any>
    getMetaData(): Promise<any>
    getPlayer(allyCode?: string, playerId?: string): Promise<ComlinkPlayerData>
    getGuild(
      guildId: string,
      includeRecentGuildActivityInfo?: boolean,
    ): Promise<ComlinkGuildData>
    getGuildsByName(
      name: string,
      startIndex?: number,
      count?: number,
    ): Promise<{ profile: ComlinkGuildProfile }[]>
    getGuildsByCriteria(
      searchCriteria?: object,
      startIndex?: number,
      count?: number,
    ): Promise<{ profile: ComlinkGuildProfile }[]>
    getPlayerArenaProfile(
      allyCode?: string,
      playerId?: string,
      playerDetailsOnly?: boolean,
    ): Promise<any>
  }
}
