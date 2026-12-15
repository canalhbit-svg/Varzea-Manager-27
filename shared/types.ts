export type Position = 'GOL' | 'ZAG' | 'LAT' | 'VOL' | 'MEI' | 'ATA';

export type Formation = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '5-3-2' | '4-1-4-1';

export type Mentality = 'RETRANCA' | 'EQUILIBRADA' | 'OFENSIVA' | 'PRESSAO_TOTAL';

export type PassingStyle = 'CURTO' | 'MISTO' | 'DIRETO';

export type Pressing = 'BAIXA' | 'MEDIA' | 'ALTA';

export type TrainingFocus =
  | 'FINALIZACAO'
  | 'DEFESA'
  | 'FISICO'
  | 'POSSE'
  | 'TATICO'
  | 'BOLAS_PARADAS'
  | 'DESCANSO';

export type TrainingIntensity = 'LEVE' | 'MODERADA' | 'INTENSA';

export type PlayerTrainingFocus =
  | 'PADRAO'
  | 'FINALIZACAO'
  | 'DEFESA'
  | 'FISICO'
  | 'TECNICA'
  | 'REGENERATIVO';

export type TacticalTempo = 'LENTO' | 'PADRAO' | 'ALTO';
export type TacticalWidth = 'FECHADA' | 'EQUILIBRADA' | 'ABERTA';
export type DefensiveLine = 'RECUADA' | 'MEDIA' | 'ALTA';
export type TacklingStyle = 'CAUTELOSO' | 'PADRAO' | 'AGRESSIVO';
export type AttackFocus = 'EQUILIBRADO' | 'PONTAS' | 'MEIO';

export type PlayerRole =
  | 'GOLEIRO'
  | 'GOLEIRO_LIBERO'
  | 'ZAGUEIRO'
  | 'ZAGUEIRO_CONSTRUTOR'
  | 'LATERAL_DEF'
  | 'ALA_OFENSIVO'
  | 'PRIMEIRO_VOLANTE'
  | 'BOX_TO_BOX'
  | 'ARMADOR'
  | 'PONTA_INVERTIDO'
  | 'ATACANTE_FIXO'
  | 'FALSO_9';

export interface TacticalInstructions {
  tempo: TacticalTempo;
  width: TacticalWidth;
  defensiveLine: DefensiveLine;
  tackling: TacklingStyle;
  attackFocus: AttackFocus;
  counterPress: boolean;
  counterAttack: boolean;
  playerRoles: Record<string, PlayerRole>;
}

export type TransportMode = 'ONIBUS_LEITO' | 'VOO_COMERCIAL' | 'VOO_FRETADO';
export type HotelTier = 'STANDARD' | 'EXECUTIVO' | 'RESORT_CT';
export type SchedulePlan =
  | 'BATE_VOLTA'
  | 'CHEGADA_ANTECIPADA'
  | 'TREINO_LOCAL'
  | 'CONCENTRACAO_FECHADA';

export interface MatchLogistics {
  transportMode: TransportMode;
  hotelTier: HotelTier;
  schedulePlan: SchedulePlan;
  departureNote: string;
}

export type SquadRole = 'TITULAR' | 'ROTACAO' | 'PROMESSA';

export type LeagueId =
  | 'BRASILEIRAO_A'
  | 'BRASILEIRAO_B'
  | 'LIGA_ARGENTINA'
  | 'CONMEBOL_LIGA'
  | 'PREMIER_LEAGUE'
  | 'LA_LIGA'
  | 'SERIE_A_IT'
  | 'BUNDESLIGA'
  | 'LIGUE_1'
  | 'SAUDI_PRO';

export type CupId =
  | 'COPA_BRASIL'
  | 'SUPERCOPA_BRASIL'
  | 'PAULISTAO'
  | 'CARIOCA'
  | 'MINEIRO'
  | 'GAUCHO'
  | 'COPA_NORDESTE'
  | 'FA_CUP'
  | 'EFL_CUP'
  | 'COMMUNITY_SHIELD'
  | 'COPA_DEL_REY'
  | 'SUPERCOPA_ESPANA'
  | 'COPPA_ITALIA'
  | 'SUPERCOPPA_ITALIANA'
  | 'DFB_POKAL'
  | 'DFL_SUPERCUP'
  | 'COUPE_DE_FRANCE'
  | 'TROPHEE_CHAMPIONS'
  | 'CHAMPIONS_LEAGUE'
  | 'EUROPA_LEAGUE'
  | 'CONFERENCE_LEAGUE'
  | 'LIBERTADORES'
  | 'SUL_AMERICANA';

export type CupCategory =
  | 'ESTADUAL'
  | 'SUPERCOPA'
  | 'COPA_NACIONAL'
  | 'COPA_LIGA'
  | 'CONTINENTAL';

export type CompetitionId = LeagueId | CupId;

export type BoardExpectation = 'TITULO' | 'CONTINENTAL' | 'MEIO_TABELA' | 'PERMANENCIA';

export interface RegistrationRules {
  maxRegistered: number;
  maxForeigners: number;
  domesticNationality: string;
  u21Exempt: boolean;
  minHomegrown?: number;
  maxMatchForeigners?: number;
  strictSalaryCap?: boolean;
  mandatoryReleaseClause?: boolean;
  relegationSpots?: number;
  continentalSpots?: number;
  summary: string;
}

export type LeagueCompetitionPhase = 'PRE_TEMPORADA' | 'EM_ANDAMENTO' | 'ENCERRADA';

export type SeasonStartPreset = 'BRASIL_JAN' | 'EUROPA_JUL';

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  country: string;
  seasonLabel: string;
  windowRegion: 'CBF' | 'UEFA' | 'SAUDI';
  windowOpenDate: string;
  preSeasonStartDate?: string;
  seasonStartDate: string;
  seasonEndDate?: string;
  leaguePhase: LeagueCompetitionPhase;
  currentRound: number;
  totalRounds: number;
  transferWindowOpen: boolean;
  windowLabel: string;
  registration: RegistrationRules;
}

export type CupStage = 'OITAVAS' | 'QUARTAS' | 'SEMI' | 'FINAL' | 'ENCERRADA';

export interface CupInfo {
  id: CupId;
  name: string;
  country: string;
  isContinental: boolean;
  cupCategory?: CupCategory;
  leagueId?: LeagueId;
  stage: CupStage;
  stageRound: number;
  participantIds: string[];
  byeClubIds?: string[];
  championClubId?: string | null;
}

export type CalendarEventType =
  | 'LIGA'
  | 'ESTADUAL'
  | 'SUPERCOPA'
  | 'COPA_LIGA'
  | 'COPA_NACIONAL'
  | 'COPA_CONTINENTAL'
  | 'DATA_FIFA'
  | 'JANELA_ABRE'
  | 'JANELA_FECHA'
  | 'FORNADA_JOVENS';

export interface SeasonCalendarEvent {
  date: string;
  type: CalendarEventType;
  label: string;
  roundNumber?: number;
  cupStage?: CupStage;
}

export interface FmPlayerAttributes {
  finishing: number; // Finalização (1-20)
  passing: number; // Passe (1-20)
  dribbling: number; // Drible (1-20)
  tackling: number; // Desarme (1-20)
  vision: number; // Visão de Jogo (1-20)
  decisions: number; // Decisões (1-20)
  pace: number; // Velocidade (1-20)
  stamina: number; // Resistência (1-20)
  strength: number; // Força (1-20)
}

export interface ScoutingTask {
  playerId: string;
  daysRemaining: number;
  totalDays: number;
  startedAt: number;
}

export interface PlayerAttributes {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
  gk: number;
}

export interface PlayerSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
}

export type PreferredFoot = 'Destro' | 'Canhoto' | 'Ambidestro';
export type SquadTier = 'PRINCIPAL' | 'BASE';

export type StaffRole =
  | 'AUXILIAR_TECNICO'
  | 'PREPARADOR_FISICO'
  | 'TREINADOR_GOLEIROS'
  | 'OLHEIRO_CHEFE'
  | 'CHEFE_MEDICO';

export interface StaffAttributes {
  tacticalCoaching: number; // Treino Tático (1-20)
  fitnessCoaching: number; // Treino Físico (1-20)
  judgingPotential: number; // Avaliação de Potencial (1-20)
  judgingAbility: number; // Avaliação de Capacidade (1-20)
  motivation: number; // Motivação (1-20)
}

export interface StaffMember {
  id: string;
  name: string;
  age: number;
  nationality: string;
  role: StaffRole;
  wage: number;
  reputation: number;
  clubId: string | null;
  loyalToManagerId?: string | null;
  attributes: StaffAttributes;
}

export interface PlayerCareerEntry {
  season: string;
  clubName: string;
  apps: number;
  goals: number;
  assists: number;
  transferFee?: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: Position;
  secondaryPosition?: Position;
  preferredFoot?: PreferredFoot;
  squadTier?: SquadTier;
  hiddenPotential?: number; // 1-200 PA
  isHomegrown?: boolean;
  releaseClause?: number;
  contractEndYear?: number;
  agentName?: string;
  careerHistory?: PlayerCareerEntry[];
  ovr: number;
  pot: number;
  attributes: PlayerAttributes;
  fmAttributes: FmPlayerAttributes;
  stamina: number;
  sharpness: number;
  fatigue: number;
  individualTraining: PlayerTrainingFocus;
  morale: number;
  form: number;
  marketValue: number;
  wage: number; // Salário Anual (R$/ano)
  contractYears: number;
  clubId: string | null;
  transferListed: boolean;
  askingPrice: number;
  trait?: string;
  seasonStats: PlayerSeasonStats;
  suspendedMatches: number;
  injuredMatches: number;
}

export interface ClubStats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface Club {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  crestUrl?: string;
  stadiumName: string;
  stadiumCapacity: number;
  reputation?: number;
  expectation: BoardExpectation;
  budget: number;
  wageBudget: number;
  cash: number;
  managerId: string | null;
  managerName: string;
  boardConfidence: number;
  formation: Formation;
  mentality: Mentality;
  passing: PassingStyle;
  pressing: Pressing;
  training: TrainingFocus;
  trainingIntensity: TrainingIntensity;
  tactics: TacticalInstructions;
  nextMatchLogistics: MatchLogistics;
  lineupIds: string[];
  benchIds: string[];
  registeredPlayerIds: string[];
  captainId: string;
  penaltyTakerId: string;
  scoutedPlayerIds: string[];
  scoutingTasks: ScoutingTask[];
  staff?: StaffMember[];
  stats: ClubStats;
}

export type OfferStatus =
  | 'AGUARDANDO_CLUBE'
  | 'CONTRAPROPOSTA_CLUBE'
  | 'NEGOCIANDO_JOGADOR'
  | 'ACEITA'
  | 'RECUSADA'
  | 'CONCLUIDA'
  | 'CANCELADA';

export interface TransferOffer {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string | null;
  fee: number;
  swapPlayerId?: string;
  sellOnPct: number;
  offeredWage: number;
  contractYears: number;
  signingBonus: number;
  role: SquadRole;
  status: OfferStatus;
  counterFee?: number;
  counterWage?: number;
  message: string;
  createdAt: number;
}

export interface FriendlyMatch {
  id: string;
  weekRound: number;
  homeClubId: string;
  awayClubId: string;
  venueType: 'CASA' | 'FORA' | 'EXCURSAO';
  tourLocation?: string;
  status: 'PENDENTE_AMIGO' | 'AGENDADO' | 'CONCLUIDO' | 'RECUSADO';
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  requestedByClubId: string;
  createdAt: number;
}

export type MediaType = 'JORNAL' | 'PODCAST' | 'TV_ESPORTE';

export interface MediaArticle {
  id: string;
  outletName: string;
  mediaType: MediaType;
  country: string;
  leagueId?: LeagueId;
  headline: string;
  summary: string;
  podcastHost?: string;
  podcastDuration?: string;
  tags: string[];
  timestamp: number;
  sentiment: 'POSITIVO' | 'NEUTRO' | 'CRITICO';
}

export interface SocialReply {
  id: string;
  authorName: string;
  authorHandle: string;
  isManager?: boolean;
  text: string;
  sentiment: 'POSITIVO' | 'CORNETA' | 'EUFORICO' | 'PREOCUPADO';
  timestamp: number;
}

export interface SocialPost {
  id: string;
  clubId: string;
  authorName: string;
  authorHandle: string;
  text: string;
  likes: number;
  likedByManagerIds: string[];
  category: 'JOGO' | 'MERCADO' | 'TREINO' | 'VIAGEM' | 'TECNICO';
  replies: SocialReply[];
  timestamp: number;
}

export interface MatchPlayerToken {
  id: string;
  clubId: string;
  number: number;
  name: string;
  pos: Position;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  stamina: number;
  hasYellow: boolean;
  hasRed: boolean;
}

export type MatchEventType =
  | 'GOL'
  | 'CHANCE'
  | 'DEFESA'
  | 'AMARELO'
  | 'VERMELHO'
  | 'SUB'
  | 'INICIO'
  | 'INTERVALO'
  | 'FIM';

export interface MatchEvent {
  id: string;
  minute: number;
  type: MatchEventType;
  clubId?: string;
  playerId?: string;
  assistPlayerId?: string;
  text: string;
}

export interface MatchStats {
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXG: number;
  awayXG: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
}

export interface LiveMatchState {
  matchId: string;
  leagueId: CompetitionId;
  isFriendly?: boolean;
  isCup?: boolean;
  cupName?: string;
  cupStage?: CupStage;
  tourLocation?: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  minute: number;
  half: 1 | 2 | 'HT' | 'FT';
  speed: 1 | 2 | 4;
  paused: boolean;
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    ownerId: string | null;
  };
  players: MatchPlayerToken[];
  events: MatchEvent[];
  stats: MatchStats;
  homeSubsUsed: number;
  awaySubsUsed: number;
  homeMentality: Mentality;
  awayMentality: Mentality;
}

export interface Fixture {
  id: string;
  leagueId: CompetitionId;
  cupId?: CupId;
  stage?: CupStage;
  scheduledDate?: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  penHome?: number;
  penAway?: number;
}

export interface CareerStint {
  id: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  seasonStart: number;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  status: 'ATIVO' | 'DEMITIDO' | 'PEDIU_DEMISSAO' | 'ENCERRADO';
}

export interface JobOffer {
  id: string;
  clubId: string;
  leagueId: LeagueId;
  wage: number;
  expectation: BoardExpectation;
  message: string;
  createdAt: number;
}

export interface ManagerPresence {
  id: string;
  name: string;
  clubId: string | null;
  online: boolean;
  ready: boolean;
  reputation: number;
  loyalStaffIds?: string[];
  loyalStaffSnapshot?: StaffMember[];
  careerHistory: CareerStint[];
  jobOffers: JobOffer[];
}

export interface LeagueNews {
  id: string;
  timestamp: number;
  type: 'TRANSFERENCIA' | 'RESULTADO' | 'LIGA' | 'CARREIRA' | 'AMISTOSO' | 'COPA' | 'BASE' | 'STAFF';
  text: string;
}

export interface ChatMessage {
  id: string;
  managerName: string;
  clubShort: string;
  color: string;
  text: string;
  timestamp: number;
}

export type LeaguePhase = 'LOBBY' | 'PREPARACAO' | 'AO_VIVO' | 'POS_RODADA' | 'FIM_TEMPORADA';

export interface SaveSummary {
  roomCode: string;
  saveName: string;
  season: number;
  currentRound: number;
  currentDate: string;
  updatedAt: number;
  managers: Array<{ name: string; clubName: string | null }>;
}

export interface RoomState {
  roomCode: string;
  saveName: string;
  season: number;
  seasonStartPreset?: SeasonStartPreset;
  currentRound: number;
  totalRounds: number;
  currentDate: string;
  daysUntilMatchday?: number;
  transferWindowAlwaysOpen: boolean;
  phase: LeaguePhase;
  leagues: Record<string, LeagueInfo>;
  cups?: Record<string, CupInfo>;
  calendarEvents?: SeasonCalendarEvent[];
  freeAgentStaff?: StaffMember[];
  isFifaBreak?: boolean;
  fifaBreakLabel?: string;
  youthIntakeDoneSeason?: number;
  managers: ManagerPresence[];
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  fixtures: Fixture[];
  friendlies: FriendlyMatch[];
  liveMatches: Record<string, LiveMatchState>;
  offers: TransferOffer[];
  news: LeagueNews[];
  mediaFeed: MediaArticle[];
  socialPosts: SocialPost[];
  chat: ChatMessage[];
  updatedAt: number;
}

export function deriveSecondaryPosition(pos: Position, seed = 0): Position | undefined {
  switch (pos) {
    case 'GOL':
      return undefined;
    case 'ZAG':
      return seed % 2 === 0 ? 'LAT' : 'VOL';
    case 'LAT':
      return seed % 2 === 0 ? 'MEI' : 'ZAG';
    case 'VOL':
      return seed % 2 === 0 ? 'MEI' : 'ZAG';
    case 'MEI':
      return seed % 2 === 0 ? 'ATA' : 'VOL';
    case 'ATA':
      return 'MEI';
  }
}

export function deriveFmAttributes(
  pos: Position,
  ovr: number,
  attrs: PlayerAttributes
): FmPlayerAttributes {
  const to20 = (v: number) => Math.max(1, Math.min(20, Math.round((v - 20) / 3.8 + 1)));
  return {
    finishing: to20(attrs.shooting),
    passing: to20(attrs.passing),
    dribbling: to20(attrs.dribbling),
    tackling: to20(attrs.defending),
    vision: to20(pos === 'MEI' || pos === 'VOL' ? attrs.passing + 5 : attrs.passing - 2),
    decisions: to20(Math.round((ovr * 0.65 + attrs.passing * 0.35))),
    pace: to20(attrs.pace),
    stamina: to20(attrs.physical + (pos === 'LAT' || pos === 'VOL' ? 3 : 0)),
    strength: to20(attrs.physical + (pos === 'ZAG' || pos === 'ATA' ? 3 : -2)),
  };
}

export const FORMATION_SLOTS: Record<Formation, Array<{ pos: Position; x: number; y: number }>> = {
  '4-3-3': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'LAT', x: 22, y: 15 },
    { pos: 'ZAG', x: 20, y: 38 },
    { pos: 'ZAG', x: 20, y: 62 },
    { pos: 'LAT', x: 22, y: 85 },
    { pos: 'VOL', x: 40, y: 50 },
    { pos: 'MEI', x: 50, y: 28 },
    { pos: 'MEI', x: 50, y: 72 },
    { pos: 'ATA', x: 74, y: 20 },
    { pos: 'ATA', x: 78, y: 50 },
    { pos: 'ATA', x: 74, y: 80 },
  ],
  '4-4-2': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'LAT', x: 22, y: 15 },
    { pos: 'ZAG', x: 20, y: 38 },
    { pos: 'ZAG', x: 20, y: 62 },
    { pos: 'LAT', x: 22, y: 85 },
    { pos: 'MEI', x: 48, y: 16 },
    { pos: 'VOL', x: 44, y: 40 },
    { pos: 'MEI', x: 46, y: 60 },
    { pos: 'MEI', x: 48, y: 84 },
    { pos: 'ATA', x: 76, y: 36 },
    { pos: 'ATA', x: 76, y: 64 },
  ],
  '4-2-3-1': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'LAT', x: 22, y: 15 },
    { pos: 'ZAG', x: 20, y: 38 },
    { pos: 'ZAG', x: 20, y: 62 },
    { pos: 'LAT', x: 22, y: 85 },
    { pos: 'VOL', x: 38, y: 38 },
    { pos: 'VOL', x: 38, y: 62 },
    { pos: 'MEI', x: 60, y: 20 },
    { pos: 'MEI', x: 60, y: 50 },
    { pos: 'MEI', x: 60, y: 80 },
    { pos: 'ATA', x: 80, y: 50 },
  ],
  '3-5-2': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'ZAG', x: 20, y: 26 },
    { pos: 'ZAG', x: 18, y: 50 },
    { pos: 'ZAG', x: 20, y: 74 },
    { pos: 'LAT', x: 44, y: 12 },
    { pos: 'VOL', x: 40, y: 38 },
    { pos: 'VOL', x: 40, y: 62 },
    { pos: 'LAT', x: 44, y: 88 },
    { pos: 'MEI', x: 58, y: 50 },
    { pos: 'ATA', x: 77, y: 36 },
    { pos: 'ATA', x: 77, y: 64 },
  ],
  '5-3-2': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'LAT', x: 26, y: 12 },
    { pos: 'ZAG', x: 19, y: 32 },
    { pos: 'ZAG', x: 18, y: 50 },
    { pos: 'ZAG', x: 19, y: 68 },
    { pos: 'LAT', x: 26, y: 88 },
    { pos: 'VOL', x: 45, y: 32 },
    { pos: 'MEI', x: 48, y: 50 },
    { pos: 'VOL', x: 45, y: 68 },
    { pos: 'ATA', x: 76, y: 36 },
    { pos: 'ATA', x: 76, y: 64 },
  ],
  '4-1-4-1': [
    { pos: 'GOL', x: 5, y: 50 },
    { pos: 'LAT', x: 22, y: 15 },
    { pos: 'ZAG', x: 20, y: 38 },
    { pos: 'ZAG', x: 20, y: 62 },
    { pos: 'LAT', x: 22, y: 85 },
    { pos: 'VOL', x: 36, y: 50 },
    { pos: 'MEI', x: 55, y: 16 },
    { pos: 'MEI', x: 55, y: 38 },
    { pos: 'MEI', x: 55, y: 62 },
    { pos: 'MEI', x: 55, y: 84 },
    { pos: 'ATA', x: 80, y: 50 },
  ],
};

export function computeRegistrationStats(
  rules: RegistrationRules,
  players: Player[],
  registeredIds: string[]
): {
  registeredCount: number;
  foreignerCount: number;
  homegrownCount: number;
  exemptCount: number;
  withinMaxRegistered: boolean;
  withinMaxForeigners: boolean;
  withinMinHomegrown: boolean;
} {
  const regSet = new Set(registeredIds);
  let registeredCount = 0;
  let foreignerCount = 0;
  let homegrownCount = 0;
  let exemptCount = 0;

  for (const p of players) {
    if (!regSet.has(p.id)) continue;
    const isExempt = rules.u21Exempt && p.age <= 21;
    if (isExempt) {
      exemptCount += 1;
      continue;
    }
    registeredCount += 1;
    const isDomestic =
      p.isHomegrown === true ||
      p.nationality.toLowerCase() === rules.domesticNationality.toLowerCase();
    if (isDomestic) {
      homegrownCount += 1;
    } else {
      foreignerCount += 1;
    }
  }

  const maxNonHomegrown = rules.minHomegrown
    ? rules.maxRegistered - rules.minHomegrown
    : rules.maxForeigners;

  return {
    registeredCount,
    foreignerCount,
    homegrownCount,
    exemptCount,
    withinMaxRegistered: registeredCount <= rules.maxRegistered,
    withinMaxForeigners: foreignerCount <= rules.maxForeigners && foreignerCount <= maxNonHomegrown,
    withinMinHomegrown: rules.minHomegrown
      ? foreignerCount <= maxNonHomegrown
      : true,
  };
}

export type ClientMessage =
  | { type: 'club:select'; clubId: string }
  | { type: 'league:start' }
  | { type: 'round:advanceDay'; force?: boolean }
  | { type: 'round:toggleReady'; force?: boolean }
  | { type: 'round:advanceNext' }
  | { type: 'round:newSeason' }
  | {
      type: 'tactics:update';
      formation?: Formation;
      mentality?: Mentality;
      passing?: PassingStyle;
      pressing?: Pressing;
      training?: TrainingFocus;
      trainingIntensity?: TrainingIntensity;
      tactics?: Partial<TacticalInstructions>;
      lineupIds?: string[];
      benchIds?: string[];
      captainId?: string;
      penaltyTakerId?: string;
    }
  | {
      type: 'training:update';
      training?: TrainingFocus;
      trainingIntensity?: TrainingIntensity;
      playerId?: string;
      individualTraining?: PlayerTrainingFocus;
    }
  | { type: 'logistics:update'; logistics: MatchLogistics }
  | {
      type: 'friendly:schedule';
      opponentId: string;
      venueType: 'CASA' | 'FORA' | 'EXCURSAO';
      tourLocation?: string;
    }
  | { type: 'friendly:respond'; friendlyId: string; accept: boolean }
  | { type: 'player:toggleRegistration'; playerId: string }
  | { type: 'player:toggleSquadTier'; playerId: string; targetTier: SquadTier }
  | {
      type: 'player:toggleTransferList';
      playerId: string;
      transferListed: boolean;
      askingPrice?: number;
    }
  | { type: 'player:renewContract'; playerId: string; wage: number; years: number }
  | { type: 'staff:hire'; staffId: string }
  | { type: 'staff:toggleLoyal'; staffId: string }
  | { type: 'market:scout'; playerId: string }
  | {
      type: 'market:offer';
      playerId: string;
      fee: number;
      swapPlayerId?: string;
      sellOnPct: number;
      offeredWage: number;
      contractYears: number;
      signingBonus: number;
      role: SquadRole;
    }
  | {
      type: 'market:respondClub';
      offerId: string;
      decision: 'ACEITAR' | 'RECUSAR' | 'CONTRAPROPOSTA';
      counterFee?: number;
    }
  | {
      type: 'market:negotiatePlayer';
      offerId: string;
      offeredWage: number;
      contractYears: number;
      signingBonus: number;
      role: SquadRole;
    }
  | { type: 'social:post'; text: string }
  | { type: 'social:like'; postId: string }
  | { type: 'social:reply'; postId: string; text: string }
  | { type: 'career:resign' }
  | { type: 'career:acceptJob'; offerId: string; bringLoyalStaff?: boolean }
  | { type: 'career:applyClub'; clubId: string; bringLoyalStaff?: boolean }
  | { type: 'chat:send'; text: string }
  | { type: 'editor:updateClub'; clubId: string; patch: Partial<Club> }
  | {
      type: 'editor:updatePlayer';
      playerId: string;
      patch: Partial<Player> & { attributes?: Partial<Player['attributes']> };
    }
  | { type: 'editor:movePlayer'; playerId: string; targetClubId: string | null }
  | {
      type: 'editor:createPlayer';
      name: string;
      age: number;
      nationality: string;
      position: Position;
      ovr: number;
      pot: number;
      clubId: string | null;
      marketValue: number;
      wage: number;
      releaseClause?: number;
      contractEndYear?: number;
      agentName?: string;
      trait?: string;
    }
  | {
      type: 'editor:importPlayers';
      players: Array<{
        name: string;
        age: number;
        nationality: string;
        position: Position;
        ovr: number;
        pot: number;
        clubId: string | null;
        marketValue: number;
        wage: number;
        releaseClause?: number;
        contractEndYear?: number;
        agentName?: string;
        preferredFoot?: PreferredFoot;
        squadTier?: SquadTier;
        trait?: string;
      }>;
    }
  | { type: 'editor:toggleTransferWindowMode' }
  | { type: 'editor:updateLeague'; leagueId: LeagueId; patch: Partial<LeagueInfo> }
  | { type: 'editor:updateStaff'; clubId: string; staffMember: StaffMember }
  | { type: 'match:setSpeed'; matchId: string; speed: 1 | 2 | 4 }
  | { type: 'match:togglePause'; matchId: string }
  | { type: 'match:liveMentality'; matchId: string; mentality: Mentality }
  | {
      type: 'match:substitute';
      matchId: string;
      outPlayerId: string;
      inPlayerId: string;
    };


