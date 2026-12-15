import type {
  BoardExpectation,
  Club,
  Fixture,
  Formation,
  LeagueId,
  LeagueInfo,
  MatchLogistics,
  Player,
  PlayerRole,
  Position,
  RegistrationRules,
  RoomState,
  SeasonStartPreset,
  TacticalInstructions,
} from '../shared/types.ts';
import {
  deriveFmAttributes,
  deriveSecondaryPosition,
  FORMATION_SLOTS,
} from '../shared/types.ts';
import {
  EXTRA_CLUBS_BY_LEAGUE,
  buildInitialCupsAndFixtures,
  buildSeasonCalendarEvents,
  computeRealisticPlayerFinances,
  generateClubDepthPlayers,
  generateClubStaff,
  generateFreeAgentStaffPool,
  generatePlayerCareerHistory,
  pickAgentName,
} from '../shared/databaseGenerator.ts';
import { seedInitialMediaAndSocial } from './mediaEngine.ts';

export interface RealPlayerSpec {
  name: string;
  age: number;
  nat: string;
  pos: Position;
  ovr: number;
  pot?: number;
  trait?: string;
}

interface RealClubSpec {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  expectation: BoardExpectation;
  budget: number;
  wageBudget: number;
  cash: number;
  formation: Formation;
  squad: RealPlayerSpec[];
}

export const LEAGUE_DEFINITIONS: Array<{
  id: LeagueId;
  name: string;
  country: string;
  windowRegion: 'CBF' | 'UEFA' | 'SAUDI';
  windowOpenDate: string;
  preSeasonStartDate: string;
  seasonStartDate: string;
  seasonEndDate: string;
  registration: RegistrationRules;
}> = [
  {
    id: 'BRASILEIRAO_A',
    name: 'Brasileirão Série A',
    country: 'Brasil',
    windowRegion: 'CBF',
    windowOpenDate: '2026-12-31',
    preSeasonStartDate: '2026-12-31',
    seasonStartDate: '2027-01-28',
    seasonEndDate: '2027-12-06',
    registration: {
      maxRegistered: 28,
      maxForeigners: 9,
      maxMatchForeigners: 9,
      domesticNationality: 'Brasil',
      u21Exempt: true,
      relegationSpots: 4,
      continentalSpots: 6,
      summary: '20 clubes · G1-G4 Liberta · G5-G6 Pré · G7-G12 Sula · Z4 · Máx. 9 estrangeiros',
    },
  },
  {
    id: 'PREMIER_LEAGUE',
    name: 'Premier League',
    country: 'Inglaterra',
    windowRegion: 'UEFA',
    windowOpenDate: '2026-06-14',
    preSeasonStartDate: '2026-07-13',
    seasonStartDate: '2026-08-21',
    seasonEndDate: '2027-05-30',
    registration: {
      maxRegistered: 25,
      maxForeigners: 17,
      minHomegrown: 8,
      domesticNationality: 'Inglaterra',
      u21Exempt: true,
      relegationSpots: 3,
      continentalSpots: 6,
      summary: '20 clubes · Top 4 UCL · 5º-6º UEL/UECL · Z3 · Mín. 8 Homegrown',
    },
  },
  {
    id: 'LA_LIGA',
    name: 'LaLiga',
    country: 'Espanha',
    windowRegion: 'UEFA',
    windowOpenDate: '2026-06-14',
    preSeasonStartDate: '2026-07-06',
    seasonStartDate: '2026-08-15',
    seasonEndDate: '2027-05-23',
    registration: {
      maxRegistered: 25,
      maxForeigners: 10,
      strictSalaryCap: true,
      mandatoryReleaseClause: true,
      domesticNationality: 'Espanha',
      u21Exempt: true,
      relegationSpots: 3,
      continentalSpots: 6,
      summary: '20 clubes · Top 4 UCL · Confronto Direto · Teto salarial rígido · Multa obrigatória',
    },
  },
  {
    id: 'SERIE_A_IT',
    name: 'Serie A',
    country: 'Itália',
    windowRegion: 'UEFA',
    windowOpenDate: '2026-06-14',
    preSeasonStartDate: '2026-07-13',
    seasonStartDate: '2026-08-22',
    seasonEndDate: '2027-05-30',
    registration: {
      maxRegistered: 25,
      maxForeigners: 12,
      domesticNationality: 'Itália',
      u21Exempt: true,
      relegationSpots: 3,
      continentalSpots: 6,
      summary: '20 clubes · Top 4 UCL · Confronto Direto · Até 12 estrangeiros · Z3',
    },
  },
  {
    id: 'BUNDESLIGA',
    name: 'Bundesliga',
    country: 'Alemanha',
    windowRegion: 'UEFA',
    windowOpenDate: '2026-06-14',
    preSeasonStartDate: '2026-07-20',
    seasonStartDate: '2026-08-28',
    seasonEndDate: '2027-05-22',
    registration: {
      maxRegistered: 28,
      maxForeigners: 14,
      domesticNationality: 'Alemanha',
      u21Exempt: true,
      relegationSpots: 3,
      continentalSpots: 6,
      summary: '18 clubes · 34 rodadas · Top 4 UCL · 16º Play-off · 17º-18º Z2',
    },
  },
  {
    id: 'LIGUE_1',
    name: 'Ligue 1',
    country: 'França',
    windowRegion: 'UEFA',
    windowOpenDate: '2026-06-14',
    preSeasonStartDate: '2026-07-13',
    seasonStartDate: '2026-08-21',
    seasonEndDate: '2027-05-29',
    registration: {
      maxRegistered: 25,
      maxForeigners: 10,
      domesticNationality: 'França',
      u21Exempt: true,
      relegationSpots: 3,
      continentalSpots: 6,
      summary: '18 clubes · 34 rodadas · Top 4 UCL · 16º Play-off · 17º-18º Z2',
    },
  },
];

export function getLeagueScheduleDates(
  leagueId: LeagueId,
  seasonYear: number,
  preset: SeasonStartPreset
): {
  preSeasonStartDate: string;
  seasonStartDate: string;
  seasonEndDate: string;
  windowOpenDate: string;
  seasonLabel: string;
} {
  const nextYear = seasonYear + 1;
  const euroLabel = `${seasonYear}/${String(nextYear % 100).padStart(2, '0')}`;

  if (leagueId === 'BRASILEIRAO_A' || leagueId === 'BRASILEIRAO_B') {
    if (preset === 'BRASIL_JAN') {
      return {
        preSeasonStartDate: `${seasonYear}-12-31`,
        seasonStartDate: `${seasonYear + 1}-01-28`,
        seasonEndDate: `${seasonYear + 1}-12-06`,
        windowOpenDate: `${seasonYear}-12-31`,
        seasonLabel: `${seasonYear + 1}`,
      };
    }
    return {
      preSeasonStartDate: `${seasonYear}-07-06`,
      seasonStartDate: `${seasonYear}-08-08`,
      seasonEndDate: `${nextYear}-05-23`,
      windowOpenDate: `${seasonYear}-07-10`,
      seasonLabel: euroLabel,
    };
  }

  if (leagueId === 'LA_LIGA') {
    return {
      preSeasonStartDate: `${seasonYear}-07-06`,
      seasonStartDate: `${seasonYear}-08-15`,
      seasonEndDate: `${nextYear}-05-23`,
      windowOpenDate: `${seasonYear}-06-14`,
      seasonLabel: euroLabel,
    };
  }
  if (leagueId === 'PREMIER_LEAGUE') {
    return {
      preSeasonStartDate: `${seasonYear}-07-13`,
      seasonStartDate: `${seasonYear}-08-21`,
      seasonEndDate: `${nextYear}-05-30`,
      windowOpenDate: `${seasonYear}-06-14`,
      seasonLabel: euroLabel,
    };
  }
  if (leagueId === 'LIGUE_1') {
    return {
      preSeasonStartDate: `${seasonYear}-07-13`,
      seasonStartDate: `${seasonYear}-08-21`,
      seasonEndDate: `${nextYear}-05-29`,
      windowOpenDate: `${seasonYear}-06-14`,
      seasonLabel: euroLabel,
    };
  }
  if (leagueId === 'SERIE_A_IT') {
    return {
      preSeasonStartDate: `${seasonYear}-07-13`,
      seasonStartDate: `${seasonYear}-08-22`,
      seasonEndDate: `${nextYear}-05-30`,
      windowOpenDate: `${seasonYear}-06-14`,
      seasonLabel: euroLabel,
    };
  }
  return {
    preSeasonStartDate: `${seasonYear}-07-20`,
    seasonStartDate: `${seasonYear}-08-28`,
    seasonEndDate: `${nextYear}-05-22`,
    windowOpenDate: `${seasonYear}-06-14`,
    seasonLabel: euroLabel,
  };
}

function makeGenericSquad(
  prefix: string,
  baseOvr: number,
  stars: RealPlayerSpec[],
  defaultNat: string
): RealPlayerSpec[] {
  const slots: Position[] = [
    'GOL', 'GOL', 'ZAG', 'ZAG', 'ZAG', 'LAT', 'LAT', 'LAT',
    'VOL', 'VOL', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA', 'ATA', 'ATA',
  ];
  const result: RealPlayerSpec[] = [...stars];
  const counts: Record<Position, number> = { GOL: 0, ZAG: 0, LAT: 0, VOL: 0, MEI: 0, ATA: 0 };
  for (const s of stars) counts[s.pos] += 1;

  const firstNames = ['Lucas', 'Matheus', 'Gabriel', 'Rafael', 'Bruno', 'Gustavo', 'Thiago', 'Felipe', 'Pedro', 'André', 'Carlos', 'Hugo', 'Daniel', 'Marcos', 'Alex', 'Nico'];
  const lastNames = ['Silva', 'Oliveira', 'Costa', 'Mendes', 'Almeida', 'Ferreira', 'Santos', 'Pereira', 'Rocha', 'Martins', 'Gomes', 'Ribeiro', 'Torres', 'Vega', 'López', 'Schmidt'];

  let idx = 0;
  for (const pos of slots) {
    const needed = slots.filter((x) => x === pos).length;
    if (counts[pos] < needed) {
      counts[pos] += 1;
      const fn = firstNames[(idx + prefix.charCodeAt(0)) % firstNames.length];
      const ln = lastNames[(idx * 3 + prefix.charCodeAt(prefix.length - 1)) % lastNames.length];
      result.push({
        name: `${fn} ${ln}`,
        age: 20 + (idx % 10),
        nat: defaultNat,
        pos,
        ovr: Math.max(63, baseOvr - 2 + (idx % 4)),
        pot: Math.min(86, baseOvr + 4),
      });
      idx += 1;
    }
  }
  return result.slice(0, 17);
}

const ALL_CLUBS: RealClubSpec[] = [
  // ================= BRASILEIRÃO SÉRIE A (8) =================
  {
    id: 'fla',
    leagueId: 'BRASILEIRAO_A',
    name: 'Flamengo',
    shortName: 'FLA',
    primaryColor: '#DC2626',
    secondaryColor: '#111827',
    stadiumName: 'Maracanã',
    stadiumCapacity: 78838,
    expectation: 'TITULO',
    budget: 135_000_000,
    wageBudget: 16_000_000,
    cash: 170_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Agustín Rossi', age: 29, nat: 'Argentina', pos: 'GOL', ovr: 80, trait: 'Pegador de Pênalti' },
      { name: 'Matheus Cunha', age: 23, nat: 'Brasil', pos: 'GOL', ovr: 74, pot: 79 },
      { name: 'Léo Ortiz', age: 28, nat: 'Brasil', pos: 'ZAG', ovr: 81, trait: 'Passe Longo' },
      { name: 'Léo Pereira', age: 28, nat: 'Brasil', pos: 'ZAG', ovr: 79 },
      { name: 'Danilo', age: 33, nat: 'Brasil', pos: 'ZAG', ovr: 79, trait: 'Líder' },
      { name: 'Wesley', age: 21, nat: 'Brasil', pos: 'LAT', ovr: 79, pot: 86, trait: 'Velocista' },
      { name: 'Alex Sandro', age: 33, nat: 'Brasil', pos: 'LAT', ovr: 79 },
      { name: 'Ayrton Lucas', age: 27, nat: 'Brasil', pos: 'LAT', ovr: 78 },
      { name: 'Erick Pulgar', age: 30, nat: 'Chile', pos: 'VOL', ovr: 79, trait: 'Cão de Guarda' },
      { name: 'Gerson', age: 27, nat: 'Brasil', pos: 'VOL', ovr: 83, trait: 'Líder' },
      { name: 'Nicolás de la Cruz', age: 27, nat: 'Uruguai', pos: 'MEI', ovr: 82, trait: 'Motorzinho' },
      { name: 'Giorgian de Arrascaeta', age: 30, nat: 'Uruguai', pos: 'MEI', ovr: 84, trait: 'Maestro' },
      { name: 'Luiz Araújo', age: 28, nat: 'Brasil', pos: 'MEI', ovr: 78 },
      { name: 'Bruno Henrique', age: 34, nat: 'Brasil', pos: 'ATA', ovr: 80, trait: 'Decisivo' },
      { name: 'Pedro', age: 27, nat: 'Brasil', pos: 'ATA', ovr: 84, trait: 'Artilheiro' },
      { name: 'Gonzalo Plata', age: 24, nat: 'Equador', pos: 'ATA', ovr: 78, pot: 83 },
      { name: 'Juninho', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 76 },
    ],
  },
  {
    id: 'pal',
    leagueId: 'BRASILEIRAO_A',
    name: 'Palmeiras',
    shortName: 'PAL',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Allianz Parque',
    stadiumCapacity: 43713,
    expectation: 'TITULO',
    budget: 130_000_000,
    wageBudget: 15_500_000,
    cash: 165_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Weverton', age: 37, nat: 'Brasil', pos: 'GOL', ovr: 81, trait: 'Muralha' },
      { name: 'Marcelo Lomba', age: 38, nat: 'Brasil', pos: 'GOL', ovr: 74 },
      { name: 'Gustavo Gómez', age: 31, nat: 'Paraguai', pos: 'ZAG', ovr: 83, trait: 'Xerife' },
      { name: 'Murilo', age: 27, nat: 'Brasil', pos: 'ZAG', ovr: 80, trait: 'Jogo Aéreo' },
      { name: 'Bruno Fuchs', age: 25, nat: 'Brasil', pos: 'ZAG', ovr: 76, pot: 80 },
      { name: 'Joaquín Piquerez', age: 26, nat: 'Uruguai', pos: 'LAT', ovr: 81, trait: 'Cruzador' },
      { name: 'Marcos Rocha', age: 36, nat: 'Brasil', pos: 'LAT', ovr: 76 },
      { name: 'Agustín Giay', age: 20, nat: 'Argentina', pos: 'LAT', ovr: 76, pot: 84 },
      { name: 'Aníbal Moreno', age: 25, nat: 'Argentina', pos: 'VOL', ovr: 80, trait: 'Cão de Guarda' },
      { name: 'Richard Ríos', age: 24, nat: 'Colômbia', pos: 'VOL', ovr: 81, pot: 85, trait: 'Motorzinho' },
      { name: 'Raphael Veiga', age: 29, nat: 'Brasil', pos: 'MEI', ovr: 83, trait: 'Decisivo' },
      { name: 'Maurício', age: 23, nat: 'Brasil', pos: 'MEI', ovr: 79, pot: 84 },
      { name: 'Felipe Anderson', age: 31, nat: 'Brasil', pos: 'MEI', ovr: 79 },
      { name: 'Estêvão', age: 17, nat: 'Brasil', pos: 'ATA', ovr: 82, pot: 92, trait: 'Jovem Promessa' },
      { name: 'Vitor Roque', age: 20, nat: 'Brasil', pos: 'ATA', ovr: 80, pot: 88, trait: 'Artilheiro' },
      { name: 'Paulinho', age: 24, nat: 'Brasil', pos: 'ATA', ovr: 82, pot: 86 },
      { name: 'Flaco López', age: 24, nat: 'Argentina', pos: 'ATA', ovr: 78, pot: 82 },
    ],
  },
  {
    id: 'bot',
    leagueId: 'BRASILEIRAO_A',
    name: 'Botafogo',
    shortName: 'BOT',
    primaryColor: '#111827',
    secondaryColor: '#F8FAFC',
    stadiumName: 'Nilton Santos',
    stadiumCapacity: 44661,
    expectation: 'CONTINENTAL',
    budget: 110_000_000,
    wageBudget: 13_000_000,
    cash: 140_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'John Victor', age: 28, nat: 'Brasil', pos: 'GOL', ovr: 80, trait: 'Muralha' },
      { name: 'Léo Linck', age: 23, nat: 'Brasil', pos: 'GOL', ovr: 73, pot: 79 },
      { name: 'Bastos', age: 33, nat: 'Angola', pos: 'ZAG', ovr: 79 },
      { name: 'Alexander Barboza', age: 29, nat: 'Argentina', pos: 'ZAG', ovr: 80, trait: 'Xerife' },
      { name: 'Jair Cunha', age: 19, nat: 'Brasil', pos: 'ZAG', ovr: 76, pot: 85 },
      { name: 'Vitinho', age: 25, nat: 'Brasil', pos: 'LAT', ovr: 78 },
      { name: 'Alex Telles', age: 32, nat: 'Brasil', pos: 'LAT', ovr: 79, trait: 'Cruzador' },
      { name: 'Cuiabano', age: 21, nat: 'Brasil', pos: 'LAT', ovr: 76, pot: 82 },
      { name: 'Gregore', age: 30, nat: 'Brasil', pos: 'VOL', ovr: 80, trait: 'Cão de Guarda' },
      { name: 'Marlon Freitas', age: 29, nat: 'Brasil', pos: 'VOL', ovr: 80, trait: 'Líder' },
      { name: 'Savarino', age: 28, nat: 'Venezuela', pos: 'MEI', ovr: 81, trait: 'Maestro' },
      { name: 'Santiago Rodríguez', age: 25, nat: 'Uruguai', pos: 'MEI', ovr: 78, pot: 82 },
      { name: 'Matheus Martins', age: 21, nat: 'Brasil', pos: 'MEI', ovr: 76, pot: 83 },
      { name: 'Artur', age: 26, nat: 'Brasil', pos: 'ATA', ovr: 78 },
      { name: 'Igor Jesus', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 82, pot: 86, trait: 'Artilheiro' },
      { name: 'Mastriani', age: 31, nat: 'Uruguai', pos: 'ATA', ovr: 76 },
      { name: 'Nathan Fernandes', age: 19, nat: 'Brasil', pos: 'ATA', ovr: 74, pot: 84 },
    ],
  },
  {
    id: 'cam',
    leagueId: 'BRASILEIRAO_A',
    name: 'Atlético-MG',
    shortName: 'CAM',
    primaryColor: '#1E293B',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Arena MRV',
    stadiumCapacity: 46000,
    expectation: 'CONTINENTAL',
    budget: 92_000_000,
    wageBudget: 12_000_000,
    cash: 112_000_000,
    formation: '4-4-2',
    squad: [
      { name: 'Everson', age: 34, nat: 'Brasil', pos: 'GOL', ovr: 80, trait: 'Pegador de Pênalti' },
      { name: 'Gabriel Delfim', age: 22, nat: 'Brasil', pos: 'GOL', ovr: 72, pot: 78 },
      { name: 'Lyanco', age: 27, nat: 'Brasil', pos: 'ZAG', ovr: 78 },
      { name: 'Junior Alonso', age: 31, nat: 'Paraguai', pos: 'ZAG', ovr: 80, trait: 'Xerife' },
      { name: 'Igor Rabello', age: 29, nat: 'Brasil', pos: 'ZAG', ovr: 75 },
      { name: 'Guilherme Arana', age: 27, nat: 'Brasil', pos: 'LAT', ovr: 81, trait: 'Ala Ofensivo' },
      { name: 'Natanael', age: 22, nat: 'Brasil', pos: 'LAT', ovr: 76, pot: 82 },
      { name: 'Caio Paulista', age: 26, nat: 'Brasil', pos: 'LAT', ovr: 75 },
      { name: 'Alan Franco', age: 26, nat: 'Equador', pos: 'VOL', ovr: 78, trait: 'Motorzinho' },
      { name: 'Fausto Vera', age: 24, nat: 'Argentina', pos: 'VOL', ovr: 77, pot: 82 },
      { name: 'Gustavo Scarpa', age: 30, nat: 'Brasil', pos: 'MEI', ovr: 81, trait: 'Maestro' },
      { name: 'Gabriel Menino', age: 24, nat: 'Brasil', pos: 'MEI', ovr: 77 },
      { name: 'Rubens', age: 23, nat: 'Brasil', pos: 'MEI', ovr: 76, pot: 81 },
      { name: 'Tomás Cuello', age: 24, nat: 'Argentina', pos: 'ATA', ovr: 77, pot: 81 },
      { name: 'Hulk', age: 38, nat: 'Brasil', pos: 'ATA', ovr: 83, trait: 'Artilheiro' },
      { name: 'Rony', age: 29, nat: 'Brasil', pos: 'ATA', ovr: 78, trait: 'Velocista' },
      { name: 'Júnior Santos', age: 30, nat: 'Brasil', pos: 'ATA', ovr: 79 },
    ],
  },
  {
    id: 'sao',
    leagueId: 'BRASILEIRAO_A',
    name: 'São Paulo',
    shortName: 'SAO',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Morumbis',
    stadiumCapacity: 66795,
    expectation: 'CONTINENTAL',
    budget: 82_000_000,
    wageBudget: 10_800_000,
    cash: 98_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Rafael', age: 35, nat: 'Brasil', pos: 'GOL', ovr: 79 },
      { name: 'Jandrei', age: 31, nat: 'Brasil', pos: 'GOL', ovr: 73 },
      { name: 'Arboleda', age: 33, nat: 'Equador', pos: 'ZAG', ovr: 80, trait: 'Xerife' },
      { name: 'Alan Franco', age: 28, nat: 'Argentina', pos: 'ZAG', ovr: 78 },
      { name: 'Sabino', age: 28, nat: 'Brasil', pos: 'ZAG', ovr: 75 },
      { name: 'Cédric Soares', age: 33, nat: 'Portugal', pos: 'LAT', ovr: 76 },
      { name: 'Enzo Díaz', age: 29, nat: 'Argentina', pos: 'LAT', ovr: 77 },
      { name: 'Wendell', age: 31, nat: 'Brasil', pos: 'LAT', ovr: 78 },
      { name: 'Alisson', age: 31, nat: 'Brasil', pos: 'VOL', ovr: 79, trait: 'Motorzinho' },
      { name: 'Pablo Maia', age: 22, nat: 'Brasil', pos: 'VOL', ovr: 79, pot: 85, trait: 'Cão de Guarda' },
      { name: 'Oscar', age: 33, nat: 'Brasil', pos: 'MEI', ovr: 81, trait: 'Maestro' },
      { name: 'Lucas Moura', age: 32, nat: 'Brasil', pos: 'MEI', ovr: 82, trait: 'Decisivo' },
      { name: 'Luciano', age: 31, nat: 'Brasil', pos: 'MEI', ovr: 79 },
      { name: 'Ferreira', age: 26, nat: 'Brasil', pos: 'ATA', ovr: 77 },
      { name: 'Jonathan Calleri', age: 31, nat: 'Argentina', pos: 'ATA', ovr: 81, trait: 'Artilheiro' },
      { name: 'André Silva', age: 27, nat: 'Brasil', pos: 'ATA', ovr: 76 },
      { name: 'Ryan Francisco', age: 18, nat: 'Brasil', pos: 'ATA', ovr: 73, pot: 84, trait: 'Jovem Promessa' },
    ],
  },
  {
    id: 'int',
    leagueId: 'BRASILEIRAO_A',
    name: 'Internacional',
    shortName: 'INT',
    primaryColor: '#B91C1C',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Beira-Rio',
    stadiumCapacity: 50842,
    expectation: 'CONTINENTAL',
    budget: 78_000_000,
    wageBudget: 10_200_000,
    cash: 92_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Sergio Rochet', age: 31, nat: 'Uruguai', pos: 'GOL', ovr: 80, trait: 'Muralha' },
      { name: 'Anthoni', age: 22, nat: 'Brasil', pos: 'GOL', ovr: 74, pot: 80 },
      { name: 'Vitão', age: 24, nat: 'Brasil', pos: 'ZAG', ovr: 80, pot: 84 },
      { name: 'Victor Gabriel', age: 20, nat: 'Brasil', pos: 'ZAG', ovr: 75, pot: 82 },
      { name: 'Rogel', age: 27, nat: 'Uruguai', pos: 'ZAG', ovr: 75 },
      { name: 'Braian Aguirre', age: 24, nat: 'Argentina', pos: 'LAT', ovr: 76 },
      { name: 'Alexandro Bernabei', age: 24, nat: 'Argentina', pos: 'LAT', ovr: 79, pot: 83, trait: 'Ala Ofensivo' },
      { name: 'Bruno Gomes', age: 23, nat: 'Brasil', pos: 'LAT', ovr: 76 },
      { name: 'Fernando', age: 37, nat: 'Brasil', pos: 'VOL', ovr: 79, trait: 'Líder' },
      { name: 'Thiago Maia', age: 27, nat: 'Brasil', pos: 'VOL', ovr: 77 },
      { name: 'Alan Patrick', age: 33, nat: 'Brasil', pos: 'MEI', ovr: 82, trait: 'Maestro' },
      { name: 'Bruno Tabata', age: 27, nat: 'Brasil', pos: 'MEI', ovr: 76 },
      { name: 'Gabriel Carvalho', age: 17, nat: 'Brasil', pos: 'MEI', ovr: 74, pot: 85, trait: 'Jovem Promessa' },
      { name: 'Wesley', age: 25, nat: 'Brasil', pos: 'ATA', ovr: 79, trait: 'Velocista' },
      { name: 'Rafael Borré', age: 29, nat: 'Colômbia', pos: 'ATA', ovr: 80, trait: 'Artilheiro' },
      { name: 'Enner Valencia', age: 35, nat: 'Equador', pos: 'ATA', ovr: 79 },
      { name: 'Johan Carbonero', age: 25, nat: 'Colômbia', pos: 'ATA', ovr: 76 },
    ],
  },
  {
    id: 'cor',
    leagueId: 'BRASILEIRAO_A',
    name: 'Corinthians',
    shortName: 'COR',
    primaryColor: '#18181B',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Neo Química Arena',
    stadiumCapacity: 48905,
    expectation: 'MEIO_TABELA',
    budget: 88_000_000,
    wageBudget: 12_500_000,
    cash: 102_000_000,
    formation: '4-4-2',
    squad: [
      { name: 'Hugo Souza', age: 25, nat: 'Brasil', pos: 'GOL', ovr: 79, pot: 84, trait: 'Pegador de Pênalti' },
      { name: 'Matheus Donelli', age: 22, nat: 'Brasil', pos: 'GOL', ovr: 73, pot: 79 },
      { name: 'André Ramalho', age: 32, nat: 'Brasil', pos: 'ZAG', ovr: 78 },
      { name: 'Félix Torres', age: 27, nat: 'Equador', pos: 'ZAG', ovr: 77 },
      { name: 'Gustavo Henrique', age: 31, nat: 'Brasil', pos: 'ZAG', ovr: 76 },
      { name: 'Matheuzinho', age: 24, nat: 'Brasil', pos: 'LAT', ovr: 77 },
      { name: 'Matheus Bidu', age: 25, nat: 'Brasil', pos: 'LAT', ovr: 76 },
      { name: 'Fabrizio Angileri', age: 30, nat: 'Argentina', pos: 'LAT', ovr: 76 },
      { name: 'José Martínez', age: 30, nat: 'Venezuela', pos: 'VOL', ovr: 78, trait: 'Cão de Guarda' },
      { name: 'André Carrillo', age: 33, nat: 'Peru', pos: 'VOL', ovr: 79, trait: 'Visão de Jogo' },
      { name: 'Rodrigo Garro', age: 26, nat: 'Argentina', pos: 'MEI', ovr: 82, trait: 'Maestro' },
      { name: 'Breno Bidon', age: 19, nat: 'Brasil', pos: 'MEI', ovr: 76, pot: 85, trait: 'Jovem Promessa' },
      { name: 'Igor Coronado', age: 32, nat: 'Brasil', pos: 'MEI', ovr: 77 },
      { name: 'Yuri Alberto', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 81, pot: 85, trait: 'Artilheiro' },
      { name: 'Memphis Depay', age: 30, nat: 'Holanda', pos: 'ATA', ovr: 82, trait: 'Decisivo' },
      { name: 'Talles Magno', age: 22, nat: 'Brasil', pos: 'ATA', ovr: 76, pot: 81 },
      { name: 'Romero', age: 32, nat: 'Paraguai', pos: 'ATA', ovr: 76 },
    ],
  },
  {
    id: 'cru',
    leagueId: 'BRASILEIRAO_A',
    name: 'Cruzeiro',
    shortName: 'CRU',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Mineirão',
    stadiumCapacity: 61927,
    expectation: 'MEIO_TABELA',
    budget: 94_000_000,
    wageBudget: 11_800_000,
    cash: 114_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Cássio', age: 37, nat: 'Brasil', pos: 'GOL', ovr: 79, trait: 'Pegador de Pênalti' },
      { name: 'Léo Aragão', age: 22, nat: 'Brasil', pos: 'GOL', ovr: 72, pot: 78 },
      { name: 'Fabrício Bruno', age: 28, nat: 'Brasil', pos: 'ZAG', ovr: 80, trait: 'Velocista' },
      { name: 'Lucas Villalba', age: 30, nat: 'Argentina', pos: 'ZAG', ovr: 77 },
      { name: 'Jonathan Jesus', age: 20, nat: 'Brasil', pos: 'ZAG', ovr: 75, pot: 82 },
      { name: 'William', age: 29, nat: 'Brasil', pos: 'LAT', ovr: 79, trait: 'Cruzador' },
      { name: 'Fagner', age: 35, nat: 'Brasil', pos: 'LAT', ovr: 75 },
      { name: 'Kaiki', age: 21, nat: 'Brasil', pos: 'LAT', ovr: 76, pot: 82 },
      { name: 'Lucas Romero', age: 30, nat: 'Argentina', pos: 'VOL', ovr: 78, trait: 'Cão de Guarda' },
      { name: 'Matheus Henrique', age: 27, nat: 'Brasil', pos: 'VOL', ovr: 79, trait: 'Motorzinho' },
      { name: 'Matheus Pereira', age: 28, nat: 'Brasil', pos: 'MEI', ovr: 82, trait: 'Maestro' },
      { name: 'Christian', age: 24, nat: 'Brasil', pos: 'MEI', ovr: 76 },
      { name: 'Eduardo', age: 35, nat: 'Brasil', pos: 'MEI', ovr: 76 },
      { name: 'Dudu', age: 32, nat: 'Brasil', pos: 'ATA', ovr: 78 },
      { name: 'Gabigol', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 80, trait: 'Decisivo' },
      { name: 'Kaio Jorge', age: 22, nat: 'Brasil', pos: 'ATA', ovr: 78, pot: 83 },
      { name: 'Wanderson', age: 30, nat: 'Brasil', pos: 'ATA', ovr: 76 },
    ],
  },

  // ================= BRASILEIRÃO SÉRIE B (6) =================
  {
    id: 'cap',
    leagueId: 'BRASILEIRAO_B',
    name: 'Athletico-PR',
    shortName: 'CAP',
    primaryColor: '#DC2626',
    secondaryColor: '#0F172A',
    stadiumName: 'Ligga Arena',
    stadiumCapacity: 42372,
    expectation: 'TITULO',
    budget: 48_000_000,
    wageBudget: 6_200_000,
    cash: 58_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('cap', 73, [
      { name: 'Mycael', age: 20, nat: 'Brasil', pos: 'GOL', ovr: 76, pot: 84, trait: 'Jovem Promessa' },
      { name: 'Thiago Heleno', age: 36, nat: 'Brasil', pos: 'ZAG', ovr: 75, trait: 'Líder' },
      { name: 'Lucas Esquivel', age: 23, nat: 'Argentina', pos: 'LAT', ovr: 76, pot: 82 },
      { name: 'Bruno Zapelli', age: 22, nat: 'Argentina', pos: 'MEI', ovr: 76, pot: 83, trait: 'Maestro' },
      { name: 'Alan Kardec', age: 35, nat: 'Brasil', pos: 'ATA', ovr: 74, trait: 'Artilheiro' },
    ], 'Brasil'),
  },
  {
    id: 'cfc',
    leagueId: 'BRASILEIRAO_B',
    name: 'Coritiba',
    shortName: 'CFC',
    primaryColor: '#15803D',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Couto Pereira',
    stadiumCapacity: 40502,
    expectation: 'TITULO',
    budget: 36_000_000,
    wageBudget: 4_800_000,
    cash: 45_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('cfc', 71, [
      { name: 'Pedro Morisco', age: 20, nat: 'Brasil', pos: 'GOL', ovr: 75, pot: 83, trait: 'Muralha' },
      { name: 'Sebastián Gómez', age: 28, nat: 'Colômbia', pos: 'VOL', ovr: 75, trait: 'Motorzinho' },
      { name: 'Josué', age: 34, nat: 'Portugal', pos: 'MEI', ovr: 75, trait: 'Maestro' },
      { name: 'Lucas Ronier', age: 20, nat: 'Brasil', pos: 'ATA', ovr: 75, pot: 84, trait: 'Jovem Promessa' },
    ], 'Brasil'),
  },
  {
    id: 'goi',
    leagueId: 'BRASILEIRAO_B',
    name: 'Goiás',
    shortName: 'GOI',
    primaryColor: '#16A34A',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Serrinha',
    stadiumCapacity: 14450,
    expectation: 'CONTINENTAL',
    budget: 28_000_000,
    wageBudget: 3_800_000,
    cash: 36_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('goi', 70, [
      { name: 'Tadeu', age: 32, nat: 'Brasil', pos: 'GOL', ovr: 76, trait: 'Pegador de Pênalti' },
      { name: 'Messias', age: 30, nat: 'Brasil', pos: 'ZAG', ovr: 73 },
      { name: 'Pedrinho', age: 21, nat: 'Brasil', pos: 'ATA', ovr: 73, pot: 80 },
    ], 'Brasil'),
  },
  {
    id: 'ame',
    leagueId: 'BRASILEIRAO_B',
    name: 'América-MG',
    shortName: 'AME',
    primaryColor: '#166534',
    secondaryColor: '#111827',
    stadiumName: 'Independência',
    stadiumCapacity: 23018,
    expectation: 'CONTINENTAL',
    budget: 30_000_000,
    wageBudget: 4_000_000,
    cash: 38_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('ame', 71, [
      { name: 'Matheus Mendes', age: 25, nat: 'Brasil', pos: 'GOL', ovr: 74 },
      { name: 'Martín Benítez', age: 30, nat: 'Argentina', pos: 'MEI', ovr: 75, trait: 'Maestro' },
      { name: 'Fabinho', age: 25, nat: 'Brasil', pos: 'ATA', ovr: 73 },
    ], 'Brasil'),
  },
  {
    id: 'nov',
    leagueId: 'BRASILEIRAO_B',
    name: 'Novorizontino',
    shortName: 'NOV',
    primaryColor: '#EAB308',
    secondaryColor: '#111827',
    stadiumName: 'Jorjão',
    stadiumCapacity: 12398,
    expectation: 'MEIO_TABELA',
    budget: 22_000_000,
    wageBudget: 3_000_000,
    cash: 28_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('nov', 70, [
      { name: 'Jordi', age: 31, nat: 'Brasil', pos: 'GOL', ovr: 73 },
      { name: 'Rômulo', age: 23, nat: 'Brasil', pos: 'MEI', ovr: 73, pot: 79 },
      { name: 'Robson', age: 33, nat: 'Brasil', pos: 'ATA', ovr: 73, trait: 'Artilheiro' },
    ], 'Brasil'),
  },
  {
    id: 'ava',
    leagueId: 'BRASILEIRAO_B',
    name: 'Avaí',
    shortName: 'AVA',
    primaryColor: '#0284C7',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Ressacada',
    stadiumCapacity: 17800,
    expectation: 'PERMANENCIA',
    budget: 20_000_000,
    wageBudget: 2_800_000,
    cash: 25_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('ava', 69, [
      { name: 'César Augusto', age: 29, nat: 'Brasil', pos: 'GOL', ovr: 72 },
      { name: 'Giovanni', age: 30, nat: 'Brasil', pos: 'MEI', ovr: 72 },
      { name: 'Cléber', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 72 },
    ], 'Brasil'),
  },

  // ================= PREMIER LEAGUE (6) =================
  {
    id: 'mci',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Manchester City',
    shortName: 'MCI',
    primaryColor: '#38BDF8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Etihad Stadium',
    stadiumCapacity: 53400,
    expectation: 'TITULO',
    budget: 260_000_000,
    wageBudget: 35_000_000,
    cash: 340_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Ederson', age: 31, nat: 'Brasil', pos: 'GOL', ovr: 87, trait: 'Líbero' },
      { name: 'Stefan Ortega', age: 32, nat: 'Alemanha', pos: 'GOL', ovr: 81 },
      { name: 'Rúben Dias', age: 27, nat: 'Portugal', pos: 'ZAG', ovr: 88, trait: 'Xerife' },
      { name: 'Josko Gvardiol', age: 22, nat: 'Croácia', pos: 'ZAG', ovr: 85, pot: 90 },
      { name: 'John Stones', age: 30, nat: 'Inglaterra', pos: 'ZAG', ovr: 84 },
      { name: 'Kyle Walker', age: 34, nat: 'Inglaterra', pos: 'LAT', ovr: 82, trait: 'Velocista' },
      { name: 'Rico Lewis', age: 20, nat: 'Inglaterra', pos: 'LAT', ovr: 79, pot: 87 },
      { name: 'Nathan Aké', age: 29, nat: 'Holanda', pos: 'LAT', ovr: 83 },
      { name: 'Rodri', age: 28, nat: 'Espanha', pos: 'VOL', ovr: 91, trait: 'Líder' },
      { name: 'Mateo Kovacic', age: 30, nat: 'Croácia', pos: 'VOL', ovr: 83 },
      { name: 'Kevin De Bruyne', age: 33, nat: 'Bélgica', pos: 'MEI', ovr: 89, trait: 'Maestro' },
      { name: 'Phil Foden', age: 24, nat: 'Inglaterra', pos: 'MEI', ovr: 88, pot: 91, trait: 'Decisivo' },
      { name: 'Bernardo Silva', age: 30, nat: 'Portugal', pos: 'MEI', ovr: 87, trait: 'Motorzinho' },
      { name: 'Savinho', age: 20, nat: 'Brasil', pos: 'ATA', ovr: 83, pot: 89, trait: 'Velocista' },
      { name: 'Erling Haaland', age: 24, nat: 'Noruega', pos: 'ATA', ovr: 91, pot: 93, trait: 'Artilheiro' },
      { name: 'Jérémy Doku', age: 22, nat: 'Bélgica', pos: 'ATA', ovr: 82, pot: 87 },
      { name: 'Omar Marmoush', age: 25, nat: 'Egito', pos: 'ATA', ovr: 84, pot: 87 },
    ],
  },
  {
    id: 'liv',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Liverpool',
    shortName: 'LIV',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Anfield',
    stadiumCapacity: 61276,
    expectation: 'TITULO',
    budget: 210_000_000,
    wageBudget: 29_000_000,
    cash: 280_000_000,
    formation: '4-3-3',
    squad: [
      { name: 'Alisson Becker', age: 32, nat: 'Brasil', pos: 'GOL', ovr: 89, trait: 'Muralha' },
      { name: 'Caoimhin Kelleher', age: 26, nat: 'Irlanda', pos: 'GOL', ovr: 80 },
      { name: 'Virgil van Dijk', age: 33, nat: 'Holanda', pos: 'ZAG', ovr: 89, trait: 'Líder' },
      { name: 'Ibrahima Konaté', age: 25, nat: 'França', pos: 'ZAG', ovr: 85, pot: 88 },
      { name: 'Jarell Quansah', age: 21, nat: 'Inglaterra', pos: 'ZAG', ovr: 78, pot: 85 },
      { name: 'Trent Alexander-Arnold', age: 26, nat: 'Inglaterra', pos: 'LAT', ovr: 87, trait: 'Passe Longo' },
      { name: 'Andy Robertson', age: 30, nat: 'Escócia', pos: 'LAT', ovr: 84, trait: 'Cruzador' },
      { name: 'Conor Bradley', age: 21, nat: 'Irlanda do Norte', pos: 'LAT', ovr: 78, pot: 85 },
      { name: 'Ryan Gravenberch', age: 22, nat: 'Holanda', pos: 'VOL', ovr: 84, pot: 89 },
      { name: 'Alexis Mac Allister', age: 25, nat: 'Argentina', pos: 'VOL', ovr: 86, trait: 'Motorzinho' },
      { name: 'Dominik Szoboszlai', age: 24, nat: 'Hungria', pos: 'MEI', ovr: 84, pot: 87 },
      { name: 'Curtis Jones', age: 23, nat: 'Inglaterra', pos: 'MEI', ovr: 80, pot: 84 },
      { name: 'Harvey Elliott', age: 21, nat: 'Inglaterra', pos: 'MEI', ovr: 79, pot: 85 },
      { name: 'Mohamed Salah', age: 32, nat: 'Egito', pos: 'ATA', ovr: 90, trait: 'Artilheiro' },
      { name: 'Luis Díaz', age: 27, nat: 'Colômbia', pos: 'ATA', ovr: 85, trait: 'Velocista' },
      { name: 'Cody Gakpo', age: 25, nat: 'Holanda', pos: 'ATA', ovr: 84 },
      { name: 'Diogo Jota', age: 28, nat: 'Portugal', pos: 'ATA', ovr: 84, trait: 'Decisivo' },
    ],
  },
  {
    id: 'ars',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Arsenal',
    shortName: 'ARS',
    primaryColor: '#EF4444',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Emirates Stadium',
    stadiumCapacity: 60704,
    expectation: 'TITULO',
    budget: 205_000_000,
    wageBudget: 27_500_000,
    cash: 265_000_000,
    formation: '4-3-3',
    squad: [
      { name: 'David Raya', age: 29, nat: 'Espanha', pos: 'GOL', ovr: 85, trait: 'Muralha' },
      { name: 'Neto', age: 35, nat: 'Brasil', pos: 'GOL', ovr: 78 },
      { name: 'William Saliba', age: 23, nat: 'França', pos: 'ZAG', ovr: 88, pot: 91, trait: 'Xerife' },
      { name: 'Gabriel Magalhães', age: 26, nat: 'Brasil', pos: 'ZAG', ovr: 87, trait: 'Jogo Aéreo' },
      { name: 'Jakub Kiwior', age: 24, nat: 'Polônia', pos: 'ZAG', ovr: 78 },
      { name: 'Jurriën Timber', age: 23, nat: 'Holanda', pos: 'LAT', ovr: 83, pot: 87 },
      { name: 'Ben White', age: 27, nat: 'Inglaterra', pos: 'LAT', ovr: 84 },
      { name: 'Riccardo Calafiori', age: 22, nat: 'Itália', pos: 'LAT', ovr: 81, pot: 86 },
      { name: 'Declan Rice', age: 25, nat: 'Inglaterra', pos: 'VOL', ovr: 87, trait: 'Cão de Guarda' },
      { name: 'Thomas Partey', age: 31, nat: 'Gana', pos: 'VOL', ovr: 82 },
      { name: 'Martin Ødegaard', age: 25, nat: 'Noruega', pos: 'MEI', ovr: 89, trait: 'Maestro' },
      { name: 'Mikel Merino', age: 28, nat: 'Espanha', pos: 'MEI', ovr: 83 },
      { name: 'Ethan Nwaneri', age: 17, nat: 'Inglaterra', pos: 'MEI', ovr: 77, pot: 89, trait: 'Jovem Promessa' },
      { name: 'Bukayo Saka', age: 23, nat: 'Inglaterra', pos: 'ATA', ovr: 88, pot: 91, trait: 'Decisivo' },
      { name: 'Kai Havertz', age: 25, nat: 'Alemanha', pos: 'ATA', ovr: 84 },
      { name: 'Gabriel Martinelli', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 83, pot: 87, trait: 'Velocista' },
      { name: 'Leandro Trossard', age: 30, nat: 'Bélgica', pos: 'ATA', ovr: 82 },
    ],
  },
  {
    id: 'che',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Chelsea',
    shortName: 'CHE',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Stamford Bridge',
    stadiumCapacity: 40341,
    expectation: 'CONTINENTAL',
    budget: 220_000_000,
    wageBudget: 26_000_000,
    cash: 255_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Robert Sánchez', age: 27, nat: 'Espanha', pos: 'GOL', ovr: 80 },
      { name: 'Filip Jörgensen', age: 22, nat: 'Dinamarca', pos: 'GOL', ovr: 77, pot: 83 },
      { name: 'Levi Colwill', age: 21, nat: 'Inglaterra', pos: 'ZAG', ovr: 81, pot: 87 },
      { name: 'Wesley Fofana', age: 23, nat: 'França', pos: 'ZAG', ovr: 81, pot: 85 },
      { name: 'Tosin Adarabioyo', age: 27, nat: 'Inglaterra', pos: 'ZAG', ovr: 78 },
      { name: 'Reece James', age: 25, nat: 'Inglaterra', pos: 'LAT', ovr: 83, trait: 'Cruzador' },
      { name: 'Marc Cucurella', age: 26, nat: 'Espanha', pos: 'LAT', ovr: 82 },
      { name: 'Malo Gusto', age: 21, nat: 'França', pos: 'LAT', ovr: 81, pot: 86 },
      { name: 'Moisés Caicedo', age: 23, nat: 'Equador', pos: 'VOL', ovr: 85, pot: 89, trait: 'Cão de Guarda' },
      { name: 'Enzo Fernández', age: 23, nat: 'Argentina', pos: 'VOL', ovr: 84, pot: 88, trait: 'Passe Longo' },
      { name: 'Cole Palmer', age: 22, nat: 'Inglaterra', pos: 'MEI', ovr: 87, pot: 91, trait: 'Decisivo' },
      { name: 'Roméo Lavia', age: 20, nat: 'Bélgica', pos: 'VOL', ovr: 79, pot: 86 },
      { name: 'Noni Madueke', age: 22, nat: 'Inglaterra', pos: 'MEI', ovr: 80, pot: 85 },
      { name: 'Pedro Neto', age: 24, nat: 'Portugal', pos: 'ATA', ovr: 82, trait: 'Velocista' },
      { name: 'Nicolas Jackson', age: 23, nat: 'Senegal', pos: 'ATA', ovr: 82, pot: 86 },
      { name: 'Christopher Nkunku', age: 27, nat: 'França', pos: 'ATA', ovr: 82 },
      { name: 'Jadon Sancho', age: 24, nat: 'Inglaterra', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'mun',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Manchester United',
    shortName: 'MUN',
    primaryColor: '#B91C1C',
    secondaryColor: '#111827',
    stadiumName: 'Old Trafford',
    stadiumCapacity: 74310,
    expectation: 'CONTINENTAL',
    budget: 185_000_000,
    wageBudget: 28_000_000,
    cash: 235_000_000,
    formation: '3-5-2',
    squad: [
      { name: 'André Onana', age: 28, nat: 'Camarões', pos: 'GOL', ovr: 83 },
      { name: 'Altay Bayindir', age: 26, nat: 'Turquia', pos: 'GOL', ovr: 77 },
      { name: 'Lisandro Martínez', age: 26, nat: 'Argentina', pos: 'ZAG', ovr: 84, trait: 'Xerife' },
      { name: 'Matthijs de Ligt', age: 25, nat: 'Holanda', pos: 'ZAG', ovr: 84 },
      { name: 'Leny Yoro', age: 19, nat: 'França', pos: 'ZAG', ovr: 80, pot: 89, trait: 'Jovem Promessa' },
      { name: 'Diogo Dalot', age: 25, nat: 'Portugal', pos: 'LAT', ovr: 82 },
      { name: 'Noussair Mazraoui', age: 27, nat: 'Marrocos', pos: 'LAT', ovr: 81 },
      { name: 'Patrick Dorgu', age: 20, nat: 'Dinamarca', pos: 'LAT', ovr: 77, pot: 84 },
      { name: 'Manuel Ugarte', age: 23, nat: 'Uruguai', pos: 'VOL', ovr: 82, trait: 'Cão de Guarda' },
      { name: 'Kobbie Mainoo', age: 19, nat: 'Inglaterra', pos: 'VOL', ovr: 81, pot: 89, trait: 'Jovem Promessa' },
      { name: 'Bruno Fernandes', age: 30, nat: 'Portugal', pos: 'MEI', ovr: 87, trait: 'Maestro' },
      { name: 'Amad Diallo', age: 22, nat: 'Costa do Marfim', pos: 'MEI', ovr: 81, pot: 86 },
      { name: 'Casemiro', age: 32, nat: 'Brasil', pos: 'VOL', ovr: 81, trait: 'Líder' },
      { name: 'Alejandro Garnacho', age: 20, nat: 'Argentina', pos: 'ATA', ovr: 81, pot: 88, trait: 'Velocista' },
      { name: 'Rasmus Højlund', age: 21, nat: 'Dinamarca', pos: 'ATA', ovr: 81, pot: 87 },
      { name: 'Joshua Zirkzee', age: 23, nat: 'Holanda', pos: 'ATA', ovr: 79, pot: 84 },
      { name: 'Mason Mount', age: 25, nat: 'Inglaterra', pos: 'MEI', ovr: 79 },
    ],
  },
  {
    id: 'new',
    leagueId: 'PREMIER_LEAGUE',
    name: 'Newcastle',
    shortName: 'NEW',
    primaryColor: '#1E293B',
    secondaryColor: '#F8FAFC',
    stadiumName: "St. James' Park",
    stadiumCapacity: 52305,
    expectation: 'MEIO_TABELA',
    budget: 175_000_000,
    wageBudget: 20_000_000,
    cash: 225_000_000,
    formation: '4-3-3',
    squad: [
      { name: 'Nick Pope', age: 32, nat: 'Inglaterra', pos: 'GOL', ovr: 83, trait: 'Muralha' },
      { name: 'Martin Dúbravka', age: 35, nat: 'Eslováquia', pos: 'GOL', ovr: 78 },
      { name: 'Sven Botman', age: 24, nat: 'Holanda', pos: 'ZAG', ovr: 83, pot: 87 },
      { name: 'Fabian Schär', age: 32, nat: 'Suíça', pos: 'ZAG', ovr: 82 },
      { name: 'Dan Burn', age: 32, nat: 'Inglaterra', pos: 'ZAG', ovr: 80, trait: 'Jogo Aéreo' },
      { name: 'Tino Livramento', age: 22, nat: 'Inglaterra', pos: 'LAT', ovr: 80, pot: 86 },
      { name: 'Lewis Hall', age: 20, nat: 'Inglaterra', pos: 'LAT', ovr: 79, pot: 86 },
      { name: 'Kieran Trippier', age: 34, nat: 'Inglaterra', pos: 'LAT', ovr: 81, trait: 'Cruzador' },
      { name: 'Bruno Guimarães', age: 27, nat: 'Brasil', pos: 'VOL', ovr: 86, trait: 'Líder' },
      { name: 'Sandro Tonali', age: 24, nat: 'Itália', pos: 'VOL', ovr: 85, pot: 88, trait: 'Motorzinho' },
      { name: 'Joelinton', age: 28, nat: 'Brasil', pos: 'MEI', ovr: 83 },
      { name: 'Joe Willock', age: 25, nat: 'Inglaterra', pos: 'MEI', ovr: 79 },
      { name: 'Lewis Miley', age: 18, nat: 'Inglaterra', pos: 'MEI', ovr: 75, pot: 85 },
      { name: 'Anthony Gordon', age: 23, nat: 'Inglaterra', pos: 'ATA', ovr: 84, pot: 88, trait: 'Velocista' },
      { name: 'Alexander Isak', age: 25, nat: 'Suécia', pos: 'ATA', ovr: 88, pot: 91, trait: 'Artilheiro' },
      { name: 'Jacob Murphy', age: 29, nat: 'Inglaterra', pos: 'ATA', ovr: 78 },
      { name: 'Harvey Barnes', age: 27, nat: 'Inglaterra', pos: 'ATA', ovr: 80 },
    ],
  },

  // ================= LA LIGA (6) =================
  {
    id: 'rma',
    leagueId: 'LA_LIGA',
    name: 'Real Madrid',
    shortName: 'RMA',
    primaryColor: '#F8FAFC',
    secondaryColor: '#1E3A8A',
    stadiumName: 'Santiago Bernabéu',
    stadiumCapacity: 81044,
    expectation: 'TITULO',
    budget: 310_000_000,
    wageBudget: 40_000_000,
    cash: 420_000_000,
    formation: '4-3-3',
    squad: [
      { name: 'Thibaut Courtois', age: 32, nat: 'Bélgica', pos: 'GOL', ovr: 90, trait: 'Muralha' },
      { name: 'Andriy Lunin', age: 25, nat: 'Ucrânia', pos: 'GOL', ovr: 82 },
      { name: 'Antonio Rüdiger', age: 31, nat: 'Alemanha', pos: 'ZAG', ovr: 88, trait: 'Xerife' },
      { name: 'Éder Militão', age: 26, nat: 'Brasil', pos: 'ZAG', ovr: 86 },
      { name: 'Raúl Asencio', age: 21, nat: 'Espanha', pos: 'ZAG', ovr: 80, pot: 87 },
      { name: 'Dani Carvajal', age: 32, nat: 'Espanha', pos: 'LAT', ovr: 86, trait: 'Líder' },
      { name: 'Ferland Mendy', age: 29, nat: 'França', pos: 'LAT', ovr: 83 },
      { name: 'Fran García', age: 25, nat: 'Espanha', pos: 'LAT', ovr: 79 },
      { name: 'Federico Valverde', age: 26, nat: 'Uruguai', pos: 'VOL', ovr: 89, trait: 'Motorzinho' },
      { name: 'Aurélien Tchouaméni', age: 24, nat: 'França', pos: 'VOL', ovr: 85, pot: 88 },
      { name: 'Jude Bellingham', age: 21, nat: 'Inglaterra', pos: 'MEI', ovr: 91, pot: 94, trait: 'Decisivo' },
      { name: 'Eduardo Camavinga', age: 22, nat: 'França', pos: 'MEI', ovr: 85, pot: 89 },
      { name: 'Arda Güler', age: 19, nat: 'Turquia', pos: 'MEI', ovr: 81, pot: 90, trait: 'Jovem Promessa' },
      { name: 'Vinícius Júnior', age: 24, nat: 'Brasil', pos: 'ATA', ovr: 91, pot: 94, trait: 'Velocista' },
      { name: 'Kylian Mbappé', age: 26, nat: 'França', pos: 'ATA', ovr: 92, pot: 94, trait: 'Artilheiro' },
      { name: 'Rodrygo', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 86, pot: 90 },
      { name: 'Endrick', age: 18, nat: 'Brasil', pos: 'ATA', ovr: 79, pot: 91, trait: 'Jovem Promessa' },
    ],
  },
  {
    id: 'bar',
    leagueId: 'LA_LIGA',
    name: 'Barcelona',
    shortName: 'BAR',
    primaryColor: '#1D4ED8',
    secondaryColor: '#DC2626',
    stadiumName: 'Camp Nou',
    stadiumCapacity: 99354,
    expectation: 'TITULO',
    budget: 180_000_000,
    wageBudget: 29_000_000,
    cash: 240_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Marc-André ter Stegen', age: 32, nat: 'Alemanha', pos: 'GOL', ovr: 88, trait: 'Líbero' },
      { name: 'Wojciech Szczesny', age: 34, nat: 'Polônia', pos: 'GOL', ovr: 83 },
      { name: 'Ronald Araújo', age: 25, nat: 'Uruguai', pos: 'ZAG', ovr: 86, trait: 'Xerife' },
      { name: 'Pau Cubarsí', age: 17, nat: 'Espanha', pos: 'ZAG', ovr: 83, pot: 91, trait: 'Jovem Promessa' },
      { name: 'Iñigo Martínez', age: 33, nat: 'Espanha', pos: 'ZAG', ovr: 83 },
      { name: 'Jules Koundé', age: 26, nat: 'França', pos: 'LAT', ovr: 86 },
      { name: 'Alejandro Balde', age: 21, nat: 'Espanha', pos: 'LAT', ovr: 83, pot: 88, trait: 'Velocista' },
      { name: 'Héctor Fort', age: 18, nat: 'Espanha', pos: 'LAT', ovr: 76, pot: 85 },
      { name: 'Pedri', age: 22, nat: 'Espanha', pos: 'VOL', ovr: 88, pot: 92, trait: 'Maestro' },
      { name: 'Marc Casadó', age: 21, nat: 'Espanha', pos: 'VOL', ovr: 81, pot: 87 },
      { name: 'Dani Olmo', age: 26, nat: 'Espanha', pos: 'MEI', ovr: 85, trait: 'Visão de Jogo' },
      { name: 'Gavi', age: 20, nat: 'Espanha', pos: 'MEI', ovr: 84, pot: 90, trait: 'Motorzinho' },
      { name: 'Fermín López', age: 21, nat: 'Espanha', pos: 'MEI', ovr: 80, pot: 86 },
      { name: 'Lamine Yamal', age: 17, nat: 'Espanha', pos: 'ATA', ovr: 87, pot: 95, trait: 'Jovem Promessa' },
      { name: 'Robert Lewandowski', age: 36, nat: 'Polônia', pos: 'ATA', ovr: 88, trait: 'Artilheiro' },
      { name: 'Raphinha', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 88, trait: 'Decisivo' },
      { name: 'Ferran Torres', age: 24, nat: 'Espanha', pos: 'ATA', ovr: 81 },
    ],
  },
  {
    id: 'atm',
    leagueId: 'LA_LIGA',
    name: 'Atlético de Madrid',
    shortName: 'ATM',
    primaryColor: '#DC2626',
    secondaryColor: '#1E3A8A',
    stadiumName: 'Metropolitano',
    stadiumCapacity: 70460,
    expectation: 'CONTINENTAL',
    budget: 155_000_000,
    wageBudget: 22_000_000,
    cash: 195_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('atm', 82, [
      { name: 'Jan Oblak', age: 31, nat: 'Eslovênia', pos: 'GOL', ovr: 88, trait: 'Muralha' },
      { name: 'José María Giménez', age: 29, nat: 'Uruguai', pos: 'ZAG', ovr: 84, trait: 'Xerife' },
      { name: 'Robin Le Normand', age: 28, nat: 'Espanha', pos: 'ZAG', ovr: 83 },
      { name: 'Rodrigo De Paul', age: 30, nat: 'Argentina', pos: 'MEI', ovr: 84, trait: 'Motorzinho' },
      { name: 'Pablo Barrios', age: 21, nat: 'Espanha', pos: 'VOL', ovr: 81, pot: 88 },
      { name: 'Antoine Griezmann', age: 33, nat: 'França', pos: 'ATA', ovr: 86, trait: 'Maestro' },
      { name: 'Julián Álvarez', age: 24, nat: 'Argentina', pos: 'ATA', ovr: 86, pot: 90, trait: 'Decisivo' },
      { name: 'Alexander Sørloth', age: 29, nat: 'Noruega', pos: 'ATA', ovr: 83, trait: 'Artilheiro' },
    ], 'Espanha'),
  },
  {
    id: 'ath',
    leagueId: 'LA_LIGA',
    name: 'Athletic Bilbao',
    shortName: 'ATH',
    primaryColor: '#B91C1C',
    secondaryColor: '#FFFFFF',
    stadiumName: 'San Mamés',
    stadiumCapacity: 53289,
    expectation: 'CONTINENTAL',
    budget: 95_000_000,
    wageBudget: 13_500_000,
    cash: 120_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('ath', 79, [
      { name: 'Unai Simón', age: 27, nat: 'Espanha', pos: 'GOL', ovr: 84, trait: 'Pegador de Pênalti' },
      { name: 'Dani Vivian', age: 25, nat: 'Espanha', pos: 'ZAG', ovr: 82 },
      { name: 'Oihan Sancet', age: 24, nat: 'Espanha', pos: 'MEI', ovr: 82, pot: 86 },
      { name: 'Nico Williams', age: 22, nat: 'Espanha', pos: 'ATA', ovr: 85, pot: 90, trait: 'Velocista' },
      { name: 'Iñaki Williams', age: 30, nat: 'Gana', pos: 'ATA', ovr: 82, trait: 'Velocista' },
    ], 'Espanha'),
  },
  {
    id: 'rso',
    leagueId: 'LA_LIGA',
    name: 'Real Sociedad',
    shortName: 'RSO',
    primaryColor: '#0284C7',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Reale Arena',
    stadiumCapacity: 39313,
    expectation: 'MEIO_TABELA',
    budget: 88_000_000,
    wageBudget: 12_000_000,
    cash: 110_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('rso', 78, [
      { name: 'Álex Remiro', age: 29, nat: 'Espanha', pos: 'GOL', ovr: 82 },
      { name: 'Martín Zubimendi', age: 25, nat: 'Espanha', pos: 'VOL', ovr: 85, pot: 88, trait: 'Maestro' },
      { name: 'Takefusa Kubo', age: 23, nat: 'Japão', pos: 'MEI', ovr: 83, pot: 87, trait: 'Velocista' },
      { name: 'Mikel Oyarzabal', age: 27, nat: 'Espanha', pos: 'ATA', ovr: 82, trait: 'Líder' },
    ], 'Espanha'),
  },
  {
    id: 'vil',
    leagueId: 'LA_LIGA',
    name: 'Villarreal',
    shortName: 'VIL',
    primaryColor: '#EAB308',
    secondaryColor: '#1E3A8A',
    stadiumName: 'La Cerámica',
    stadiumCapacity: 23008,
    expectation: 'MEIO_TABELA',
    budget: 78_000_000,
    wageBudget: 10_500_000,
    cash: 98_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('vil', 78, [
      { name: 'Álex Baena', age: 23, nat: 'Espanha', pos: 'MEI', ovr: 83, pot: 88, trait: 'Maestro' },
      { name: 'Gerard Moreno', age: 32, nat: 'Espanha', pos: 'ATA', ovr: 82, trait: 'Artilheiro' },
      { name: 'Ayoze Pérez', age: 31, nat: 'Espanha', pos: 'ATA', ovr: 80 },
    ], 'Espanha'),
  },

  // ================= SERIE A ITÁLIA (6) =================
  {
    id: 'int-mil',
    leagueId: 'SERIE_A_IT',
    name: 'Inter de Milão',
    shortName: 'INT',
    primaryColor: '#1D4ED8',
    secondaryColor: '#0F172A',
    stadiumName: 'San Siro',
    stadiumCapacity: 75817,
    expectation: 'TITULO',
    budget: 165_000_000,
    wageBudget: 24_000_000,
    cash: 205_000_000,
    formation: '3-5-2',
    squad: [
      { name: 'Yann Sommer', age: 36, nat: 'Suíça', pos: 'GOL', ovr: 86, trait: 'Muralha' },
      { name: 'Josep Martínez', age: 26, nat: 'Espanha', pos: 'GOL', ovr: 78 },
      { name: 'Alessandro Bastoni', age: 25, nat: 'Itália', pos: 'ZAG', ovr: 88, trait: 'Passe Longo' },
      { name: 'Benjamin Pavard', age: 28, nat: 'França', pos: 'ZAG', ovr: 84 },
      { name: 'Stefan de Vrij', age: 32, nat: 'Holanda', pos: 'ZAG', ovr: 83 },
      { name: 'Denzel Dumfries', age: 28, nat: 'Holanda', pos: 'LAT', ovr: 84, trait: 'Ala Ofensivo' },
      { name: 'Federico Dimarco', age: 27, nat: 'Itália', pos: 'LAT', ovr: 86, trait: 'Cruzador' },
      { name: 'Carlos Augusto', age: 25, nat: 'Brasil', pos: 'LAT', ovr: 80 },
      { name: 'Hakan Çalhanoglu', age: 30, nat: 'Turquia', pos: 'VOL', ovr: 87, trait: 'Maestro' },
      { name: 'Nicolò Barella', age: 27, nat: 'Itália', pos: 'MEI', ovr: 88, trait: 'Motorzinho' },
      { name: 'Henrikh Mkhitaryan', age: 35, nat: 'Armênia', pos: 'MEI', ovr: 82 },
      { name: 'Davide Frattesi', age: 25, nat: 'Itália', pos: 'MEI', ovr: 82 },
      { name: 'Piotr Zielinski', age: 30, nat: 'Polônia', pos: 'MEI', ovr: 82 },
      { name: 'Lautaro Martínez', age: 27, nat: 'Argentina', pos: 'ATA', ovr: 89, trait: 'Artilheiro' },
      { name: 'Marcus Thuram', age: 27, nat: 'França', pos: 'ATA', ovr: 86, trait: 'Velocista' },
      { name: 'Mehdi Taremi', age: 32, nat: 'Irã', pos: 'ATA', ovr: 80 },
      { name: 'Joaquín Correa', age: 30, nat: 'Argentina', pos: 'ATA', ovr: 77 },
    ],
  },
  {
    id: 'mil',
    leagueId: 'SERIE_A_IT',
    name: 'AC Milan',
    shortName: 'MIL',
    primaryColor: '#DC2626',
    secondaryColor: '#0F172A',
    stadiumName: 'San Siro',
    stadiumCapacity: 75817,
    expectation: 'CONTINENTAL',
    budget: 145_000_000,
    wageBudget: 19_000_000,
    cash: 175_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('mil', 81, [
      { name: 'Mike Maignan', age: 29, nat: 'França', pos: 'GOL', ovr: 87, trait: 'Muralha' },
      { name: 'Theo Hernández', age: 27, nat: 'França', pos: 'LAT', ovr: 86, trait: 'Ala Ofensivo' },
      { name: 'Fikayo Tomori', age: 26, nat: 'Inglaterra', pos: 'ZAG', ovr: 82 },
      { name: 'Tijjani Reijnders', age: 26, nat: 'Holanda', pos: 'MEI', ovr: 84, pot: 87, trait: 'Motorzinho' },
      { name: 'Christian Pulisic', age: 26, nat: 'EUA', pos: 'MEI', ovr: 84, trait: 'Decisivo' },
      { name: 'Rafael Leão', age: 25, nat: 'Portugal', pos: 'ATA', ovr: 86, pot: 89, trait: 'Velocista' },
      { name: 'Santiago Giménez', age: 23, nat: 'México', pos: 'ATA', ovr: 82, pot: 87, trait: 'Artilheiro' },
    ], 'Itália'),
  },
  {
    id: 'juv',
    leagueId: 'SERIE_A_IT',
    name: 'Juventus',
    shortName: 'JUV',
    primaryColor: '#0F172A',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Allianz Stadium',
    stadiumCapacity: 41507,
    expectation: 'CONTINENTAL',
    budget: 155_000_000,
    wageBudget: 21_000_000,
    cash: 190_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('juv', 81, [
      { name: 'Michele Di Gregorio', age: 27, nat: 'Itália', pos: 'GOL', ovr: 82 },
      { name: 'Bremer', age: 27, nat: 'Brasil', pos: 'ZAG', ovr: 86, trait: 'Xerife' },
      { name: 'Andrea Cambiaso', age: 24, nat: 'Itália', pos: 'LAT', ovr: 83, pot: 87 },
      { name: 'Teun Koopmeiners', age: 26, nat: 'Holanda', pos: 'MEI', ovr: 83 },
      { name: 'Kenan Yildiz', age: 19, nat: 'Turquia', pos: 'MEI', ovr: 80, pot: 89, trait: 'Jovem Promessa' },
      { name: 'Dusan Vlahovic', age: 24, nat: 'Sérvia', pos: 'ATA', ovr: 84, pot: 87, trait: 'Artilheiro' },
    ], 'Itália'),
  },
  {
    id: 'nap',
    leagueId: 'SERIE_A_IT',
    name: 'Napoli',
    shortName: 'NAP',
    primaryColor: '#0284C7',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Diego Armando Maradona',
    stadiumCapacity: 54726,
    expectation: 'TITULO',
    budget: 140_000_000,
    wageBudget: 17_500_000,
    cash: 170_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('nap', 80, [
      { name: 'Alex Meret', age: 27, nat: 'Itália', pos: 'GOL', ovr: 81 },
      { name: 'Alessandro Buongiorno', age: 25, nat: 'Itália', pos: 'ZAG', ovr: 84, pot: 87, trait: 'Xerife' },
      { name: 'Giovanni Di Lorenzo', age: 31, nat: 'Itália', pos: 'LAT', ovr: 82, trait: 'Líder' },
      { name: 'Scott McTominay', age: 28, nat: 'Escócia', pos: 'MEI', ovr: 83, trait: 'Motorzinho' },
      { name: 'Stanislav Lobotka', age: 30, nat: 'Eslováquia', pos: 'VOL', ovr: 83 },
      { name: 'David Neres', age: 27, nat: 'Brasil', pos: 'ATA', ovr: 81, trait: 'Velocista' },
      { name: 'Romelu Lukaku', age: 31, nat: 'Bélgica', pos: 'ATA', ovr: 83, trait: 'Artilheiro' },
    ], 'Itália'),
  },
  {
    id: 'ata',
    leagueId: 'SERIE_A_IT',
    name: 'Atalanta',
    shortName: 'ATA',
    primaryColor: '#1E3A8A',
    secondaryColor: '#0F172A',
    stadiumName: 'Gewiss Stadium',
    stadiumCapacity: 24950,
    expectation: 'CONTINENTAL',
    budget: 110_000_000,
    wageBudget: 13_000_000,
    cash: 140_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('ata', 80, [
      { name: 'Marco Carnesecchi', age: 24, nat: 'Itália', pos: 'GOL', ovr: 82, pot: 87 },
      { name: 'Éderson', age: 25, nat: 'Brasil', pos: 'VOL', ovr: 84, pot: 87, trait: 'Motorzinho' },
      { name: 'Charles De Ketelaere', age: 23, nat: 'Bélgica', pos: 'MEI', ovr: 82, pot: 87 },
      { name: 'Ademola Lookman', age: 27, nat: 'Nigéria', pos: 'ATA', ovr: 85, trait: 'Decisivo' },
      { name: 'Mateo Retegui', age: 25, nat: 'Itália', pos: 'ATA', ovr: 82, trait: 'Artilheiro' },
    ], 'Itália'),
  },
  {
    id: 'rom',
    leagueId: 'SERIE_A_IT',
    name: 'AS Roma',
    shortName: 'ROM',
    primaryColor: '#991B1B',
    secondaryColor: '#F59E0B',
    stadiumName: 'Stadio Olimpico',
    stadiumCapacity: 70634,
    expectation: 'MEIO_TABELA',
    budget: 95_000_000,
    wageBudget: 14_000_000,
    cash: 118_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('rom', 79, [
      { name: 'Mile Svilar', age: 25, nat: 'Sérvia', pos: 'GOL', ovr: 82, pot: 86 },
      { name: 'Gianluca Mancini', age: 28, nat: 'Itália', pos: 'ZAG', ovr: 82 },
      { name: 'Paulo Dybala', age: 31, nat: 'Argentina', pos: 'MEI', ovr: 85, trait: 'Maestro' },
      { name: 'Artem Dovbyk', age: 27, nat: 'Ucrânia', pos: 'ATA', ovr: 82, trait: 'Artilheiro' },
    ], 'Itália'),
  },

  // ================= BUNDESLIGA (6) =================
  {
    id: 'bay',
    leagueId: 'BUNDESLIGA',
    name: 'Bayern de Munique',
    shortName: 'BAY',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Allianz Arena',
    stadiumCapacity: 75024,
    expectation: 'TITULO',
    budget: 245_000_000,
    wageBudget: 34_000_000,
    cash: 320_000_000,
    formation: '4-2-3-1',
    squad: [
      { name: 'Manuel Neuer', age: 38, nat: 'Alemanha', pos: 'GOL', ovr: 86, trait: 'Líbero' },
      { name: 'Jonas Urbig', age: 21, nat: 'Alemanha', pos: 'GOL', ovr: 76, pot: 84 },
      { name: 'Dayot Upamecano', age: 26, nat: 'França', pos: 'ZAG', ovr: 85 },
      { name: 'Min-Jae Kim', age: 28, nat: 'Coreia do Sul', pos: 'ZAG', ovr: 84, trait: 'Xerife' },
      { name: 'Hiroki Ito', age: 25, nat: 'Japão', pos: 'ZAG', ovr: 80 },
      { name: 'Alphonso Davies', age: 24, nat: 'Canadá', pos: 'LAT', ovr: 85, trait: 'Velocista' },
      { name: 'Konrad Laimer', age: 27, nat: 'Áustria', pos: 'LAT', ovr: 82 },
      { name: 'Josip Stanisic', age: 24, nat: 'Croácia', pos: 'LAT', ovr: 80 },
      { name: 'Joshua Kimmich', age: 29, nat: 'Alemanha', pos: 'VOL', ovr: 88, trait: 'Líder' },
      { name: 'Aleksandar Pavlovic', age: 20, nat: 'Alemanha', pos: 'VOL', ovr: 81, pot: 88 },
      { name: 'Jamal Musiala', age: 21, nat: 'Alemanha', pos: 'MEI', ovr: 89, pot: 93, trait: 'Maestro' },
      { name: 'Michael Olise', age: 23, nat: 'França', pos: 'MEI', ovr: 85, pot: 89 },
      { name: 'Leon Goretzka', age: 29, nat: 'Alemanha', pos: 'MEI', ovr: 82 },
      { name: 'Leroy Sané', age: 28, nat: 'Alemanha', pos: 'ATA', ovr: 84, trait: 'Velocista' },
      { name: 'Harry Kane', age: 31, nat: 'Inglaterra', pos: 'ATA', ovr: 90, trait: 'Artilheiro' },
      { name: 'Kingsley Coman', age: 28, nat: 'França', pos: 'ATA', ovr: 83 },
      { name: 'Serge Gnabry', age: 29, nat: 'Alemanha', pos: 'ATA', ovr: 82 },
    ],
  },
  {
    id: 'b04',
    leagueId: 'BUNDESLIGA',
    name: 'Bayer Leverkusen',
    shortName: 'B04',
    primaryColor: '#B91C1C',
    secondaryColor: '#0F172A',
    stadiumName: 'BayArena',
    stadiumCapacity: 30210,
    expectation: 'TITULO',
    budget: 145_000_000,
    wageBudget: 18_500_000,
    cash: 185_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('b04', 82, [
      { name: 'Lukás Hrádecky', age: 35, nat: 'Finlândia', pos: 'GOL', ovr: 82 },
      { name: 'Jonathan Tah', age: 28, nat: 'Alemanha', pos: 'ZAG', ovr: 86, trait: 'Xerife' },
      { name: 'Piero Hincapié', age: 22, nat: 'Equador', pos: 'ZAG', ovr: 83, pot: 88 },
      { name: 'Jeremie Frimpong', age: 24, nat: 'Holanda', pos: 'LAT', ovr: 85, pot: 88, trait: 'Ala Ofensivo' },
      { name: 'Álex Grimaldo', age: 29, nat: 'Espanha', pos: 'LAT', ovr: 85, trait: 'Cruzador' },
      { name: 'Granit Xhaka', age: 32, nat: 'Suíça', pos: 'VOL', ovr: 85, trait: 'Líder' },
      { name: 'Florian Wirtz', age: 21, nat: 'Alemanha', pos: 'MEI', ovr: 88, pot: 93, trait: 'Maestro' },
      { name: 'Patrik Schick', age: 28, nat: 'Rep. Tcheca', pos: 'ATA', ovr: 83, trait: 'Artilheiro' },
    ], 'Alemanha'),
  },
  {
    id: 'bvb',
    leagueId: 'BUNDESLIGA',
    name: 'Borussia Dortmund',
    shortName: 'BVB',
    primaryColor: '#EAB308',
    secondaryColor: '#111827',
    stadiumName: 'Signal Iduna Park',
    stadiumCapacity: 81365,
    expectation: 'CONTINENTAL',
    budget: 135_000_000,
    wageBudget: 18_000_000,
    cash: 175_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('bvb', 80, [
      { name: 'Gregor Kobel', age: 27, nat: 'Suíça', pos: 'GOL', ovr: 86, trait: 'Muralha' },
      { name: 'Nico Schlotterbeck', age: 25, nat: 'Alemanha', pos: 'ZAG', ovr: 84, pot: 88 },
      { name: 'Julian Brandt', age: 28, nat: 'Alemanha', pos: 'MEI', ovr: 83, trait: 'Maestro' },
      { name: 'Karim Adeyemi', age: 22, nat: 'Alemanha', pos: 'ATA', ovr: 81, pot: 86, trait: 'Velocista' },
      { name: 'Serhou Guirassy', age: 28, nat: 'Guiné', pos: 'ATA', ovr: 85, trait: 'Artilheiro' },
    ], 'Alemanha'),
  },
  {
    id: 'rbl',
    leagueId: 'BUNDESLIGA',
    name: 'RB Leipzig',
    shortName: 'RBL',
    primaryColor: '#FFFFFF',
    secondaryColor: '#DC2626',
    stadiumName: 'Red Bull Arena',
    stadiumCapacity: 47069,
    expectation: 'CONTINENTAL',
    budget: 130_000_000,
    wageBudget: 16_000_000,
    cash: 165_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('rbl', 80, [
      { name: 'Péter Gulácsi', age: 34, nat: 'Hungria', pos: 'GOL', ovr: 82 },
      { name: 'Castello Lukeba', age: 22, nat: 'França', pos: 'ZAG', ovr: 82, pot: 88 },
      { name: 'Xavi Simons', age: 21, nat: 'Holanda', pos: 'MEI', ovr: 85, pot: 91, trait: 'Maestro' },
      { name: 'Loïs Openda', age: 24, nat: 'Bélgica', pos: 'ATA', ovr: 84, pot: 88, trait: 'Velocista' },
      { name: 'Benjamin Šeško', age: 21, nat: 'Eslovênia', pos: 'ATA', ovr: 83, pot: 89, trait: 'Artilheiro' },
    ], 'Alemanha'),
  },
  {
    id: 'vfb',
    leagueId: 'BUNDESLIGA',
    name: 'Stuttgart',
    shortName: 'VFB',
    primaryColor: '#F8FAFC',
    secondaryColor: '#DC2626',
    stadiumName: 'MHPArena',
    stadiumCapacity: 60058,
    expectation: 'MEIO_TABELA',
    budget: 82_000_000,
    wageBudget: 10_500_000,
    cash: 105_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('vfb', 78, [
      { name: 'Alexander Nübel', age: 28, nat: 'Alemanha', pos: 'GOL', ovr: 81 },
      { name: 'Angelo Stiller', age: 23, nat: 'Alemanha', pos: 'VOL', ovr: 82, pot: 87, trait: 'Maestro' },
      { name: 'Enzo Millot', age: 22, nat: 'França', pos: 'MEI', ovr: 80, pot: 86 },
      { name: 'Deniz Undav', age: 28, nat: 'Alemanha', pos: 'ATA', ovr: 81, trait: 'Artilheiro' },
    ], 'Alemanha'),
  },
  {
    id: 'sge',
    leagueId: 'BUNDESLIGA',
    name: 'Eintracht Frankfurt',
    shortName: 'SGE',
    primaryColor: '#111827',
    secondaryColor: '#DC2626',
    stadiumName: 'Deutsche Bank Park',
    stadiumCapacity: 58000,
    expectation: 'MEIO_TABELA',
    budget: 88_000_000,
    wageBudget: 11_000_000,
    cash: 115_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('sge', 78, [
      { name: 'Kevin Trapp', age: 34, nat: 'Alemanha', pos: 'GOL', ovr: 81 },
      { name: 'Hugo Larsson', age: 20, nat: 'Suécia', pos: 'VOL', ovr: 79, pot: 87, trait: 'Jovem Promessa' },
      { name: 'Hugo Ekitiké', age: 22, nat: 'França', pos: 'ATA', ovr: 82, pot: 88, trait: 'Artilheiro' },
    ], 'Alemanha'),
  },

  // ================= LIGA ARGENTINA (6) =================
  {
    id: 'riv',
    leagueId: 'LIGA_ARGENTINA',
    name: 'River Plate',
    shortName: 'RIV',
    primaryColor: '#FFFFFF',
    secondaryColor: '#DC2626',
    stadiumName: 'Mâs Monumental',
    stadiumCapacity: 84567,
    expectation: 'TITULO',
    budget: 75_000_000,
    wageBudget: 9_500_000,
    cash: 95_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('riv', 77, [
      { name: 'Franco Armani', age: 38, nat: 'Argentina', pos: 'GOL', ovr: 79, trait: 'Muralha' },
      { name: 'Germán Pezzella', age: 33, nat: 'Argentina', pos: 'ZAG', ovr: 80, trait: 'Líder' },
      { name: 'Marcos Acuña', age: 33, nat: 'Argentina', pos: 'LAT', ovr: 80, trait: 'Cruzador' },
      { name: 'Gonzalo Montiel', age: 27, nat: 'Argentina', pos: 'LAT', ovr: 80 },
      { name: 'Franco Mastantuono', age: 17, nat: 'Argentina', pos: 'MEI', ovr: 78, pot: 91, trait: 'Jovem Promessa' },
      { name: 'Miguel Borja', age: 31, nat: 'Colômbia', pos: 'ATA', ovr: 79, trait: 'Artilheiro' },
      { name: 'Sebastián Driussi', age: 28, nat: 'Argentina', pos: 'ATA', ovr: 79 },
    ], 'Argentina'),
  },
  {
    id: 'boc',
    leagueId: 'LIGA_ARGENTINA',
    name: 'Boca Juniors',
    shortName: 'BOC',
    primaryColor: '#1E3A8A',
    secondaryColor: '#FACC15',
    stadiumName: 'La Bombonera',
    stadiumCapacity: 54000,
    expectation: 'TITULO',
    budget: 72_000_000,
    wageBudget: 9_200_000,
    cash: 90_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('boc', 76, [
      { name: 'Agustín Marchesín', age: 36, nat: 'Argentina', pos: 'GOL', ovr: 78 },
      { name: 'Marcos Rojo', age: 34, nat: 'Argentina', pos: 'ZAG', ovr: 78, trait: 'Xerife' },
      { name: 'Luis Advíncula', age: 34, nat: 'Peru', pos: 'LAT', ovr: 78, trait: 'Velocista' },
      { name: 'Ander Herrera', age: 35, nat: 'Espanha', pos: 'VOL', ovr: 79, trait: 'Maestro' },
      { name: 'Carlos Palacios', age: 24, nat: 'Chile', pos: 'MEI', ovr: 78, pot: 83 },
      { name: 'Edinson Cavani', age: 37, nat: 'Uruguai', pos: 'ATA', ovr: 80, trait: 'Artilheiro' },
      { name: 'Miguel Merentiel', age: 28, nat: 'Uruguai', pos: 'ATA', ovr: 78, trait: 'Decisivo' },
    ], 'Argentina'),
  },
  {
    id: 'rac',
    leagueId: 'LIGA_ARGENTINA',
    name: 'Racing Club',
    shortName: 'RAC',
    primaryColor: '#38BDF8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'El Cilindro',
    stadiumCapacity: 55880,
    expectation: 'CONTINENTAL',
    budget: 52_000_000,
    wageBudget: 6_800_000,
    cash: 66_000_000,
    formation: '3-5-2',
    squad: makeGenericSquad('rac', 75, [
      { name: 'Gabriel Arias', age: 37, nat: 'Chile', pos: 'GOL', ovr: 77 },
      { name: 'Marco Di Cesare', age: 22, nat: 'Argentina', pos: 'ZAG', ovr: 77, pot: 84 },
      { name: 'Juan Nardoni', age: 22, nat: 'Argentina', pos: 'VOL', ovr: 78, pot: 84, trait: 'Motorzinho' },
      { name: 'Adrián Martínez', age: 32, nat: 'Argentina', pos: 'ATA', ovr: 79, trait: 'Artilheiro' },
    ], 'Argentina'),
  },
  {
    id: 'ind',
    leagueId: 'LIGA_ARGENTINA',
    name: 'Independiente',
    shortName: 'IND',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Libertadores de América',
    stadiumCapacity: 48069,
    expectation: 'MEIO_TABELA',
    budget: 38_000_000,
    wageBudget: 5_200_000,
    cash: 48_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('ind', 74, [
      { name: 'Rodrigo Rey', age: 33, nat: 'Argentina', pos: 'GOL', ovr: 77 },
      { name: 'Kevin Lomónaco', age: 22, nat: 'Argentina', pos: 'ZAG', ovr: 77, pot: 84 },
      { name: 'Felipe Loyola', age: 24, nat: 'Chile', pos: 'VOL', ovr: 76, pot: 82 },
      { name: 'Gabriel Ávalos', age: 34, nat: 'Paraguai', pos: 'ATA', ovr: 76 },
    ], 'Argentina'),
  },
  {
    id: 'vel',
    leagueId: 'LIGA_ARGENTINA',
    name: 'Vélez Sarsfield',
    shortName: 'VEL',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'José Amalfitani',
    stadiumCapacity: 49540,
    expectation: 'CONTINENTAL',
    budget: 40_000_000,
    wageBudget: 5_400_000,
    cash: 52_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('vel', 74, [
      { name: 'Tomás Marchiori', age: 29, nat: 'Argentina', pos: 'GOL', ovr: 76 },
      { name: 'Valentín Gómez', age: 21, nat: 'Argentina', pos: 'ZAG', ovr: 78, pot: 86, trait: 'Jovem Promessa' },
      { name: 'Maher Carrizo', age: 18, nat: 'Argentina', pos: 'ATA', ovr: 74, pot: 85 },
      { name: 'Braian Romero', age: 33, nat: 'Argentina', pos: 'ATA', ovr: 76 },
    ], 'Argentina'),
  },
  {
    id: 'edlp',
    leagueId: 'LIGA_ARGENTINA',
    name: 'Estudiantes LP',
    shortName: 'EST',
    primaryColor: '#B91C1C',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Estadio UNO',
    stadiumCapacity: 32530,
    expectation: 'MEIO_TABELA',
    budget: 42_000_000,
    wageBudget: 5_600_000,
    cash: 55_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('edlp', 74, [
      { name: 'Matías Mansilla', age: 28, nat: 'Argentina', pos: 'GOL', ovr: 76 },
      { name: 'Santiago Ascacíbar', age: 27, nat: 'Argentina', pos: 'VOL', ovr: 78, trait: 'Cão de Guarda' },
      { name: 'Cristian Medina', age: 22, nat: 'Argentina', pos: 'MEI', ovr: 78, pot: 85 },
      { name: 'Guido Carrillo', age: 33, nat: 'Argentina', pos: 'ATA', ovr: 76 },
    ], 'Argentina'),
  },

  // ================= CONMEBOL SUL-AMERICANA (6) =================
  {
    id: 'pen',
    leagueId: 'CONMEBOL_LIGA',
    name: 'Peñarol',
    shortName: 'PEN',
    primaryColor: '#FACC15',
    secondaryColor: '#111827',
    stadiumName: 'Campeón del Siglo',
    stadiumCapacity: 40700,
    expectation: 'TITULO',
    budget: 35_000_000,
    wageBudget: 4_500_000,
    cash: 45_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('pen', 73, [
      { name: 'Guillermo de Amores', age: 30, nat: 'Uruguai', pos: 'GOL', ovr: 75 },
      { name: 'Guzmán Rodríguez', age: 24, nat: 'Uruguai', pos: 'ZAG', ovr: 75, pot: 81 },
      { name: 'Leo Fernández', age: 26, nat: 'Uruguai', pos: 'MEI', ovr: 79, trait: 'Maestro' },
      { name: 'Maximiliano Silvera', age: 27, nat: 'Uruguai', pos: 'ATA', ovr: 76, trait: 'Artilheiro' },
    ], 'Uruguai'),
  },
  {
    id: 'nac',
    leagueId: 'CONMEBOL_LIGA',
    name: 'Nacional (URU)',
    shortName: 'NAC',
    primaryColor: '#FFFFFF',
    secondaryColor: '#1D4ED8',
    stadiumName: 'Gran Parque Central',
    stadiumCapacity: 34000,
    expectation: 'TITULO',
    budget: 34_000_000,
    wageBudget: 4_400_000,
    cash: 44_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('nac', 73, [
      { name: 'Luis Mejía', age: 33, nat: 'Panamá', pos: 'GOL', ovr: 75 },
      { name: 'Sebastián Coates', age: 34, nat: 'Uruguai', pos: 'ZAG', ovr: 78, trait: 'Líder' },
      { name: 'Nicolás López', age: 31, nat: 'Uruguai', pos: 'ATA', ovr: 77, trait: 'Decisivo' },
      { name: 'Eduardo Vargas', age: 35, nat: 'Chile', pos: 'ATA', ovr: 76 },
    ], 'Uruguai'),
  },
  {
    id: 'col-chi',
    leagueId: 'CONMEBOL_LIGA',
    name: 'Colo-Colo',
    shortName: 'COL',
    primaryColor: '#F8FAFC',
    secondaryColor: '#111827',
    stadiumName: 'Monumental David Arellano',
    stadiumCapacity: 47347,
    expectation: 'CONTINENTAL',
    budget: 32_000_000,
    wageBudget: 4_200_000,
    cash: 42_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('colc', 73, [
      { name: 'Brayan Cortés', age: 29, nat: 'Chile', pos: 'GOL', ovr: 76 },
      { name: 'Arturo Vidal', age: 37, nat: 'Chile', pos: 'VOL', ovr: 78, trait: 'Líder' },
      { name: 'Claudio Aquino', age: 33, nat: 'Argentina', pos: 'MEI', ovr: 77, trait: 'Maestro' },
      { name: 'Javier Correa', age: 32, nat: 'Argentina', pos: 'ATA', ovr: 76 },
    ], 'Chile'),
  },
  {
    id: 'atn',
    leagueId: 'CONMEBOL_LIGA',
    name: 'Atlético Nacional',
    shortName: 'ATN',
    primaryColor: '#16A34A',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Atanasio Girardot',
    stadiumCapacity: 40943,
    expectation: 'CONTINENTAL',
    budget: 33_000_000,
    wageBudget: 4_300_000,
    cash: 43_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('atn', 73, [
      { name: 'David Ospina', age: 36, nat: 'Colômbia', pos: 'GOL', ovr: 77, trait: 'Muralha' },
      { name: 'Edwin Cardona', age: 32, nat: 'Colômbia', pos: 'MEI', ovr: 76, trait: 'Maestro' },
      { name: 'Marino Hinestroza', age: 22, nat: 'Colômbia', pos: 'ATA', ovr: 76, pot: 84, trait: 'Velocista' },
      { name: 'Alfredo Morelos', age: 28, nat: 'Colômbia', pos: 'ATA', ovr: 76 },
    ], 'Colômbia'),
  },
  {
    id: 'oli',
    leagueId: 'CONMEBOL_LIGA',
    name: 'Olimpia',
    shortName: 'OLI',
    primaryColor: '#FFFFFF',
    secondaryColor: '#0F172A',
    stadiumName: 'Defensores del Chaco',
    stadiumCapacity: 42354,
    expectation: 'MEIO_TABELA',
    budget: 26_000_000,
    wageBudget: 3_500_000,
    cash: 34_000_000,
    formation: '4-4-2',
    squad: makeGenericSquad('oli', 72, [
      { name: 'Gastón Olveira', age: 31, nat: 'Uruguai', pos: 'GOL', ovr: 76 },
      { name: 'Richard Ortiz', age: 34, nat: 'Paraguai', pos: 'VOL', ovr: 74, trait: 'Líder' },
      { name: 'Derlis González', age: 30, nat: 'Paraguai', pos: 'ATA', ovr: 75 },
    ], 'Paraguai'),
  },
  {
    id: 'ldu',
    leagueId: 'CONMEBOL_LIGA',
    name: 'LDU Quito',
    shortName: 'LDU',
    primaryColor: '#F8FAFC',
    secondaryColor: '#DC2626',
    stadiumName: 'Rodrigo Paz Delgado',
    stadiumCapacity: 41575,
    expectation: 'MEIO_TABELA',
    budget: 28_000_000,
    wageBudget: 3_600_000,
    cash: 36_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('ldu', 72, [
      { name: 'Alexander Domínguez', age: 37, nat: 'Equador', pos: 'GOL', ovr: 76 },
      { name: 'Ricardo Adé', age: 34, nat: 'Haiti', pos: 'ZAG', ovr: 76 },
      { name: 'Álex Arce', age: 29, nat: 'Paraguai', pos: 'ATA', ovr: 77, trait: 'Artilheiro' },
    ], 'Equador'),
  },

  // ================= LIGUE 1 FRANÇA (4) =================
  {
    id: 'psg',
    leagueId: 'LIGUE_1',
    name: 'Paris Saint-Germain',
    shortName: 'PSG',
    primaryColor: '#1E3A8A',
    secondaryColor: '#DC2626',
    stadiumName: 'Parc des Princes',
    stadiumCapacity: 47929,
    expectation: 'TITULO',
    budget: 290_000_000,
    wageBudget: 36_000_000,
    cash: 375_000_000,
    formation: '4-3-3',
    squad: [
      { name: 'Gianluigi Donnarumma', age: 25, nat: 'Itália', pos: 'GOL', ovr: 88, trait: 'Muralha' },
      { name: 'Matvey Safonov', age: 25, nat: 'Rússia', pos: 'GOL', ovr: 79 },
      { name: 'Marquinhos', age: 30, nat: 'Brasil', pos: 'ZAG', ovr: 87, trait: 'Líder' },
      { name: 'Willian Pacho', age: 23, nat: 'Equador', pos: 'ZAG', ovr: 83, pot: 87 },
      { name: 'Lucas Beraldo', age: 21, nat: 'Brasil', pos: 'ZAG', ovr: 79, pot: 86 },
      { name: 'Achraf Hakimi', age: 26, nat: 'Marrocos', pos: 'LAT', ovr: 87, trait: 'Ala Ofensivo' },
      { name: 'Nuno Mendes', age: 22, nat: 'Portugal', pos: 'LAT', ovr: 85, pot: 89, trait: 'Velocista' },
      { name: 'Lucas Hernández', age: 28, nat: 'França', pos: 'LAT', ovr: 83 },
      { name: 'Vitinha', age: 24, nat: 'Portugal', pos: 'VOL', ovr: 87, pot: 90, trait: 'Maestro' },
      { name: 'João Neves', age: 20, nat: 'Portugal', pos: 'VOL', ovr: 84, pot: 90, trait: 'Motorzinho' },
      { name: 'Fabián Ruiz', age: 28, nat: 'Espanha', pos: 'MEI', ovr: 84 },
      { name: 'Warren Zaïre-Emery', age: 18, nat: 'França', pos: 'MEI', ovr: 82, pot: 90, trait: 'Jovem Promessa' },
      { name: 'Kang-In Lee', age: 23, nat: 'Coreia do Sul', pos: 'MEI', ovr: 81 },
      { name: 'Ousmane Dembélé', age: 27, nat: 'França', pos: 'ATA', ovr: 88, trait: 'Decisivo' },
      { name: 'Bradley Barcola', age: 22, nat: 'França', pos: 'ATA', ovr: 84, pot: 89, trait: 'Velocista' },
      { name: 'Khvicha Kvaratskhelia', age: 23, nat: 'Geórgia', pos: 'ATA', ovr: 87, pot: 90 },
      { name: 'Gonçalo Ramos', age: 23, nat: 'Portugal', pos: 'ATA', ovr: 81, pot: 85 },
    ],
  },
  {
    id: 'om',
    leagueId: 'LIGUE_1',
    name: 'Olympique de Marseille',
    shortName: 'OLM',
    primaryColor: '#38BDF8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Orange Vélodrome',
    stadiumCapacity: 67394,
    expectation: 'CONTINENTAL',
    budget: 115_000_000,
    wageBudget: 14_500_000,
    cash: 145_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('om', 79, [
      { name: 'Gerónimo Rulli', age: 32, nat: 'Argentina', pos: 'GOL', ovr: 81 },
      { name: 'Leonardo Balerdi', age: 25, nat: 'Argentina', pos: 'ZAG', ovr: 81, trait: 'Líder' },
      { name: 'Adrien Rabiot', age: 29, nat: 'França', pos: 'MEI', ovr: 83, trait: 'Motorzinho' },
      { name: 'Mason Greenwood', age: 23, nat: 'Inglaterra', pos: 'ATA', ovr: 82, pot: 86, trait: 'Artilheiro' },
    ], 'França'),
  },
  {
    id: 'mon',
    leagueId: 'LIGUE_1',
    name: 'AS Monaco',
    shortName: 'MON',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Stade Louis II',
    stadiumCapacity: 18523,
    expectation: 'CONTINENTAL',
    budget: 120_000_000,
    wageBudget: 13_500_000,
    cash: 150_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('mon', 79, [
      { name: 'Vanderson', age: 23, nat: 'Brasil', pos: 'LAT', ovr: 81, pot: 86, trait: 'Ala Ofensivo' },
      { name: 'Denis Zakaria', age: 28, nat: 'Suíça', pos: 'VOL', ovr: 82 },
      { name: 'Maghnes Akliouche', age: 22, nat: 'França', pos: 'MEI', ovr: 81, pot: 88, trait: 'Jovem Promessa' },
      { name: 'Breel Embolo', age: 27, nat: 'Suíça', pos: 'ATA', ovr: 80 },
    ], 'França'),
  },
  {
    id: 'lil',
    leagueId: 'LIGUE_1',
    name: 'Lille',
    shortName: 'LIL',
    primaryColor: '#B91C1C',
    secondaryColor: '#1E3A8A',
    stadiumName: 'Pierre-Mauroy',
    stadiumCapacity: 50186,
    expectation: 'MEIO_TABELA',
    budget: 88_000_000,
    wageBudget: 10_500_000,
    cash: 112_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('lil', 78, [
      { name: 'Lucas Chevalier', age: 23, nat: 'França', pos: 'GOL', ovr: 83, pot: 88, trait: 'Muralha' },
      { name: 'Bafodé Diakité', age: 23, nat: 'França', pos: 'ZAG', ovr: 80, pot: 85 },
      { name: 'Jonathan David', age: 24, nat: 'Canadá', pos: 'ATA', ovr: 84, pot: 87, trait: 'Artilheiro' },
    ], 'França'),
  },

  // ================= SAUDI PRO LEAGUE (4 - LIGAS MAIS RICAS) =================
  {
    id: 'hil',
    leagueId: 'SAUDI_PRO',
    name: 'Al-Hilal',
    shortName: 'HIL',
    primaryColor: '#1D4ED8',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Kingdom Arena',
    stadiumCapacity: 26000,
    expectation: 'TITULO',
    budget: 350_000_000,
    wageBudget: 48_000_000,
    cash: 480_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('hil', 77, [
      { name: 'Yassine Bounou', age: 33, nat: 'Marrocos', pos: 'GOL', ovr: 84, trait: 'Muralha' },
      { name: 'Kalidou Koulibaly', age: 33, nat: 'Senegal', pos: 'ZAG', ovr: 83, trait: 'Xerife' },
      { name: 'João Cancelo', age: 30, nat: 'Portugal', pos: 'LAT', ovr: 85, trait: 'Ala Ofensivo' },
      { name: 'Rúben Neves', age: 27, nat: 'Portugal', pos: 'VOL', ovr: 84, trait: 'Passe Longo' },
      { name: 'Sergej Milinkovic-Savic', age: 29, nat: 'Sérvia', pos: 'MEI', ovr: 85, trait: 'Líder' },
      { name: 'Malcom', age: 27, nat: 'Brasil', pos: 'ATA', ovr: 83, trait: 'Velocista' },
      { name: 'Marcos Leonardo', age: 21, nat: 'Brasil', pos: 'ATA', ovr: 81, pot: 87, trait: 'Artilheiro' },
      { name: 'Aleksandar Mitrovic', age: 30, nat: 'Sérvia', pos: 'ATA', ovr: 85, trait: 'Artilheiro' },
    ], 'Arábia Saudita'),
  },
  {
    id: 'nas',
    leagueId: 'SAUDI_PRO',
    name: 'Al-Nassr',
    shortName: 'NAS',
    primaryColor: '#FACC15',
    secondaryColor: '#1E3A8A',
    stadiumName: 'Al-Awwal Park',
    stadiumCapacity: 25000,
    expectation: 'TITULO',
    budget: 330_000_000,
    wageBudget: 46_000_000,
    cash: 450_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('nas', 76, [
      { name: 'Bento', age: 25, nat: 'Brasil', pos: 'GOL', ovr: 82, pot: 86, trait: 'Muralha' },
      { name: 'Aymeric Laporte', age: 30, nat: 'Espanha', pos: 'ZAG', ovr: 84 },
      { name: 'Marcelo Brozovic', age: 32, nat: 'Croácia', pos: 'VOL', ovr: 83, trait: 'Motorzinho' },
      { name: 'Otávio', age: 29, nat: 'Portugal', pos: 'MEI', ovr: 82 },
      { name: 'Sadio Mané', age: 32, nat: 'Senegal', pos: 'ATA', ovr: 83, trait: 'Velocista' },
      { name: 'Jhon Durán', age: 21, nat: 'Colômbia', pos: 'ATA', ovr: 82, pot: 89, trait: 'Artilheiro' },
      { name: 'Cristiano Ronaldo', age: 39, nat: 'Portugal', pos: 'ATA', ovr: 86, trait: 'Artilheiro' },
    ], 'Arábia Saudita'),
  },
  {
    id: 'itt',
    leagueId: 'SAUDI_PRO',
    name: 'Al-Ittihad',
    shortName: 'ITT',
    primaryColor: '#111827',
    secondaryColor: '#FACC15',
    stadiumName: 'King Abdullah Sports City',
    stadiumCapacity: 62345,
    expectation: 'TITULO',
    budget: 310_000_000,
    wageBudget: 42_000_000,
    cash: 420_000_000,
    formation: '4-3-3',
    squad: makeGenericSquad('itt', 76, [
      { name: 'Predrag Rajkovic', age: 29, nat: 'Sérvia', pos: 'GOL', ovr: 81 },
      { name: 'Fabinho', age: 31, nat: 'Brasil', pos: 'VOL', ovr: 83, trait: 'Cão de Guarda' },
      { name: "N'Golo Kanté", age: 33, nat: 'França', pos: 'VOL', ovr: 85, trait: 'Motorzinho' },
      { name: 'Houssem Aouar', age: 26, nat: 'Argélia', pos: 'MEI', ovr: 81 },
      { name: 'Moussa Diaby', age: 25, nat: 'França', pos: 'ATA', ovr: 83, trait: 'Velocista' },
      { name: 'Karim Benzema', age: 37, nat: 'França', pos: 'ATA', ovr: 86, trait: 'Artilheiro' },
    ], 'Arábia Saudita'),
  },
  {
    id: 'ahl',
    leagueId: 'SAUDI_PRO',
    name: 'Al-Ahli',
    shortName: 'AHL',
    primaryColor: '#16A34A',
    secondaryColor: '#FFFFFF',
    stadiumName: 'Prince Abdullah Al-Faisal',
    stadiumCapacity: 27000,
    expectation: 'CONTINENTAL',
    budget: 290_000_000,
    wageBudget: 38_000_000,
    cash: 390_000_000,
    formation: '4-2-3-1',
    squad: makeGenericSquad('ahl', 76, [
      { name: 'Édouard Mendy', age: 32, nat: 'Senegal', pos: 'GOL', ovr: 82 },
      { name: 'Roger Ibañez', age: 26, nat: 'Brasil', pos: 'ZAG', ovr: 82 },
      { name: 'Franck Kessié', age: 27, nat: 'Costa do Marfim', pos: 'VOL', ovr: 83, trait: 'Motorzinho' },
      { name: 'Gabri Veiga', age: 22, nat: 'Espanha', pos: 'MEI', ovr: 80, pot: 87 },
      { name: 'Riyad Mahrez', age: 33, nat: 'Argélia', pos: 'ATA', ovr: 84, trait: 'Maestro' },
      { name: 'Ivan Toney', age: 28, nat: 'Inglaterra', pos: 'ATA', ovr: 82, trait: 'Artilheiro' },
    ], 'Arábia Saudita'),
  },
];

// Global Free Agent & International Stars Pool
const MARKET_POOL: RealPlayerSpec[] = [
  { name: 'Neymar Jr.', age: 32, nat: 'Brasil', pos: 'MEI', ovr: 85, trait: 'Maestro' },
  { name: 'Lionel Messi', age: 37, nat: 'Argentina', pos: 'MEI', ovr: 88, trait: 'Maestro' },
  { name: 'Cristiano Ronaldo', age: 39, nat: 'Portugal', pos: 'ATA', ovr: 86, trait: 'Artilheiro' },
  { name: 'Viktor Gyökeres', age: 26, nat: 'Suécia', pos: 'ATA', ovr: 87, pot: 89, trait: 'Artilheiro' },
  { name: 'Victor Osimhen', age: 26, nat: 'Nigéria', pos: 'ATA', ovr: 87, pot: 89, trait: 'Artilheiro' },
  { name: 'Thiago Almada', age: 23, nat: 'Argentina', pos: 'MEI', ovr: 82, pot: 87, trait: 'Maestro' },
  { name: 'Luiz Henrique', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 81, pot: 86, trait: 'Velocista' },
  { name: 'Jhon Arias', age: 27, nat: 'Colômbia', pos: 'MEI', ovr: 81, trait: 'Motorzinho' },
  { name: 'Germán Cano', age: 36, nat: 'Argentina', pos: 'ATA', ovr: 79, trait: 'Artilheiro' },
  { name: 'Bento', age: 25, nat: 'Brasil', pos: 'GOL', ovr: 81, pot: 85, trait: 'Muralha' },
  { name: 'Lucas Perri', age: 27, nat: 'Brasil', pos: 'GOL', ovr: 79, pot: 83 },
  { name: 'André', age: 23, nat: 'Brasil', pos: 'VOL', ovr: 81, pot: 86, trait: 'Cão de Guarda' },
  { name: 'João Gomes', age: 23, nat: 'Brasil', pos: 'VOL', ovr: 81, pot: 86, trait: 'Cão de Guarda' },
  { name: 'Murillo', age: 22, nat: 'Brasil', pos: 'ZAG', ovr: 82, pot: 88, trait: 'Xerife' },
  { name: 'Matheus Cunha (Atacante)', age: 25, nat: 'Brasil', pos: 'ATA', ovr: 83, pot: 86, trait: 'Decisivo' },
  { name: 'Igor Paixão', age: 24, nat: 'Brasil', pos: 'ATA', ovr: 80, pot: 85, trait: 'Velocista' },
  { name: 'Franco Mastantuono', age: 17, nat: 'Argentina', pos: 'MEI', ovr: 77, pot: 90, trait: 'Jovem Promessa' },
  { name: 'Claudio Echeverri', age: 18, nat: 'Argentina', pos: 'MEI', ovr: 77, pot: 89, trait: 'Jovem Promessa' },
  { name: 'Ousmane Dembélé', age: 27, nat: 'França', pos: 'ATA', ovr: 88, trait: 'Decisivo' },
  { name: 'Vitinha', age: 24, nat: 'Portugal', pos: 'VOL', ovr: 87, pot: 90, trait: 'Maestro' },
  { name: 'Achraf Hakimi', age: 26, nat: 'Marrocos', pos: 'LAT', ovr: 87, trait: 'Ala Ofensivo' },
  { name: 'Gianluigi Donnarumma', age: 25, nat: 'Itália', pos: 'GOL', ovr: 88, trait: 'Muralha' },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function defaultRoleForPosition(pos: Position): PlayerRole {
  switch (pos) {
    case 'GOL':
      return 'GOLEIRO';
    case 'ZAG':
      return 'ZAGUEIRO';
    case 'LAT':
      return 'ALA_OFENSIVO';
    case 'VOL':
      return 'PRIMEIRO_VOLANTE';
    case 'MEI':
      return 'ARMADOR';
    case 'ATA':
      return 'ATACANTE_FIXO';
  }
}

export function buildDefaultTactics(lineupIds: string[], playersMap: Record<string, Player>): TacticalInstructions {
  const playerRoles: Record<string, PlayerRole> = {};
  for (const pid of lineupIds) {
    const p = playersMap[pid];
    if (p) playerRoles[pid] = defaultRoleForPosition(p.position);
  }
  return {
    tempo: 'PADRAO',
    width: 'EQUILIBRADA',
    defensiveLine: 'MEDIA',
    tackling: 'PADRAO',
    attackFocus: 'EQUILIBRADO',
    counterPress: false,
    counterAttack: true,
    playerRoles,
  };
}

export function buildDefaultLogistics(): MatchLogistics {
  return {
    transportMode: 'VOO_COMERCIAL',
    hotelTier: 'EXECUTIVO',
    schedulePlan: 'CHEGADA_ANTECIPADA',
    departureNote: 'Delegação viaja na véspera com concentração padrão.',
  };
}

export function computeTransferWindowStatus(
  region: 'CBF' | 'UEFA' | 'SAUDI',
  isoDate: string,
  alwaysOpen: boolean
): { open: boolean; label: string } {
  if (alwaysOpen) {
    return { open: true, label: 'Janela Aberta (Modo Livre)' };
  }
  const d = new Date(`${isoDate}T12:00:00Z`);
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();

  if (region === 'CBF') {
    const w1 = (month === 1 && day >= 3) || (month === 2 && day <= 28);
    const w2 = (month === 7 && day >= 10) || month === 8 || (month === 9 && day <= 2);
    if (w1) return { open: true, label: 'Janela CBF Aberta (até 28/02)' };
    if (w2) return { open: true, label: 'Janela CBF Aberta (até 02/09)' };
    if ((month >= 3 && month <= 6) || (month === 7 && day < 10)) {
      return { open: false, label: 'Janela CBF Fechada (Abre em 10/07)' };
    }
    return { open: false, label: 'Janela CBF Fechada (Reabre 03/01)' };
  }

  if (region === 'SAUDI') {
    const sw1 = (month === 7 && day >= 18) || month === 8 || (month === 9 && day <= 6);
    const sw2 = month === 1;
    if (sw1 || sw2) return { open: true, label: 'Janela Saudi Pro Aberta' };
    if (month === 7 && day < 18) {
      return { open: false, label: 'Janela Saudi Pro Fechada (Abre 18/07)' };
    }
    return { open: false, label: 'Janela Saudi Pro Fechada' };
  }

  const uefaSummer =
    (month === 6 && day >= 14) || month === 7 || month === 8 || (month === 9 && day === 1);
  const uefaWinter = month === 1 || (month === 2 && day <= 2);
  if (uefaSummer) return { open: true, label: 'Janela UEFA Aberta (até 01/09)' };
  if (uefaWinter) return { open: true, label: 'Janela UEFA Aberta (até 02/02)' };
  if (month >= 9 && month <= 12) return { open: false, label: 'Janela UEFA Fechada (Reabre 01/01)' };
  return { open: false, label: 'Janela UEFA Fechada (Reabre 14/06)' };
}

export function buildPlayerFromSpec(
  id: string,
  spec: RealPlayerSpec,
  clubId: string | null,
  transferListed = false,
  leagueId: LeagueId = 'BRASILEIRAO_A',
  clubName?: string
): Player {
  const { name, age, nat, pos, ovr, trait } = spec;
  const pot = spec.pot ?? (age <= 22 ? clamp(ovr + 6, ovr, 93) : ovr);

  const attrs = {
    pace: clamp(pos === 'LAT' || pos === 'ATA' ? ovr + 4 : pos === 'GOL' ? ovr - 22 : ovr - 2, 42, 96),
    shooting: clamp(pos === 'ATA' ? ovr + 5 : pos === 'MEI' ? ovr + 1 : pos === 'ZAG' || pos === 'GOL' ? ovr - 25 : ovr - 8, 30, 96),
    passing: clamp(pos === 'MEI' || pos === 'VOL' ? ovr + 5 : pos === 'GOL' ? ovr - 12 : ovr - 2, 42, 96),
    dribbling: clamp(pos === 'MEI' || pos === 'ATA' ? ovr + 4 : pos === 'ZAG' ? ovr - 14 : pos === 'GOL' ? ovr - 28 : ovr, 35, 96),
    defending: clamp(pos === 'ZAG' || pos === 'VOL' ? ovr + 6 : pos === 'LAT' ? ovr + 2 : pos === 'ATA' ? ovr - 28 : ovr - 10, 28, 96),
    physical: clamp(pos === 'ZAG' || pos === 'VOL' ? ovr + 4 : ovr - 1, 50, 95),
    gk: clamp(pos === 'GOL' ? ovr + 4 : 20, 15, 95),
  };

  const { marketValue, wage, releaseClause } = computeRealisticPlayerFinances({
    ovr,
    pot,
    age,
    leagueId,
    squadTier: 'PRINCIPAL',
  });

  const secondaryPosition = deriveSecondaryPosition(pos, name.length + age);
  const fmAttributes = deriveFmAttributes(pos, ovr, attrs);
  const contractYears = clubId ? (age >= 32 ? 2 : 3) : 0;

  return {
    id,
    name,
    age,
    nationality: nat,
    position: pos,
    secondaryPosition,
    preferredFoot: (name.length + age) % 4 === 0 ? 'Canhoto' : 'Destro',
    squadTier: 'PRINCIPAL',
    hiddenPotential: clamp(pot * 2, 105, 198),
    isHomegrown: true,
    releaseClause,
    contractEndYear: clubId ? 2026 + contractYears : undefined,
    agentName: pickAgentName(`${id}:${name}`),
    careerHistory: generatePlayerCareerHistory({
      playerName: name,
      age,
      pos,
      ovr,
      clubName: clubName ?? (clubId ? clubId.toUpperCase() : 'Sem Clube'),
      leagueId,
      squadTier: 'PRINCIPAL',
      marketValue,
      rng: () => (((name.length * 17 + age * 13) % 97) / 97),
    }),
    ovr,
    pot,
    attributes: attrs,
    fmAttributes,
    stamina: 92,
    sharpness: 74,
    fatigue: 12,
    individualTraining: 'PADRAO',
    morale: 82,
    form: 7.2,
    marketValue,
    wage,
    contractYears,
    clubId,
    transferListed,
    askingPrice: Math.round((marketValue * (transferListed ? 0.92 : 1.18)) / 100_000) * 100_000,
    trait,
    seasonStats: { apps: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ratingSum: 0 },
    suspendedMatches: 0,
    injuredMatches: 0,
  };
}

export function autoPickLineup(
  players: Player[],
  formation: Formation
): { lineupIds: string[]; benchIds: string[] } {
  const slots = FORMATION_SLOTS[formation];
  const seniorFirst = players.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL');
  const poolSource = seniorFirst.length >= 14 ? seniorFirst : players;
  const available = poolSource
    .filter((p) => p.suspendedMatches === 0 && p.injuredMatches === 0)
    .sort(
      (a, b) =>
        b.ovr * (0.65 + 0.35 * (a.stamina / 100)) -
        a.ovr * (0.65 + 0.35 * (b.stamina / 100))
    );

  const pool = [...available];
  const chosen: string[] = [];

  for (const slot of slots) {
    let idx = pool.findIndex((p) => p.position === slot.pos);
    if (idx === -1) {
      idx =
        slot.pos === 'GOL'
          ? pool.findIndex((p) => p.position === 'GOL')
          : pool.findIndex((p) => p.position !== 'GOL');
    }
    if (idx === -1 && pool.length > 0) idx = 0;
    if (idx !== -1) {
      chosen.push(pool.splice(idx, 1)[0].id);
    }
  }

  const remaining = poolSource
    .filter((p) => !chosen.includes(p.id))
    .sort((a, b) => b.ovr - a.ovr);

  return {
    lineupIds: chosen,
    benchIds: remaining.slice(0, 7).map((p) => p.id),
  };
}

function selectInitialRegisteredIds(
  clubPlayers: Player[],
  rules: RegistrationRules
): string[] {
  const seniors = clubPlayers
    .filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL')
    .sort((a, b) => b.ovr - a.ovr);
  const picked: string[] = [];
  let nonExemptCount = 0;
  let foreignerCount = 0;
  const maxNonHomegrown = rules.minHomegrown
    ? rules.maxRegistered - rules.minHomegrown
    : rules.maxForeigners;

  for (const p of seniors) {
    const isExempt = rules.u21Exempt && p.age <= 21;
    if (isExempt) {
      picked.push(p.id);
      continue;
    }
    if (nonExemptCount >= rules.maxRegistered) continue;
    const isDom =
      p.isHomegrown === true ||
      p.nationality.toLowerCase() === rules.domesticNationality.toLowerCase();
    if (!isDom && (foreignerCount >= rules.maxForeigners || foreignerCount >= maxNonHomegrown)) {
      continue;
    }
    picked.push(p.id);
    nonExemptCount += 1;
    if (!isDom) foreignerCount += 1;
  }
  return picked;
}

export function generateDoubleRoundRobin(
  leagueId: LeagueId,
  clubIds: string[],
  seasonStartDate?: string,
  seasonEndDate?: string
): Fixture[] {
  const teams = [...clubIds];
  const n = teams.length;
  if (n < 2) return [];
  const fixtures: Fixture[] = [];
  const half = n / 2;
  const shortLid = leagueId.slice(0, 3).toLowerCase();
  const totalRounds = (n - 1) * 2;

  const roundDateMap = new Map<number, string>();
  if (seasonStartDate && seasonEndDate) {
    const startMs = Date.parse(`${seasonStartDate}T12:00:00Z`);
    const endMs = Date.parse(`${seasonEndDate}T12:00:00Z`);
    const spanDays = Math.max(totalRounds * 7, Math.round((endMs - startMs) / 86_400_000));
    for (let r = 1; r <= totalRounds; r++) {
      const offsetDays = totalRounds > 1 ? Math.round(((r - 1) / (totalRounds - 1)) * spanDays) : 0;
      const dt = new Date(startMs + offsetDays * 86_400_000);
      roundDateMap.set(r, dt.toISOString().slice(0, 10));
    }
  }

  const firstLegRounds: Array<Array<[string, string]>> = [];
  const rotating = teams.slice(1);

  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[string, string]> = [];
    const current = [teams[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const home = r % 2 === 0 ? current[i] : current[n - 1 - i];
      const away = r % 2 === 0 ? current[n - 1 - i] : current[i];
      pairs.push([home, away]);
    }
    firstLegRounds.push(pairs);
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  firstLegRounds.forEach((pairs, idx) => {
    const round = idx + 1;
    const scheduledDate = roundDateMap.get(round);
    pairs.forEach(([homeClubId, awayClubId], mIdx) => {
      fixtures.push({
        id: `f-${shortLid}-${round}-${mIdx}`,
        leagueId,
        round,
        scheduledDate,
        homeClubId,
        awayClubId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    });
  });

  firstLegRounds.forEach((pairs, idx) => {
    const round = idx + n;
    const scheduledDate = roundDateMap.get(round);
    pairs.forEach(([homeClubId, awayClubId], mIdx) => {
      fixtures.push({
        id: `f-${shortLid}-${round}-${mIdx}`,
        leagueId,
        round,
        scheduledDate,
        homeClubId: awayClubId,
        awayClubId: homeClubId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    });
  });

  return fixtures;
}

export function createInitialRoom(
  roomCode: string,
  saveName: string,
  seasonStartPreset: SeasonStartPreset = 'EUROPA_JUL'
): RoomState {
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const usedNames = new Set<string>();
  const initialDate = seasonStartPreset === 'BRASIL_JAN' ? '2026-12-31' : '2026-07-06';
  const activeLeagueIds = new Set<LeagueId>(LEAGUE_DEFINITIONS.map((l) => l.id));
  const regByLeague = new Map<LeagueId, RegistrationRules>(
    LEAGUE_DEFINITIONS.map((l) => [l.id, l.registration])
  );

  // Merge base featured clubs + extra real-world clubs across the 6 playable leagues (116 clubs total)
  const combinedSpecs: Array<RealClubSpec & { rep: number }> = [
    ...ALL_CLUBS.filter((c) => activeLeagueIds.has(c.leagueId)).map((c) => {
      const avgOvr =
        c.squad.length > 0
          ? Math.round(c.squad.reduce((s, p) => s + p.ovr, 0) / c.squad.length)
          : 78;
      return {
        ...c,
        rep: clamp(avgOvr + (c.expectation === 'TITULO' ? 4 : 1), 70, 94),
      };
    }),
    ...EXTRA_CLUBS_BY_LEAGUE.filter((ec) => activeLeagueIds.has(ec.leagueId)).map((ec) => {
      const isBr = ec.leagueId === 'BRASILEIRAO_A';
      const baseBudget = isBr
        ? Math.round((ec.rep - 58) * 3_500_000)
        : Math.round((ec.rep - 60) * 7_500_000);
      return {
        id: ec.id,
        leagueId: ec.leagueId,
        name: ec.name,
        shortName: ec.shortName,
        primaryColor: ec.primaryColor,
        secondaryColor: ec.secondaryColor,
        stadiumName: ec.stadiumName,
        stadiumCapacity: ec.stadiumCapacity,
        expectation: ec.expectation,
        budget: Math.max(18_000_000, baseBudget),
        wageBudget: 0, // Calibrated below from actual annual payroll
        cash: Math.max(25_000_000, Math.round(baseBudget * 1.35)),
        formation: ec.formation,
        squad: ec.stars ?? [],
        rep: ec.rep,
      };
    }),
  ];

  combinedSpecs.forEach((tpl, cIdx) => {
    const seedPlayers: Player[] = [];
    tpl.squad.forEach((spec, pIdx) => {
      usedNames.add(spec.name);
      const p = buildPlayerFromSpec(
        `p-${tpl.id}-${pIdx + 1}`,
        spec,
        tpl.id,
        pIdx >= 15,
        tpl.leagueId,
        tpl.name
      );
      players[p.id] = p;
      seedPlayers.push(p);
    });

    // Populate complete 25 Senior + 16 Sub-20/23 Youth squad depth
    const extraDepth = generateClubDepthPlayers({
      clubId: tpl.id,
      clubName: tpl.name,
      leagueId: tpl.leagueId,
      clubRep: tpl.rep,
      existingPlayers: seedPlayers,
      usedNames,
    });
    for (const dp of extraDepth) {
      players[dp.id] = dp;
    }

    const clubPlayers = [...seedPlayers, ...extraDepth];
    const staff = generateClubStaff(tpl.id, tpl.leagueId, tpl.rep, usedNames);

    const totalAnnualPayroll =
      clubPlayers.reduce((sum, pl) => sum + pl.wage, 0) +
      staff.reduce((sum, st) => sum + st.wage, 0);
    const calibratedWageBudget = Math.max(
      Math.round((totalAnnualPayroll * 1.24) / 1_000_000) * 1_000_000,
      tpl.leagueId === 'BRASILEIRAO_A' ? 95_000_000 : 180_000_000
    );

    const { lineupIds, benchIds } = autoPickLineup(clubPlayers, tpl.formation);
    const rules = regByLeague.get(tpl.leagueId)!;
    const registeredPlayerIds = selectInitialRegisteredIds(clubPlayers, rules);

    const seniors = clubPlayers.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL');
    const bestOutfield = [...seniors]
      .filter((p) => p.position !== 'GOL')
      .sort((a, b) => b.ovr - a.ovr);
    const bestAttacker = [...seniors]
      .filter((p) => p.position === 'ATA' || p.position === 'MEI')
      .sort((a, b) => b.attributes.shooting - a.attributes.shooting);

    clubs[tpl.id] = {
      id: tpl.id,
      leagueId: tpl.leagueId,
      name: tpl.name,
      shortName: tpl.shortName,
      primaryColor: tpl.primaryColor,
      secondaryColor: tpl.secondaryColor,
      stadiumName: tpl.stadiumName,
      stadiumCapacity: tpl.stadiumCapacity,
      reputation: tpl.rep,
      expectation: tpl.expectation,
      budget: tpl.budget,
      wageBudget: calibratedWageBudget,
      cash: Math.max(tpl.cash, Math.round(calibratedWageBudget * 0.65)),
      managerId: null,
      managerName: `Técnico IA ${cIdx + 1}`,
      boardConfidence: 70,
      formation: tpl.formation,
      mentality: 'EQUILIBRADA',
      passing: 'MISTO',
      pressing: 'MEDIA',
      training: 'FISICO',
      trainingIntensity: 'MODERADA',
      tactics: buildDefaultTactics(lineupIds, players),
      nextMatchLogistics: buildDefaultLogistics(),
      lineupIds,
      benchIds,
      registeredPlayerIds,
      captainId: bestOutfield[0]?.id ?? lineupIds[0],
      penaltyTakerId: bestAttacker[0]?.id ?? lineupIds[lineupIds.length - 1],
      scoutedPlayerIds: [],
      scoutingTasks: [],
      staff,
      stats: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 },
    };
  });

  MARKET_POOL.forEach((spec, idx) => {
    if (usedNames.has(spec.name)) return;
    usedNames.add(spec.name);
    const targetLg: LeagueId = spec.ovr >= 85 ? 'PREMIER_LEAGUE' : 'BRASILEIRAO_A';
    const p = buildPlayerFromSpec(`p-mkt-${idx + 1}`, spec, null, true, targetLg, 'Sem Clube');
    players[p.id] = p;
  });

  const leagues = {} as Record<string, LeagueInfo>;
  const fixtures: Fixture[] = [];
  let maxRounds = 34;

  for (const def of LEAGUE_DEFINITIONS) {
    const leagueClubIds = Object.values(clubs)
      .filter((c) => c.leagueId === def.id)
      .map((c) => c.id);
    const sched = getLeagueScheduleDates(def.id, 2026, seasonStartPreset);
    const leagueFixtures = generateDoubleRoundRobin(
      def.id,
      leagueClubIds,
      sched.seasonStartDate,
      sched.seasonEndDate
    );
    fixtures.push(...leagueFixtures);

    const totalRounds = (leagueClubIds.length - 1) * 2;
    if (totalRounds > maxRounds) maxRounds = totalRounds;

    const win = computeTransferWindowStatus(def.windowRegion, initialDate, false);
    leagues[def.id] = {
      id: def.id,
      name: def.name,
      country: def.country,
      seasonLabel: sched.seasonLabel,
      windowRegion: def.windowRegion,
      windowOpenDate: sched.windowOpenDate,
      preSeasonStartDate: sched.preSeasonStartDate,
      seasonStartDate: sched.seasonStartDate,
      seasonEndDate: sched.seasonEndDate,
      leaguePhase: 'PRE_TEMPORADA',
      currentRound: 0,
      totalRounds,
      transferWindowOpen: win.open,
      windowLabel: win.label,
      registration: def.registration,
    };
  }

  const { cups, cupFixtures } = buildInitialCupsAndFixtures(clubs);
  fixtures.push(...cupFixtures);
  const calendarEvents = buildSeasonCalendarEvents(2026, seasonStartPreset);
  const freeAgentStaff = generateFreeAgentStaffPool(usedNames);

  const firstKickoff = Object.values(leagues)
    .map((l) => l.seasonStartDate)
    .sort()[0] ?? initialDate;
  const initialDaysUntil = Math.max(
    1,
    Math.round((Date.parse(`${firstKickoff}T12:00:00Z`) - Date.parse(`${initialDate}T12:00:00Z`)) / 86_400_000)
  );

  const room: RoomState = {
    roomCode,
    saveName: saveName || 'Carreira Mundial 2026/27',
    season: 1,
    seasonStartPreset,
    currentRound: 0,
    totalRounds: maxRounds,
    currentDate: initialDate,
    daysUntilMatchday: initialDaysUntil,
    transferWindowAlwaysOpen: false,
    phase: 'LOBBY',
    leagues,
    cups,
    calendarEvents,
    freeAgentStaff,
    isFifaBreak: false,
    managers: [],
    clubs,
    players,
    fixtures,
    friendlies: [],
    liveMatches: {},
    offers: [],
    news: [
      {
        id: `news-init-${Date.now()}`,
        timestamp: Date.now(),
        type: 'LIGA',
        text: `Várzea Manager 27 — Save "${saveName || 'Carreira Mundial 2026/27'}" criado com 6 ligas completas (116 clubes), Copas Nacionais, Champions/Libertadores e base Sub-20/23 em R$ Anual!`,
      },
    ],
    mediaFeed: [],
    socialPosts: [],
    chat: [],
    updatedAt: Date.now(),
  };

  seedInitialMediaAndSocial(room);
  return room;
}
