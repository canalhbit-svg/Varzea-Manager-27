import type {
  BoardExpectation,
  Club,
  CupCategory,
  CupId,
  CupInfo,
  CupStage,
  Fixture,
  Formation,
  LeagueId,
  Player,
  PlayerAttributes,
  PlayerCareerEntry,
  Position,
  PreferredFoot,
  RoomState,
  SeasonCalendarEvent,
  SeasonStartPreset,
  SquadTier,
  StaffMember,
  StaffRole,
} from './types.ts';
import { deriveFmAttributes, deriveSecondaryPosition } from './types.ts';

export interface ExtraClubSeed {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  expectation: BoardExpectation;
  rep: number; // 60-95
  formation: Formation;
  stars?: Array<{
    name: string;
    age: number;
    nat: string;
    pos: Position;
    ovr: number;
    pot?: number;
    trait?: string;
  }>;
}

const NAME_BANKS: Record<string, { first: string[]; last: string[] }> = {
  Brasil: {
    first: [
      'Gabriel', 'Matheus', 'Lucas', 'Pedro', 'Rafael', 'Bruno', 'Gustavo', 'Thiago',
      'Vinícius', 'Caio', 'João', 'Kauã', 'Enzo', 'Murilo', 'Igor', 'Danilo',
      'Felipe', 'Rodrigo', 'Breno', 'Yuri', 'Léo', 'Erick', 'Heitor', 'Davi',
    ],
    last: [
      'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida',
      'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins',
      'Rocha', 'Ribeiro', 'Alves', 'Monteiro', 'Mendes', 'Barros', 'Freitas',
    ],
  },
  Inglaterra: {
    first: [
      'Oliver', 'Harry', 'Jack', 'Charlie', 'George', 'Alfie', 'Jude', 'Mason',
      'Ethan', 'Callum', 'Ben', 'Liam', 'Declan', 'James', 'Sam', 'Tom',
      'Harvey', 'Owen', 'Luke', 'Reece', 'Lewis', 'Morgan',
    ],
    last: [
      'Smith', 'Taylor', 'Brown', 'Wilson', 'Walker', 'Wright', 'Thompson', 'White',
      'Hughes', 'Edwards', 'Green', 'Hall', 'Wood', 'Clarke', 'Robinson', 'Mitchell',
      'Turner', 'Cook', 'Ward', 'Palmer', 'Harrison', 'Bennett',
    ],
  },
  Espanha: {
    first: [
      'Carlos', 'Pablo', 'Alejandro', 'Diego', 'Álvaro', 'Hugo', 'Adrián', 'Javier',
      'Sergio', 'Marcos', 'Iker', 'Dani', 'David', 'Miguel', 'Raúl', 'Unai',
      'Pau', 'Marc', 'Gorka', 'Mikel', 'Rubén', 'Nico',
    ],
    last: [
      'García', 'Martínez', 'López', 'Sánchez', 'González', 'Rodríguez', 'Fernández',
      'Gómez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Álvarez', 'Romero', 'Navarro',
      'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Serrano', 'Molina', 'Blanco',
    ],
  },
  Itália: {
    first: [
      'Lorenzo', 'Matteo', 'Alessandro', 'Federico', 'Davide', 'Nicolò', 'Marco',
      'Andrea', 'Simone', 'Luca', 'Filippo', 'Tommaso', 'Giacomo', 'Riccardo',
      'Edoardo', 'Gabriele', 'Francesco', 'Pietro', 'Michele', 'Gianluca',
    ],
    last: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo',
      'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini',
      'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Bellini', 'Fabbri',
    ],
  },
  Alemanha: {
    first: [
      'Lukas', 'Jonas', 'Maximilian', 'Leon', 'Tim', 'Julian', 'Niklas', 'Florian',
      'Felix', 'Tobias', 'Jan', 'Moritz', 'Nico', 'Fabian', 'Sebastian', 'Paul',
      'Noah', 'Finn', 'Tom', 'Pascal', 'Kevin', 'Dennis',
    ],
    last: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner',
      'Becker', 'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter',
      'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Krüger', 'Hartmann',
    ],
  },
  França: {
    first: [
      'Lucas', 'Théo', 'Antoine', 'Hugo', 'Enzo', 'Clément', 'Maxime', 'Julien',
      'Baptiste', 'Romain', 'Kylian', 'Rayan', 'Yanis', 'Moussa', 'Ibrahima',
      'Sébastien', 'Mathis', 'Adrien', 'Valentin', 'Corentin', 'Nolan', 'Léo',
    ],
    last: [
      'Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit',
      'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel',
      'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Diallo',
    ],
  },
  Argentina: {
    first: [
      'Mateo', 'Thiago', 'Bautista', 'Julián', 'Enzo', 'Lautaro', 'Franco', 'Facundo',
      'Agustín', 'Nicolás', 'Tomás', 'Ignacio', 'Gonzalo', 'Valentín', 'Leandro', 'Rodrigo',
    ],
    last: [
      'Gómez', 'Fernández', 'Rodríguez', 'Díaz', 'Pérez', 'Sánchez', 'Romero',
      'Álvarez', 'Medina', 'Vega', 'Castro', 'Herrera', 'Pereyra', 'Acosta', 'Giménez', 'Silva',
    ],
  },
};

export const LEAGUE_COUNTRY_MAP: Record<LeagueId, string> = {
  BRASILEIRAO_A: 'Brasil',
  BRASILEIRAO_B: 'Brasil',
  LIGA_ARGENTINA: 'Argentina',
  CONMEBOL_LIGA: 'Uruguai',
  PREMIER_LEAGUE: 'Inglaterra',
  LA_LIGA: 'Espanha',
  SERIE_A_IT: 'Itália',
  BUNDESLIGA: 'Alemanha',
  LIGUE_1: 'França',
  SAUDI_PRO: 'Arábia Saudita',
};

export const EXTRA_CLUBS_BY_LEAGUE: ExtraClubSeed[] = [
  // ============== BRASILEIRÃO SÉRIE A (+12 para completar 20) ==============
  {
    id: 'gre', leagueId: 'BRASILEIRAO_A', name: 'Grêmio', shortName: 'GRE',
    primaryColor: '#0284C7', secondaryColor: '#0F172A', stadiumName: 'Arena do Grêmio',
    stadiumCapacity: 55662, expectation: 'CONTINENTAL', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'Tiago Volpi', age: 34, nat: 'Brasil', pos: 'GOL', ovr: 76 },
      { name: 'Walter Kannemann', age: 33, nat: 'Argentina', pos: 'ZAG', ovr: 77, trait: 'Xerife' },
      { name: 'Mathías Villasanti', age: 27, nat: 'Paraguai', pos: 'VOL', ovr: 79, trait: 'Motorzinho' },
      { name: 'Franco Cristaldo', age: 28, nat: 'Argentina', pos: 'MEI', ovr: 78, trait: 'Maestro' },
      { name: 'Martin Braithwaite', age: 33, nat: 'Dinamarca', pos: 'ATA', ovr: 79, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'bah', leagueId: 'BRASILEIRAO_A', name: 'Bahia', shortName: 'BAH',
    primaryColor: '#1D4ED8', secondaryColor: '#DC2626', stadiumName: 'Casa de Apostas Arena Fonte Nova',
    stadiumCapacity: 47907, expectation: 'CONTINENTAL', rep: 78, formation: '4-3-3',
    stars: [
      { name: 'Marcos Felipe', age: 28, nat: 'Brasil', pos: 'GOL', ovr: 76 },
      { name: 'Santiago Arias', age: 32, nat: 'Colômbia', pos: 'LAT', ovr: 77 },
      { name: 'Caio Alexandre', age: 25, nat: 'Brasil', pos: 'VOL', ovr: 78, trait: 'Maestro' },
      { name: 'Éverton Ribeiro', age: 35, nat: 'Brasil', pos: 'MEI', ovr: 79, trait: 'Líder' },
      { name: 'Jean Lucas', age: 26, nat: 'Brasil', pos: 'MEI', ovr: 78 },
      { name: 'Everaldo', age: 33, nat: 'Brasil', pos: 'ATA', ovr: 76 },
    ],
  },
  {
    id: 'for', leagueId: 'BRASILEIRAO_A', name: 'Fortaleza', shortName: 'FOR',
    primaryColor: '#1E40AF', secondaryColor: '#DC2626', stadiumName: 'Castelão',
    stadiumCapacity: 63903, expectation: 'CONTINENTAL', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'João Ricardo', age: 36, nat: 'Brasil', pos: 'GOL', ovr: 78, trait: 'Muralha' },
      { name: 'Tinga', age: 31, nat: 'Brasil', pos: 'LAT', ovr: 77, trait: 'Líder' },
      { name: 'Yago Pikachu', age: 32, nat: 'Brasil', pos: 'MEI', ovr: 77, trait: 'Decisivo' },
      { name: 'Juan Martín Lucero', age: 33, nat: 'Argentina', pos: 'ATA', ovr: 79, trait: 'Artilheiro' },
      { name: 'Moisés', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 77, trait: 'Velocista' },
    ],
  },
  {
    id: 'vas', leagueId: 'BRASILEIRAO_A', name: 'Vasco da Gama', shortName: 'VAS',
    primaryColor: '#111827', secondaryColor: '#FFFFFF', stadiumName: 'São Januário',
    stadiumCapacity: 21880, expectation: 'MEIO_TABELA', rep: 76, formation: '4-2-3-1',
    stars: [
      { name: 'Léo Jardim', age: 29, nat: 'Brasil', pos: 'GOL', ovr: 79, trait: 'Muralha' },
      { name: 'Lucas Piton', age: 24, nat: 'Brasil', pos: 'LAT', ovr: 78, trait: 'Cruzador' },
      { name: 'Philippe Coutinho', age: 32, nat: 'Brasil', pos: 'MEI', ovr: 78, trait: 'Maestro' },
      { name: 'Dimitri Payet', age: 37, nat: 'França', pos: 'MEI', ovr: 76 },
      { name: 'Pablo Vegetti', age: 36, nat: 'Argentina', pos: 'ATA', ovr: 80, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'flu', leagueId: 'BRASILEIRAO_A', name: 'Fluminense', shortName: 'FLU',
    primaryColor: '#7F1D1D', secondaryColor: '#15803D', stadiumName: 'Maracanã',
    stadiumCapacity: 78838, expectation: 'MEIO_TABELA', rep: 77, formation: '4-2-3-1',
    stars: [
      { name: 'Fábio', age: 44, nat: 'Brasil', pos: 'GOL', ovr: 78, trait: 'Muralha' },
      { name: 'Thiago Silva', age: 40, nat: 'Brasil', pos: 'ZAG', ovr: 81, trait: 'Líder' },
      { name: 'Paulo Henrique Ganso', age: 35, nat: 'Brasil', pos: 'MEI', ovr: 78, trait: 'Maestro' },
      { name: 'Jhon Arias', age: 27, nat: 'Colômbia', pos: 'ATA', ovr: 81, trait: 'Motorzinho' },
      { name: 'Germán Cano', age: 37, nat: 'Argentina', pos: 'ATA', ovr: 78, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'bra', leagueId: 'BRASILEIRAO_A', name: 'RB Bragantino', shortName: 'RBB',
    primaryColor: '#F8FAFC', secondaryColor: '#DC2626', stadiumName: 'Nabi Abi Chedid',
    stadiumCapacity: 15010, expectation: 'MEIO_TABELA', rep: 75, formation: '4-3-3',
    stars: [
      { name: 'Cleiton', age: 27, nat: 'Brasil', pos: 'GOL', ovr: 76 },
      { name: 'Juninho Capixaba', age: 27, nat: 'Brasil', pos: 'LAT', ovr: 77 },
      { name: 'Lincoln', age: 26, nat: 'Brasil', pos: 'MEI', ovr: 76 },
      { name: 'Eduardo Sasha', age: 32, nat: 'Brasil', pos: 'ATA', ovr: 76 },
    ],
  },
  {
    id: 'san', leagueId: 'BRASILEIRAO_A', name: 'Santos', shortName: 'SAN',
    primaryColor: '#FFFFFF', secondaryColor: '#111827', stadiumName: 'Vila Belmiro',
    stadiumCapacity: 16068, expectation: 'CONTINENTAL', rep: 77, formation: '4-2-3-1',
    stars: [
      { name: 'Gabriel Brazão', age: 24, nat: 'Brasil', pos: 'GOL', ovr: 77, pot: 82 },
      { name: 'Gonzalo Escobar', age: 27, nat: 'Argentina', pos: 'LAT', ovr: 75 },
      { name: 'Diego Pituca', age: 32, nat: 'Brasil', pos: 'VOL', ovr: 76 },
      { name: 'Neymar Jr.', age: 33, nat: 'Brasil', pos: 'MEI', ovr: 84, trait: 'Maestro' },
      { name: 'Guilherme', age: 29, nat: 'Brasil', pos: 'ATA', ovr: 77 },
      { name: 'Tiquinho Soares', age: 33, nat: 'Brasil', pos: 'ATA', ovr: 77, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'vit', leagueId: 'BRASILEIRAO_A', name: 'Vitória', shortName: 'VIT',
    primaryColor: '#DC2626', secondaryColor: '#111827', stadiumName: 'Barradão',
    stadiumCapacity: 30793, expectation: 'PERMANENCIA', rep: 72, formation: '4-3-3',
    stars: [
      { name: 'Lucas Arcanjo', age: 26, nat: 'Brasil', pos: 'GOL', ovr: 75 },
      { name: 'Matheuzinho', age: 27, nat: 'Brasil', pos: 'MEI', ovr: 76, trait: 'Maestro' },
    ],
  },
  {
    id: 'juv-rs', leagueId: 'BRASILEIRAO_A', name: 'Juventude', shortName: 'JUV',
    primaryColor: '#16A34A', secondaryColor: '#FFFFFF', stadiumName: 'Alfredo Jaconi',
    stadiumCapacity: 19924, expectation: 'PERMANENCIA', rep: 71, formation: '4-2-3-1',
    stars: [
      { name: 'Nenê', age: 43, nat: 'Brasil', pos: 'MEI', ovr: 74, trait: 'Maestro' },
      { name: 'Erick Farias', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 73 },
    ],
  },
  {
    id: 'cea', leagueId: 'BRASILEIRAO_A', name: 'Ceará', shortName: 'CEA',
    primaryColor: '#111827', secondaryColor: '#F8FAFC', stadiumName: 'Castelão',
    stadiumCapacity: 63903, expectation: 'PERMANENCIA', rep: 72, formation: '4-3-3',
    stars: [
      { name: 'Bruno Ferreira', age: 30, nat: 'Brasil', pos: 'GOL', ovr: 73 },
      { name: 'Lucas Mugni', age: 32, nat: 'Argentina', pos: 'MEI', ovr: 74 },
      { name: 'Pedro Raul', age: 28, nat: 'Brasil', pos: 'ATA', ovr: 74 },
    ],
  },
  {
    id: 'spo', leagueId: 'BRASILEIRAO_A', name: 'Sport Recife', shortName: 'SPT',
    primaryColor: '#B91C1C', secondaryColor: '#111827', stadiumName: 'Ilha do Retiro',
    stadiumCapacity: 26418, expectation: 'PERMANENCIA', rep: 72, formation: '4-2-3-1',
    stars: [
      { name: 'Caíque França', age: 29, nat: 'Brasil', pos: 'GOL', ovr: 74 },
      { name: 'Lucas Lima', age: 34, nat: 'Brasil', pos: 'MEI', ovr: 74 },
      { name: 'Gonçalo Paciência', age: 30, nat: 'Portugal', pos: 'ATA', ovr: 74 },
    ],
  },
  {
    id: 'mir', leagueId: 'BRASILEIRAO_A', name: 'Mirassol', shortName: 'MIR',
    primaryColor: '#EAB308', secondaryColor: '#15803D', stadiumName: 'Maião',
    stadiumCapacity: 15000, expectation: 'PERMANENCIA', rep: 70, formation: '4-3-3',
    stars: [
      { name: 'Alex Muralha', age: 35, nat: 'Brasil', pos: 'GOL', ovr: 72 },
      { name: 'Chico Kim', age: 33, nat: 'Coreia do Sul', pos: 'MEI', ovr: 73 },
    ],
  },

  // ============== PREMIER LEAGUE (+14 para completar 20) ==============
  {
    id: 'tot', leagueId: 'PREMIER_LEAGUE', name: 'Tottenham', shortName: 'TOT',
    primaryColor: '#F8FAFC', secondaryColor: '#1E293B', stadiumName: 'Tottenham Hotspur Stadium',
    stadiumCapacity: 62850, expectation: 'CONTINENTAL', rep: 83, formation: '4-3-3',
    stars: [
      { name: 'Guglielmo Vicario', age: 28, nat: 'Itália', pos: 'GOL', ovr: 83 },
      { name: 'Cristian Romero', age: 26, nat: 'Argentina', pos: 'ZAG', ovr: 85, trait: 'Xerife' },
      { name: 'Micky van de Ven', age: 23, nat: 'Holanda', pos: 'ZAG', ovr: 83, pot: 87, trait: 'Velocista' },
      { name: 'James Maddison', age: 28, nat: 'Inglaterra', pos: 'MEI', ovr: 84, trait: 'Maestro' },
      { name: 'Heung-Min Son', age: 32, nat: 'Coreia do Sul', pos: 'ATA', ovr: 86, trait: 'Decisivo' },
      { name: 'Dominic Solanke', age: 27, nat: 'Inglaterra', pos: 'ATA', ovr: 82 },
    ],
  },
  {
    id: 'avl', leagueId: 'PREMIER_LEAGUE', name: 'Aston Villa', shortName: 'AVL',
    primaryColor: '#7F1D1D', secondaryColor: '#38BDF8', stadiumName: 'Villa Park',
    stadiumCapacity: 42657, expectation: 'CONTINENTAL', rep: 82, formation: '4-2-3-1',
    stars: [
      { name: 'Emiliano Martínez', age: 32, nat: 'Argentina', pos: 'GOL', ovr: 87, trait: 'Pegador de Pênalti' },
      { name: 'Pau Torres', age: 27, nat: 'Espanha', pos: 'ZAG', ovr: 82 },
      { name: 'Morgan Rogers', age: 22, nat: 'Inglaterra', pos: 'MEI', ovr: 80, pot: 87 },
      { name: 'Ollie Watkins', age: 28, nat: 'Inglaterra', pos: 'ATA', ovr: 85, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'bha', leagueId: 'PREMIER_LEAGUE', name: 'Brighton', shortName: 'BHA',
    primaryColor: '#0284C7', secondaryColor: '#FFFFFF', stadiumName: 'Amex Stadium',
    stadiumCapacity: 31876, expectation: 'MEIO_TABELA', rep: 79, formation: '4-2-3-1',
    stars: [
      { name: 'Bart Verbruggen', age: 22, nat: 'Holanda', pos: 'GOL', ovr: 80, pot: 86 },
      { name: 'Carlos Baleba', age: 20, nat: 'Camarões', pos: 'VOL', ovr: 80, pot: 88 },
      { name: 'Kaoru Mitoma', age: 27, nat: 'Japão', pos: 'ATA', ovr: 82, trait: 'Velocista' },
      { name: 'João Pedro', age: 23, nat: 'Brasil', pos: 'ATA', ovr: 81, pot: 86 },
    ],
  },
  {
    id: 'nfo', leagueId: 'PREMIER_LEAGUE', name: 'Nottingham Forest', shortName: 'NFO',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'City Ground',
    stadiumCapacity: 30445, expectation: 'MEIO_TABELA', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'Matz Sels', age: 32, nat: 'Bélgica', pos: 'GOL', ovr: 80 },
      { name: 'Murillo', age: 22, nat: 'Brasil', pos: 'ZAG', ovr: 82, pot: 88, trait: 'Xerife' },
      { name: 'Morgan Gibbs-White', age: 24, nat: 'Inglaterra', pos: 'MEI', ovr: 82 },
      { name: 'Chris Wood', age: 33, nat: 'Nova Zelândia', pos: 'ATA', ovr: 80, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'whu', leagueId: 'PREMIER_LEAGUE', name: 'West Ham', shortName: 'WHU',
    primaryColor: '#7F1D1D', secondaryColor: '#38BDF8', stadiumName: 'London Stadium',
    stadiumCapacity: 62500, expectation: 'MEIO_TABELA', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'Lucas Paquetá', age: 27, nat: 'Brasil', pos: 'MEI', ovr: 83, trait: 'Maestro' },
      { name: 'Mohammed Kudus', age: 24, nat: 'Gana', pos: 'ATA', ovr: 83, pot: 87 },
      { name: 'Jarrod Bowen', age: 27, nat: 'Inglaterra', pos: 'ATA', ovr: 83 },
    ],
  },
  {
    id: 'ful', leagueId: 'PREMIER_LEAGUE', name: 'Fulham', shortName: 'FUL',
    primaryColor: '#F8FAFC', secondaryColor: '#111827', stadiumName: 'Craven Cottage',
    stadiumCapacity: 25700, expectation: 'MEIO_TABELA', rep: 77, formation: '4-2-3-1',
    stars: [
      { name: 'Bernd Leno', age: 32, nat: 'Alemanha', pos: 'GOL', ovr: 81 },
      { name: 'Antonee Robinson', age: 27, nat: 'EUA', pos: 'LAT', ovr: 81, trait: 'Velocista' },
      { name: 'Andreas Pereira', age: 28, nat: 'Brasil', pos: 'MEI', ovr: 79 },
    ],
  },
  {
    id: 'bre', leagueId: 'PREMIER_LEAGUE', name: 'Brentford', shortName: 'BRE',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'Gtech Community Stadium',
    stadiumCapacity: 17250, expectation: 'MEIO_TABELA', rep: 77, formation: '4-3-3',
    stars: [
      { name: 'Mark Flekken', age: 31, nat: 'Holanda', pos: 'GOL', ovr: 79 },
      { name: 'Bryan Mbeumo', age: 25, nat: 'Camarões', pos: 'ATA', ovr: 82, trait: 'Decisivo' },
      { name: 'Yoane Wissa', age: 28, nat: 'RD Congo', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'bou', leagueId: 'PREMIER_LEAGUE', name: 'Bournemouth', shortName: 'BOU',
    primaryColor: '#B91C1C', secondaryColor: '#111827', stadiumName: 'Vitality Stadium',
    stadiumCapacity: 11307, expectation: 'MEIO_TABELA', rep: 77, formation: '4-2-3-1',
    stars: [
      { name: 'Milos Kerkez', age: 21, nat: 'Hungria', pos: 'LAT', ovr: 80, pot: 87 },
      { name: 'Justin Kluivert', age: 25, nat: 'Holanda', pos: 'MEI', ovr: 80 },
      { name: 'Evanilson', age: 25, nat: 'Brasil', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'eve', leagueId: 'PREMIER_LEAGUE', name: 'Everton', shortName: 'EVE',
    primaryColor: '#1D4ED8', secondaryColor: '#FFFFFF', stadiumName: 'Goodison Park',
    stadiumCapacity: 39414, expectation: 'PERMANENCIA', rep: 76, formation: '4-2-3-1',
    stars: [
      { name: 'Jordan Pickford', age: 30, nat: 'Inglaterra', pos: 'GOL', ovr: 83, trait: 'Muralha' },
      { name: 'Jarrad Branthwaite', age: 22, nat: 'Inglaterra', pos: 'ZAG', ovr: 81, pot: 87 },
    ],
  },
  {
    id: 'cry', leagueId: 'PREMIER_LEAGUE', name: 'Crystal Palace', shortName: 'CRY',
    primaryColor: '#1D4ED8', secondaryColor: '#DC2626', stadiumName: 'Selhurst Park',
    stadiumCapacity: 25486, expectation: 'MEIO_TABELA', rep: 77, formation: '3-5-2',
    stars: [
      { name: 'Marc Guéhi', age: 24, nat: 'Inglaterra', pos: 'ZAG', ovr: 82 },
      { name: 'Eberechi Eze', age: 26, nat: 'Inglaterra', pos: 'MEI', ovr: 82, trait: 'Maestro' },
      { name: 'Jean-Philippe Mateta', age: 27, nat: 'França', pos: 'ATA', ovr: 81, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'wol', leagueId: 'PREMIER_LEAGUE', name: 'Wolverhampton', shortName: 'WOL',
    primaryColor: '#EAB308', secondaryColor: '#111827', stadiumName: 'Molineux',
    stadiumCapacity: 31750, expectation: 'PERMANENCIA', rep: 76, formation: '3-5-2',
    stars: [
      { name: 'João Gomes', age: 23, nat: 'Brasil', pos: 'VOL', ovr: 81, pot: 86, trait: 'Cão de Guarda' },
      { name: 'André', age: 23, nat: 'Brasil', pos: 'VOL', ovr: 80, pot: 85 },
      { name: 'Matheus Cunha', age: 25, nat: 'Brasil', pos: 'ATA', ovr: 83, pot: 86, trait: 'Decisivo' },
    ],
  },
  {
    id: 'lei', leagueId: 'PREMIER_LEAGUE', name: 'Leicester City', shortName: 'LEI',
    primaryColor: '#1D4ED8', secondaryColor: '#FACC15', stadiumName: 'King Power Stadium',
    stadiumCapacity: 32261, expectation: 'PERMANENCIA', rep: 75, formation: '4-2-3-1',
    stars: [
      { name: 'Mads Hermansen', age: 24, nat: 'Dinamarca', pos: 'GOL', ovr: 79 },
      { name: 'Jamie Vardy', age: 37, nat: 'Inglaterra', pos: 'ATA', ovr: 77, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'ips', leagueId: 'PREMIER_LEAGUE', name: 'Ipswich Town', shortName: 'IPS',
    primaryColor: '#1E40AF', secondaryColor: '#FFFFFF', stadiumName: 'Portman Road',
    stadiumCapacity: 29673, expectation: 'PERMANENCIA', rep: 73, formation: '4-2-3-1',
    stars: [
      { name: 'Liam Delap', age: 21, nat: 'Inglaterra', pos: 'ATA', ovr: 77, pot: 85 },
    ],
  },
  {
    id: 'sou', leagueId: 'PREMIER_LEAGUE', name: 'Southampton', shortName: 'SOU',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: "St Mary's Stadium",
    stadiumCapacity: 32384, expectation: 'PERMANENCIA', rep: 73, formation: '3-5-2',
    stars: [
      { name: 'Aaron Ramsdale', age: 26, nat: 'Inglaterra', pos: 'GOL', ovr: 79 },
      { name: 'Tyler Dibling', age: 18, nat: 'Inglaterra', pos: 'MEI', ovr: 75, pot: 86 },
    ],
  },

  // ============== LA LIGA (+14 para completar 20) ==============
  {
    id: 'bet', leagueId: 'LA_LIGA', name: 'Real Betis', shortName: 'BET',
    primaryColor: '#16A34A', secondaryColor: '#FFFFFF', stadiumName: 'Benito Villamarín',
    stadiumCapacity: 60720, expectation: 'CONTINENTAL', rep: 79, formation: '4-2-3-1',
    stars: [
      { name: 'Isco', age: 32, nat: 'Espanha', pos: 'MEI', ovr: 84, trait: 'Maestro' },
      { name: 'Giovani Lo Celso', age: 28, nat: 'Argentina', pos: 'MEI', ovr: 82 },
      { name: 'Antony', age: 24, nat: 'Brasil', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'sev', leagueId: 'LA_LIGA', name: 'Sevilla', shortName: 'SEV',
    primaryColor: '#FFFFFF', secondaryColor: '#DC2626', stadiumName: 'Ramón Sánchez-Pizjuán',
    stadiumCapacity: 43883, expectation: 'MEIO_TABELA', rep: 78, formation: '4-3-3',
    stars: [
      { name: 'Loïc Badé', age: 24, nat: 'França', pos: 'ZAG', ovr: 80, pot: 85 },
      { name: 'Dodi Lukebakio', age: 27, nat: 'Bélgica', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'val', leagueId: 'LA_LIGA', name: 'Valencia', shortName: 'VAL',
    primaryColor: '#F8FAFC', secondaryColor: '#111827', stadiumName: 'Mestalla',
    stadiumCapacity: 49430, expectation: 'MEIO_TABELA', rep: 77, formation: '4-4-2',
    stars: [
      { name: 'Giorgi Mamardashvili', age: 24, nat: 'Geórgia', pos: 'GOL', ovr: 84, pot: 88, trait: 'Muralha' },
      { name: 'Javi Guerra', age: 21, nat: 'Espanha', pos: 'MEI', ovr: 79, pot: 86 },
      { name: 'Hugo Duro', age: 25, nat: 'Espanha', pos: 'ATA', ovr: 79 },
    ],
  },
  {
    id: 'gir', leagueId: 'LA_LIGA', name: 'Girona', shortName: 'GIR',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'Montilivi',
    stadiumCapacity: 14624, expectation: 'MEIO_TABELA', rep: 77, formation: '4-3-3',
    stars: [
      { name: 'Miguel Gutiérrez', age: 23, nat: 'Espanha', pos: 'LAT', ovr: 81, pot: 86 },
      { name: 'Viktor Tsygankov', age: 27, nat: 'Ucrânia', pos: 'ATA', ovr: 81 },
    ],
  },
  {
    id: 'cel', leagueId: 'LA_LIGA', name: 'Celta de Vigo', shortName: 'CEL',
    primaryColor: '#38BDF8', secondaryColor: '#FFFFFF', stadiumName: 'Balaídos',
    stadiumCapacity: 24791, expectation: 'MEIO_TABELA', rep: 76, formation: '3-5-2',
    stars: [
      { name: 'Iago Aspas', age: 37, nat: 'Espanha', pos: 'ATA', ovr: 82, trait: 'Líder' },
      { name: 'Óscar Mingueza', age: 25, nat: 'Espanha', pos: 'LAT', ovr: 79 },
    ],
  },
  {
    id: 'osa', leagueId: 'LA_LIGA', name: 'Osasuna', shortName: 'OSA',
    primaryColor: '#B91C1C', secondaryColor: '#1E3A8A', stadiumName: 'El Sadar',
    stadiumCapacity: 23576, expectation: 'MEIO_TABELA', rep: 75, formation: '4-2-3-1',
    stars: [
      { name: 'Ante Budimir', age: 33, nat: 'Croácia', pos: 'ATA', ovr: 80, trait: 'Artilheiro' },
      { name: 'Bryan Zaragoza', age: 23, nat: 'Espanha', pos: 'ATA', ovr: 78 },
    ],
  },
  {
    id: 'mll', leagueId: 'LA_LIGA', name: 'Mallorca', shortName: 'MLL',
    primaryColor: '#DC2626', secondaryColor: '#111827', stadiumName: 'Son Moix',
    stadiumCapacity: 23142, expectation: 'MEIO_TABELA', rep: 75, formation: '4-4-2',
    stars: [
      { name: 'Sergi Darder', age: 30, nat: 'Espanha', pos: 'MEI', ovr: 79 },
      { name: 'Vedat Muriqi', age: 30, nat: 'Kosovo', pos: 'ATA', ovr: 79 },
    ],
  },
  {
    id: 'ray', leagueId: 'LA_LIGA', name: 'Rayo Vallecano', shortName: 'RAY',
    primaryColor: '#FFFFFF', secondaryColor: '#DC2626', stadiumName: 'Vallecas',
    stadiumCapacity: 14708, expectation: 'PERMANENCIA', rep: 74, formation: '4-2-3-1',
    stars: [
      { name: 'Isi Palazón', age: 29, nat: 'Espanha', pos: 'MEI', ovr: 79 },
    ],
  },
  {
    id: 'get', leagueId: 'LA_LIGA', name: 'Getafe', shortName: 'GET',
    primaryColor: '#1D4ED8', secondaryColor: '#FFFFFF', stadiumName: 'Coliseum',
    stadiumCapacity: 16500, expectation: 'PERMANENCIA', rep: 74, formation: '4-4-2',
    stars: [
      { name: 'David Soria', age: 31, nat: 'Espanha', pos: 'GOL', ovr: 79 },
    ],
  },
  {
    id: 'esp', leagueId: 'LA_LIGA', name: 'Espanyol', shortName: 'ESP',
    primaryColor: '#0284C7', secondaryColor: '#FFFFFF', stadiumName: 'RCDE Stadium',
    stadiumCapacity: 40000, expectation: 'PERMANENCIA', rep: 73, formation: '4-4-2',
    stars: [
      { name: 'Joan García', age: 23, nat: 'Espanha', pos: 'GOL', ovr: 80, pot: 87 },
      { name: 'Javi Puado', age: 26, nat: 'Espanha', pos: 'ATA', ovr: 77 },
    ],
  },
  {
    id: 'alv', leagueId: 'LA_LIGA', name: 'Deportivo Alavés', shortName: 'ALV',
    primaryColor: '#1D4ED8', secondaryColor: '#FFFFFF', stadiumName: 'Mendizorrotza',
    stadiumCapacity: 19840, expectation: 'PERMANENCIA', rep: 73, formation: '4-2-3-1',
  },
  {
    id: 'lpa', leagueId: 'LA_LIGA', name: 'Las Palmas', shortName: 'LPA',
    primaryColor: '#EAB308', secondaryColor: '#1D4ED8', stadiumName: 'Gran Canaria',
    stadiumCapacity: 32392, expectation: 'PERMANENCIA', rep: 73, formation: '4-3-3',
    stars: [
      { name: 'Alberto Moleiro', age: 21, nat: 'Espanha', pos: 'MEI', ovr: 79, pot: 86 },
    ],
  },
  {
    id: 'leg', leagueId: 'LA_LIGA', name: 'Leganés', shortName: 'LEG',
    primaryColor: '#1D4ED8', secondaryColor: '#FFFFFF', stadiumName: 'Butarque',
    stadiumCapacity: 12454, expectation: 'PERMANENCIA', rep: 71, formation: '4-4-2',
  },
  {
    id: 'vll', leagueId: 'LA_LIGA', name: 'Real Valladolid', shortName: 'VLL',
    primaryColor: '#7E22CE', secondaryColor: '#FFFFFF', stadiumName: 'José Zorrilla',
    stadiumCapacity: 27618, expectation: 'PERMANENCIA', rep: 71, formation: '4-3-3',
  },

  // ============== SERIE A ITÁLIA (+14 para completar 20) ==============
  {
    id: 'laz', leagueId: 'SERIE_A_IT', name: 'Lazio', shortName: 'LAZ',
    primaryColor: '#38BDF8', secondaryColor: '#FFFFFF', stadiumName: 'Stadio Olimpico',
    stadiumCapacity: 70634, expectation: 'CONTINENTAL', rep: 80, formation: '4-2-3-1',
    stars: [
      { name: 'Ivan Provedel', age: 30, nat: 'Itália', pos: 'GOL', ovr: 81 },
      { name: 'Mattia Zaccagni', age: 29, nat: 'Itália', pos: 'ATA', ovr: 82 },
      { name: 'Taty Castellanos', age: 26, nat: 'Argentina', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'fio', leagueId: 'SERIE_A_IT', name: 'Fiorentina', shortName: 'FIO',
    primaryColor: '#7E22CE', secondaryColor: '#FFFFFF', stadiumName: 'Artemio Franchi',
    stadiumCapacity: 43147, expectation: 'CONTINENTAL', rep: 79, formation: '4-2-3-1',
    stars: [
      { name: 'David de Gea', age: 34, nat: 'Espanha', pos: 'GOL', ovr: 83, trait: 'Muralha' },
      { name: 'Moise Kean', age: 24, nat: 'Itália', pos: 'ATA', ovr: 82, pot: 86, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'bol', leagueId: 'SERIE_A_IT', name: 'Bologna', shortName: 'BOL',
    primaryColor: '#991B1B', secondaryColor: '#1E3A8A', stadiumName: 'Renato Dall’Ara',
    stadiumCapacity: 38279, expectation: 'MEIO_TABELA', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'Riccardo Orsolini', age: 27, nat: 'Itália', pos: 'ATA', ovr: 81 },
      { name: 'Santiago Castro', age: 20, nat: 'Argentina', pos: 'ATA', ovr: 78, pot: 86 },
    ],
  },
  {
    id: 'tor', leagueId: 'SERIE_A_IT', name: 'Torino', shortName: 'TOR',
    primaryColor: '#7F1D1D', secondaryColor: '#FFFFFF', stadiumName: 'Olimpico Grande Torino',
    stadiumCapacity: 28177, expectation: 'MEIO_TABELA', rep: 76, formation: '3-5-2',
    stars: [
      { name: 'Samuele Ricci', age: 23, nat: 'Itália', pos: 'VOL', ovr: 81, pot: 86 },
      { name: 'Duván Zapata', age: 33, nat: 'Colômbia', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'udi', leagueId: 'SERIE_A_IT', name: 'Udinese', shortName: 'UDI',
    primaryColor: '#111827', secondaryColor: '#FFFFFF', stadiumName: 'Bluenergy Stadium',
    stadiumCapacity: 25144, expectation: 'MEIO_TABELA', rep: 75, formation: '3-5-2',
    stars: [
      { name: 'Lorenzo Lucca', age: 24, nat: 'Itália', pos: 'ATA', ovr: 79, pot: 84 },
    ],
  },
  {
    id: 'gen', leagueId: 'SERIE_A_IT', name: 'Genoa', shortName: 'GEN',
    primaryColor: '#B91C1C', secondaryColor: '#1E3A8A', stadiumName: 'Luigi Ferraris',
    stadiumCapacity: 36599, expectation: 'PERMANENCIA', rep: 74, formation: '4-3-3',
  },
  {
    id: 'cag', leagueId: 'SERIE_A_IT', name: 'Cagliari', shortName: 'CAG',
    primaryColor: '#991B1B', secondaryColor: '#1E3A8A', stadiumName: 'Unipol Domus',
    stadiumCapacity: 16416, expectation: 'PERMANENCIA', rep: 73, formation: '4-2-3-1',
  },
  {
    id: 'par', leagueId: 'SERIE_A_IT', name: 'Parma', shortName: 'PAR',
    primaryColor: '#FACC15', secondaryColor: '#1E3A8A', stadiumName: 'Ennio Tardini',
    stadiumCapacity: 22352, expectation: 'PERMANENCIA', rep: 73, formation: '4-2-3-1',
    stars: [
      { name: 'Zion Suzuki', age: 22, nat: 'Japão', pos: 'GOL', ovr: 78, pot: 85 },
    ],
  },
  {
    id: 'ver', leagueId: 'SERIE_A_IT', name: 'Hellas Verona', shortName: 'VER',
    primaryColor: '#1E40AF', secondaryColor: '#FACC15', stadiumName: 'Marcantonio Bentegodi',
    stadiumCapacity: 39211, expectation: 'PERMANENCIA', rep: 72, formation: '4-2-3-1',
  },
  {
    id: 'lec', leagueId: 'SERIE_A_IT', name: 'Lecce', shortName: 'LEC',
    primaryColor: '#EAB308', secondaryColor: '#DC2626', stadiumName: 'Via del Mare',
    stadiumCapacity: 31533, expectation: 'PERMANENCIA', rep: 72, formation: '4-3-3',
  },
  {
    id: 'com', leagueId: 'SERIE_A_IT', name: 'Como 1907', shortName: 'COM',
    primaryColor: '#0284C7', secondaryColor: '#FFFFFF', stadiumName: 'Giuseppe Sinigaglia',
    stadiumCapacity: 13602, expectation: 'MEIO_TABELA', rep: 75, formation: '4-2-3-1',
    stars: [
      { name: 'Nico Paz', age: 20, nat: 'Argentina', pos: 'MEI', ovr: 80, pot: 89, trait: 'Jovem Promessa' },
      { name: 'Assane Diao', age: 19, nat: 'Espanha', pos: 'ATA', ovr: 77, pot: 86 },
    ],
  },
  {
    id: 'emp', leagueId: 'SERIE_A_IT', name: 'Empoli', shortName: 'EMP',
    primaryColor: '#1D4ED8', secondaryColor: '#FFFFFF', stadiumName: 'Carlo Castellani',
    stadiumCapacity: 16284, expectation: 'PERMANENCIA', rep: 72, formation: '3-5-2',
  },
  {
    id: 'ven', leagueId: 'SERIE_A_IT', name: 'Venezia', shortName: 'VEN',
    primaryColor: '#EA580C', secondaryColor: '#16A34A', stadiumName: 'Pier Luigi Penzo',
    stadiumCapacity: 11150, expectation: 'PERMANENCIA', rep: 71, formation: '3-5-2',
  },
  {
    id: 'mnz', leagueId: 'SERIE_A_IT', name: 'Monza', shortName: 'MNZ',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'U-Power Stadium',
    stadiumCapacity: 16917, expectation: 'PERMANENCIA', rep: 72, formation: '3-5-2',
  },

  // ============== BUNDESLIGA (+12 para completar 18) ==============
  {
    id: 'scf', leagueId: 'BUNDESLIGA', name: 'SC Freiburg', shortName: 'SCF',
    primaryColor: '#DC2626', secondaryColor: '#111827', stadiumName: 'Europa-Park Stadion',
    stadiumCapacity: 34700, expectation: 'CONTINENTAL', rep: 78, formation: '4-2-3-1',
    stars: [
      { name: 'Vincenzo Grifo', age: 31, nat: 'Itália', pos: 'MEI', ovr: 80, trait: 'Maestro' },
    ],
  },
  {
    id: 'm05', leagueId: 'BUNDESLIGA', name: 'Mainz 05', shortName: 'M05',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'MEWA Arena',
    stadiumCapacity: 33305, expectation: 'MEIO_TABELA', rep: 76, formation: '3-5-2',
    stars: [
      { name: 'Jonathan Burkardt', age: 24, nat: 'Alemanha', pos: 'ATA', ovr: 80, pot: 85, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'bmg', leagueId: 'BUNDESLIGA', name: "Borussia M'gladbach", shortName: 'BMG',
    primaryColor: '#F8FAFC', secondaryColor: '#111827', stadiumName: 'Borussia-Park',
    stadiumCapacity: 54042, expectation: 'MEIO_TABELA', rep: 76, formation: '4-2-3-1',
    stars: [
      { name: 'Tim Kleindienst', age: 29, nat: 'Alemanha', pos: 'ATA', ovr: 80 },
    ],
  },
  {
    id: 'wob', leagueId: 'BUNDESLIGA', name: 'Wolfsburg', shortName: 'WOB',
    primaryColor: '#16A34A', secondaryColor: '#FFFFFF', stadiumName: 'Volkswagen Arena',
    stadiumCapacity: 28917, expectation: 'MEIO_TABELA', rep: 76, formation: '4-4-2',
    stars: [
      { name: 'Mohamed Amoura', age: 24, nat: 'Argélia', pos: 'ATA', ovr: 80, trait: 'Velocista' },
    ],
  },
  {
    id: 'svw', leagueId: 'BUNDESLIGA', name: 'Werder Bremen', shortName: 'SVW',
    primaryColor: '#15803D', secondaryColor: '#FFFFFF', stadiumName: 'Weserstadion',
    stadiumCapacity: 42100, expectation: 'MEIO_TABELA', rep: 75, formation: '3-5-2',
  },
  {
    id: 'fca', leagueId: 'BUNDESLIGA', name: 'FC Augsburg', shortName: 'FCA',
    primaryColor: '#DC2626', secondaryColor: '#15803D', stadiumName: 'WWK Arena',
    stadiumCapacity: 30660, expectation: 'PERMANENCIA', rep: 73, formation: '3-5-2',
  },
  {
    id: 'fcu', leagueId: 'BUNDESLIGA', name: 'Union Berlin', shortName: 'FCU',
    primaryColor: '#DC2626', secondaryColor: '#FACC15', stadiumName: 'Alte Försterei',
    stadiumCapacity: 22012, expectation: 'MEIO_TABELA', rep: 74, formation: '3-5-2',
  },
  {
    id: 'tsg', leagueId: 'BUNDESLIGA', name: 'Hoffenheim', shortName: 'TSG',
    primaryColor: '#0284C7', secondaryColor: '#FFFFFF', stadiumName: 'PreZero Arena',
    stadiumCapacity: 30150, expectation: 'MEIO_TABELA', rep: 75, formation: '4-2-3-1',
    stars: [
      { name: 'Andrej Kramaric', age: 33, nat: 'Croácia', pos: 'ATA', ovr: 80, trait: 'Decisivo' },
    ],
  },
  {
    id: 'stp', leagueId: 'BUNDESLIGA', name: 'St. Pauli', shortName: 'STP',
    primaryColor: '#78350F', secondaryColor: '#FFFFFF', stadiumName: 'Millerntor-Stadion',
    stadiumCapacity: 29546, expectation: 'PERMANENCIA', rep: 71, formation: '3-5-2',
  },
  {
    id: 'hdh', leagueId: 'BUNDESLIGA', name: 'Heidenheim', shortName: 'HDH',
    primaryColor: '#DC2626', secondaryColor: '#1E3A8A', stadiumName: 'Voith-Arena',
    stadiumCapacity: 15000, expectation: 'PERMANENCIA', rep: 72, formation: '4-2-3-1',
  },
  {
    id: 'ksv', leagueId: 'BUNDESLIGA', name: 'Holstein Kiel', shortName: 'KSV',
    primaryColor: '#1D4ED8', secondaryColor: '#DC2626', stadiumName: 'Holstein-Stadion',
    stadiumCapacity: 15034, expectation: 'PERMANENCIA', rep: 70, formation: '3-5-2',
  },
  {
    id: 'boc-de', leagueId: 'BUNDESLIGA', name: 'VfL Bochum', shortName: 'BOC',
    primaryColor: '#1E40AF', secondaryColor: '#FFFFFF', stadiumName: 'Vonovia Ruhrstadion',
    stadiumCapacity: 26000, expectation: 'PERMANENCIA', rep: 71, formation: '4-3-3',
  },

  // ============== LIGUE 1 FRANÇA (+14 para completar 18) ==============
  {
    id: 'ogc', leagueId: 'LIGUE_1', name: 'OGC Nice', shortName: 'NIC',
    primaryColor: '#DC2626', secondaryColor: '#111827', stadiumName: 'Allianz Riviera',
    stadiumCapacity: 36178, expectation: 'CONTINENTAL', rep: 78, formation: '3-5-2',
    stars: [
      { name: 'Marcin Bulka', age: 25, nat: 'Polônia', pos: 'GOL', ovr: 80, pot: 84 },
      { name: 'Evann Guessand', age: 23, nat: 'Costa do Marfim', pos: 'ATA', ovr: 79, pot: 84 },
    ],
  },
  {
    id: 'lyo', leagueId: 'LIGUE_1', name: 'Olympique Lyonnais', shortName: 'OL',
    primaryColor: '#FFFFFF', secondaryColor: '#1D4ED8', stadiumName: 'Groupama Stadium',
    stadiumCapacity: 59186, expectation: 'CONTINENTAL', rep: 80, formation: '4-2-3-1',
    stars: [
      { name: 'Lucas Perri', age: 27, nat: 'Brasil', pos: 'GOL', ovr: 80, pot: 83 },
      { name: 'Rayan Cherki', age: 21, nat: 'França', pos: 'MEI', ovr: 83, pot: 89, trait: 'Maestro' },
      { name: 'Alexandre Lacazette', age: 33, nat: 'França', pos: 'ATA', ovr: 81, trait: 'Artilheiro' },
    ],
  },
  {
    id: 'str', leagueId: 'LIGUE_1', name: 'RC Strasbourg', shortName: 'STR',
    primaryColor: '#0284C7', secondaryColor: '#FFFFFF', stadiumName: 'Stade de la Meinau',
    stadiumCapacity: 26109, expectation: 'MEIO_TABELA', rep: 75, formation: '3-5-2',
    stars: [
      { name: 'Andrey Santos', age: 20, nat: 'Brasil', pos: 'VOL', ovr: 80, pot: 88, trait: 'Jovem Promessa' },
    ],
  },
  {
    id: 'len', leagueId: 'LIGUE_1', name: 'RC Lens', shortName: 'LEN',
    primaryColor: '#EAB308', secondaryColor: '#DC2626', stadiumName: 'Bollaert-Delelis',
    stadiumCapacity: 38223, expectation: 'MEIO_TABELA', rep: 77, formation: '3-5-2',
    stars: [
      { name: 'Brice Samba', age: 30, nat: 'França', pos: 'GOL', ovr: 80 },
    ],
  },
  {
    id: 'bre-fr', leagueId: 'LIGUE_1', name: 'Stade Brestois', shortName: 'SB29',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'Francis-Le Blé',
    stadiumCapacity: 15220, expectation: 'MEIO_TABELA', rep: 76, formation: '4-3-3',
  },
  {
    id: 'ren', leagueId: 'LIGUE_1', name: 'Stade Rennais', shortName: 'REN',
    primaryColor: '#DC2626', secondaryColor: '#111827', stadiumName: 'Roazhon Park',
    stadiumCapacity: 29778, expectation: 'MEIO_TABELA', rep: 76, formation: '4-2-3-1',
    stars: [
      { name: 'Arnaud Kalimuendo', age: 22, nat: 'França', pos: 'ATA', ovr: 79, pot: 84 },
    ],
  },
  {
    id: 'tou', leagueId: 'LIGUE_1', name: 'Toulouse', shortName: 'TFC',
    primaryColor: '#7E22CE', secondaryColor: '#FFFFFF', stadiumName: 'Stadium de Toulouse',
    stadiumCapacity: 33150, expectation: 'MEIO_TABELA', rep: 74, formation: '3-5-2',
  },
  {
    id: 'aux', leagueId: 'LIGUE_1', name: 'AJ Auxerre', shortName: 'AJA',
    primaryColor: '#FFFFFF', secondaryColor: '#0284C7', stadiumName: 'Abbé-Deschamps',
    stadiumCapacity: 18541, expectation: 'PERMANENCIA', rep: 72, formation: '3-5-2',
  },
  {
    id: 'nan', leagueId: 'LIGUE_1', name: 'FC Nantes', shortName: 'FCN',
    primaryColor: '#EAB308', secondaryColor: '#15803D', stadiumName: 'La Beaujoire',
    stadiumCapacity: 35322, expectation: 'PERMANENCIA', rep: 73, formation: '4-3-3',
  },
  {
    id: 'ang', leagueId: 'LIGUE_1', name: 'Angers SCO', shortName: 'SCO',
    primaryColor: '#111827', secondaryColor: '#FFFFFF', stadiumName: 'Raymond Kopa',
    stadiumCapacity: 19350, expectation: 'PERMANENCIA', rep: 71, formation: '4-2-3-1',
  },
  {
    id: 'rei', leagueId: 'LIGUE_1', name: 'Stade de Reims', shortName: 'SDR',
    primaryColor: '#DC2626', secondaryColor: '#FFFFFF', stadiumName: 'Auguste-Delaune',
    stadiumCapacity: 21029, expectation: 'MEIO_TABELA', rep: 74, formation: '4-3-3',
  },
  {
    id: 'ste', leagueId: 'LIGUE_1', name: 'Saint-Étienne', shortName: 'ASSE',
    primaryColor: '#16A34A', secondaryColor: '#FFFFFF', stadiumName: 'Geoffroy-Guichard',
    stadiumCapacity: 41965, expectation: 'PERMANENCIA', rep: 72, formation: '4-3-3',
  },
  {
    id: 'leh', leagueId: 'LIGUE_1', name: 'Le Havre', shortName: 'HAC',
    primaryColor: '#0284C7', secondaryColor: '#1E3A8A', stadiumName: 'Stade Océane',
    stadiumCapacity: 25178, expectation: 'PERMANENCIA', rep: 71, formation: '4-4-2',
  },
  {
    id: 'mtp', leagueId: 'LIGUE_1', name: 'Montpellier', shortName: 'MHSC',
    primaryColor: '#EA580C', secondaryColor: '#1E3A8A', stadiumName: 'Stade de la Mosson',
    stadiumCapacity: 22000, expectation: 'PERMANENCIA', rep: 72, formation: '4-2-3-1',
  },
];

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr: string) {
  let s = seededHash(seedStr) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function pickNationality(defaultNat: string, rng: () => number, allowForeignRatio = 0.25): string {
  if (rng() > allowForeignRatio) return defaultNat;
  const pool =
    defaultNat === 'Brasil'
      ? ['Argentina', 'Uruguai', 'Colômbia', 'Paraguai', 'Brasil']
      : ['Brasil', 'França', 'Argentina', 'Espanha', 'Portugal', 'Holanda', 'Inglaterra', 'Alemanha', 'Itália'];
  return pool[Math.floor(rng() * pool.length)];
}

export function generateRealisticName(
  nat: string,
  rng: () => number,
  usedNames: Set<string>
): string {
  const bank = NAME_BANKS[nat] ?? NAME_BANKS.Brasil;
  for (let attempt = 0; attempt < 14; attempt++) {
    const fn = bank.first[Math.floor(rng() * bank.first.length)];
    const ln = bank.last[Math.floor(rng() * bank.last.length)];
    const full = `${fn} ${ln}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  const fn = bank.first[Math.floor(rng() * bank.first.length)];
  const ln1 = bank.last[Math.floor(rng() * bank.last.length)];
  const ln2 = bank.last[Math.floor(rng() * bank.last.length)];
  const fallback = `${fn} ${ln1} ${ln2}`;
  usedNames.add(fallback);
  return fallback;
}

const AGENT_AGENCIES = [
  'Bertolucci Sports',
  'Gestifute (Jorge Mendes)',
  'CAA Stellar',
  'Roc Nation Sports',
  'Wasserman Football',
  'Unique Sports Group',
  'Think Ball & Sports',
  'Tena Sports',
  'Pimenta Agency',
  '4ComM Assessoria',
  'You First Sports',
  'LIAN Sports Group',
];

export function pickAgentName(seedStr: string): string {
  return AGENT_AGENCIES[seededHash(seedStr) % AGENT_AGENCIES.length];
}

export function deriveReleaseClause(
  marketValue: number,
  ovr: number,
  leagueId: LeagueId
): number {
  const mult =
    leagueId === 'LA_LIGA'
      ? ovr >= 86
        ? 4.2
        : 2.8
      : ovr >= 86
        ? 2.5
        : 1.85;
  return Math.max(2_500_000, Math.round((marketValue * mult) / 500_000) * 500_000);
}

/**
 * Calibrates Market Value (R$) & Annual Wage (R$/ano):
 * - Youth (BASE): R$ 500 mil – R$ 5M | Salário: R$ 120 mil – R$ 600 mil/ano
 * - Brasileirão Starters (74-83): R$ 8M – R$ 40M | Salário: R$ 2M – R$ 8M/ano
 * - European Stars (86+): R$ 200M+ | Salário: R$ 30M – R$ 100M/ano
 */
export function computeRealisticPlayerFinances(params: {
  ovr: number;
  pot: number;
  age: number;
  leagueId?: LeagueId;
  squadTier?: SquadTier;
}): { marketValue: number; wage: number; releaseClause: number } {
  const { ovr, pot, age, leagueId = 'BRASILEIRAO_A', squadTier = 'PRINCIPAL' } = params;
  const isBrazil = leagueId === 'BRASILEIRAO_A' || leagueId === 'BRASILEIRAO_B';

  if (squadTier === 'BASE') {
    const potBonus = Math.max(0, pot - 74) * 165_000;
    const ovrBonus = Math.max(0, ovr - 53) * 120_000;
    const marketValue = clamp(
      Math.round((550_000 + ovrBonus + potBonus) / 100_000) * 100_000,
      500_000,
      5_000_000
    );
    const wage = clamp(
      Math.round((120_000 + Math.max(0, ovr - 53) * 20_000 + Math.max(0, pot - 75) * 6_000) / 10_000) * 10_000,
      120_000,
      600_000
    );
    return {
      marketValue,
      wage,
      releaseClause: deriveReleaseClause(marketValue, ovr, leagueId),
    };
  }

  const ageMult =
    age <= 21 ? 1.24 : age <= 25 ? 1.15 : age <= 28 ? 1.0 : age <= 31 ? 0.72 : 0.45;
  const potPremium = Math.max(0, pot - ovr) * (isBrazil ? 850_000 : 2_400_000);

  let marketValue = 8_000_000;
  let annualWage = 2_000_000;

  if (isBrazil) {
    // Brasileirão starters (72-83): R$ 8M - R$ 40M; elite stars (84+): up to R$ 85M
    const baseVal =
      ovr >= 84
        ? 42_000_000 + (ovr - 84) * 12_000_000
        : 6_500_000 + Math.pow(Math.max(0, ovr - 68), 1.48) * 950_000;
    marketValue = clamp(
      Math.round(((baseVal + potPremium) * ageMult) / 500_000) * 500_000,
      3_500_000,
      95_000_000
    );
    const baseWage =
      ovr >= 84
        ? 8_200_000 + (ovr - 84) * 2_400_000
        : 1_800_000 + Math.pow(Math.max(0, ovr - 68), 1.38) * 195_000;
    annualWage = clamp(
      Math.round((baseWage * (age >= 33 ? 0.85 : 1)) / 100_000) * 100_000,
      1_200_000,
      18_000_000
    );
  } else {
    // European Leagues:
    // OVR 86+: R$ 200M+ market value, R$ 30M - R$ 100M annual wage
    // OVR 72-85: R$ 8M - R$ 175M market value, R$ 2.5M - R$ 28M annual wage
    if (ovr >= 86) {
      const superBase = 215_000_000 + Math.pow(ovr - 85, 1.75) * 32_000_000;
      marketValue = clamp(
        Math.round(((superBase + potPremium * 1.4) * Math.max(0.55, ageMult)) / 1_000_000) * 1_000_000,
        200_000_000,
        980_000_000
      );
      const superWage = 31_000_000 + (ovr - 86) * 11_500_000;
      annualWage = clamp(
        Math.round(superWage / 500_000) * 500_000,
        30_000_000,
        100_000_000
      );
    } else {
      const midBase = 5_500_000 + Math.pow(Math.max(0, ovr - 66), 1.72) * 1_250_000;
      marketValue = clamp(
        Math.round(((midBase + potPremium) * ageMult) / 500_000) * 500_000,
        4_000_000,
        190_000_000
      );
      const midWage = 1_600_000 + Math.pow(Math.max(0, ovr - 66), 1.56) * 310_000;
      annualWage = clamp(
        Math.round(midWage / 100_000) * 100_000,
        1_200_000,
        28_500_000
      );
    }
  }

  return {
    marketValue,
    wage: annualWage,
    releaseClause: deriveReleaseClause(marketValue, ovr, leagueId),
  };
}

export function recalculateDynamicMarketValue(
  player: Player,
  leagueId?: LeagueId
): number {
  const base = computeRealisticPlayerFinances({
    ovr: player.ovr,
    pot: player.pot,
    age: player.age,
    leagueId,
    squadTier: player.squadTier ?? 'PRINCIPAL',
  }).marketValue;
  const g = player.seasonStats?.goals ?? 0;
  const a = player.seasonStats?.assists ?? 0;
  const apps = player.seasonStats?.apps ?? 0;
  const avgRating = apps > 0 ? (player.seasonStats.ratingSum / apps) : 7.0;
  const perfBonus =
    1 +
    Math.min(0.28, g * 0.015 + a * 0.01 + Math.max(-0.12, (avgRating - 6.8) * 0.08));
  const stepRound = base >= 50_000_000 ? 1_000_000 : 100_000;
  return Math.max(400_000, Math.round((base * perfBonus) / stepRound) * stepRound);
}

const PAST_CLUBS_BY_REGION: Record<string, string[]> = {
  Brasil: ['Atlético-GO', 'Coritiba', 'Goiás', 'Ponte Preta', 'Athletico-PR', 'América-MG'],
  Europe: ['Porto', 'Benfica', 'Ajax', 'PSV', 'Salzburg', 'Sporting', 'Lille', 'Monaco', 'Lyon', 'Anderlecht'],
};

export function generatePlayerCareerHistory(params: {
  playerName: string;
  age: number;
  pos: Position;
  ovr: number;
  clubName: string;
  leagueId: LeagueId;
  squadTier: SquadTier;
  marketValue: number;
  rng: () => number;
}): PlayerCareerEntry[] {
  const { age, pos, ovr, clubName, leagueId, squadTier, marketValue, rng } = params;
  if (squadTier === 'BASE' || age <= 18) {
    return [
      {
        season: '2025/26',
        clubName: `${clubName} Sub-20`,
        apps: 14 + Math.floor(rng() * 14),
        goals: pos === 'GOL' ? 0 : pos === 'ATA' ? 6 + Math.floor(rng() * 9) : Math.floor(rng() * 5),
        assists: pos === 'GOL' ? 0 : 2 + Math.floor(rng() * 6),
        transferFee: 0,
      },
    ];
  }

  const isBrazil = leagueId === 'BRASILEIRAO_A' || leagueId === 'BRASILEIRAO_B';
  const pool = isBrazil ? PAST_CLUBS_BY_REGION.Brasil : PAST_CLUBS_BY_REGION.Europe;
  const prevClub = rng() > 0.42 ? pool[Math.floor(rng() * pool.length)] : clubName;
  const arrivedFee =
    prevClub !== clubName
      ? Math.round((marketValue * (0.45 + rng() * 0.45)) / 500_000) * 500_000
      : 0;

  const mkStats = (factor: number) => {
    const apps = clamp(18 + Math.floor(rng() * 19) * factor, 10, 42);
    const goals =
      pos === 'GOL'
        ? 0
        : pos === 'ATA'
          ? Math.round((ovr - 62) * (0.35 + rng() * 0.45))
          : pos === 'MEI'
            ? Math.round((ovr - 64) * (0.18 + rng() * 0.28))
            : Math.floor(rng() * 4);
    const assists =
      pos === 'GOL'
        ? 0
        : pos === 'MEI' || pos === 'LAT'
          ? Math.round((ovr - 64) * (0.2 + rng() * 0.3))
          : Math.floor(rng() * 5);
    return { apps, goals: Math.max(0, goals), assists: Math.max(0, assists) };
  };

  const s1 = mkStats(0.9);
  const s2 = mkStats(1.0);

  if (age <= 21) {
    return [
      { season: '2024/25', clubName: prevClub, ...s1, transferFee: 0 },
      { season: '2025/26', clubName, ...s2, transferFee: arrivedFee },
    ];
  }
  const s0 = mkStats(0.85);
  return [
    { season: '2023/24', clubName: prevClub, ...s0, transferFee: 0 },
    { season: '2024/25', clubName: prevClub, ...s1, transferFee: 0 },
    { season: '2025/26', clubName, ...s2, transferFee: arrivedFee },
  ];
}

export function createGeneratedPlayer(params: {
  id: string;
  name: string;
  age: number;
  nat: string;
  pos: Position;
  ovr: number;
  pot: number;
  hiddenPotential: number;
  clubId: string;
  clubName?: string;
  leagueId: LeagueId;
  squadTier: SquadTier;
  isHomegrown: boolean;
  rng: () => number;
  trait?: string;
}): Player {
  const { id, name, age, nat, pos, ovr, pot, hiddenPotential, clubId, clubName, leagueId, squadTier, isHomegrown, rng, trait } = params;
  const footRoll = rng();
  const preferredFoot: PreferredFoot =
    footRoll < 0.68 ? 'Destro' : footRoll < 0.94 ? 'Canhoto' : 'Ambidestro';

  const attrs: PlayerAttributes = {
    pace: clamp(pos === 'LAT' || pos === 'ATA' ? ovr + 4 : pos === 'GOL' ? ovr - 22 : ovr - 1, 42, 96),
    shooting: clamp(pos === 'ATA' ? ovr + 5 : pos === 'MEI' ? ovr + 1 : pos === 'ZAG' || pos === 'GOL' ? ovr - 25 : ovr - 8, 30, 96),
    passing: clamp(pos === 'MEI' || pos === 'VOL' ? ovr + 5 : pos === 'GOL' ? ovr - 12 : ovr - 2, 42, 96),
    dribbling: clamp(pos === 'MEI' || pos === 'ATA' ? ovr + 4 : pos === 'ZAG' ? ovr - 14 : pos === 'GOL' ? ovr - 28 : ovr, 35, 96),
    defending: clamp(pos === 'ZAG' || pos === 'VOL' ? ovr + 6 : pos === 'LAT' ? ovr + 2 : pos === 'ATA' ? ovr - 28 : ovr - 10, 28, 96),
    physical: clamp(pos === 'ZAG' || pos === 'VOL' ? ovr + 4 : ovr - 1, 48, 95),
    gk: clamp(pos === 'GOL' ? ovr + 4 : 20, 15, 95),
  };

  const { marketValue, wage, releaseClause } = computeRealisticPlayerFinances({
    ovr,
    pot,
    age,
    leagueId,
    squadTier,
  });
  const contractYears = age >= 32 ? 2 : squadTier === 'BASE' ? 3 : 4;
  const contractEndYear = 2026 + contractYears;

  return {
    id,
    name,
    age,
    nationality: nat,
    position: pos,
    secondaryPosition: deriveSecondaryPosition(pos, name.length + age),
    preferredFoot,
    squadTier,
    hiddenPotential,
    isHomegrown,
    releaseClause,
    contractEndYear,
    agentName: pickAgentName(`${id}:${name}`),
    careerHistory: generatePlayerCareerHistory({
      playerName: name,
      age,
      pos,
      ovr,
      clubName: clubName ?? clubId.toUpperCase(),
      leagueId,
      squadTier,
      marketValue,
      rng,
    }),
    ovr,
    pot,
    attributes: attrs,
    fmAttributes: deriveFmAttributes(pos, ovr, attrs),
    stamina: 92,
    sharpness: squadTier === 'BASE' ? 68 : 75,
    fatigue: 10,
    individualTraining: 'PADRAO',
    morale: 80,
    form: 7.0,
    marketValue,
    wage,
    contractYears,
    clubId,
    transferListed: false,
    askingPrice: Math.round((marketValue * 1.18) / 100_000) * 100_000,
    trait,
    seasonStats: { apps: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ratingSum: 0 },
    suspendedMatches: 0,
    injuredMatches: 0,
  };
}

/**
 * Generates deep Senior (25 players) and Sub-20/23 Youth (16 players) depth for a club.
 */
export function generateClubDepthPlayers(params: {
  clubId: string;
  clubName?: string;
  leagueId: LeagueId;
  clubRep: number;
  existingPlayers: Player[];
  usedNames: Set<string>;
}): Player[] {
  const { clubId, clubName, leagueId, clubRep, existingPlayers, usedNames } = params;
  const rng = makeRng(`depth-${clubId}-${leagueId}`);
  const domesticNat = LEAGUE_COUNTRY_MAP[leagueId] ?? 'Brasil';
  const generated: Player[] = [];

  // Target 25 senior players total
  const seniorTarget: Position[] = [
    'GOL', 'GOL', 'GOL',
    'ZAG', 'ZAG', 'ZAG', 'ZAG', 'ZAG',
    'LAT', 'LAT', 'LAT', 'LAT',
    'VOL', 'VOL', 'VOL', 'VOL',
    'MEI', 'MEI', 'MEI', 'MEI', 'MEI',
    'ATA', 'ATA', 'ATA', 'ATA',
  ];

  const existingCounts: Record<Position, number> = { GOL: 0, ZAG: 0, LAT: 0, VOL: 0, MEI: 0, ATA: 0 };
  for (const p of existingPlayers) {
    existingCounts[p.position] += 1;
    // Annotate & calibrate existing real stars with Transfermarkt/Playmakerstats fields
    const cal = computeRealisticPlayerFinances({
      ovr: p.ovr,
      pot: p.pot,
      age: p.age,
      leagueId,
      squadTier: 'PRINCIPAL',
    });
    p.squadTier = 'PRINCIPAL';
    p.preferredFoot = p.preferredFoot ?? (rng() < 0.72 ? 'Destro' : 'Canhoto');
    p.hiddenPotential = p.hiddenPotential ?? clamp(p.pot * 2, 100, 198);
    p.isHomegrown = p.isHomegrown ?? (p.nationality === domesticNat || p.age <= 21);
    p.marketValue = cal.marketValue;
    p.wage = cal.wage;
    p.askingPrice = Math.round((cal.marketValue * (p.transferListed ? 0.92 : 1.18)) / 100_000) * 100_000;
    p.releaseClause = cal.releaseClause;
    p.contractEndYear = p.contractEndYear ?? (2026 + (p.contractYears || 3));
    p.agentName = p.agentName ?? pickAgentName(`${p.id}:${p.name}`);
    p.careerHistory =
      p.careerHistory ??
      generatePlayerCareerHistory({
        playerName: p.name,
        age: p.age,
        pos: p.position,
        ovr: p.ovr,
        clubName: clubName ?? clubId.toUpperCase(),
        leagueId,
        squadTier: 'PRINCIPAL',
        marketValue: cal.marketValue,
        rng,
      });
  }

  let sIdx = 0;
  for (const pos of seniorTarget) {
    const needed = seniorTarget.filter((x) => x === pos).length;
    if (existingCounts[pos] < needed) {
      existingCounts[pos] += 1;
      sIdx += 1;
      const nat = pickNationality(domesticNat, rng, leagueId === 'PREMIER_LEAGUE' ? 0.32 : 0.2);
      const name = generateRealisticName(nat, rng, usedNames);
      const age = 20 + Math.floor(rng() * 13);
      const ovr = clamp(clubRep - 5 + Math.floor(rng() * 7), 65, 84);
      const pot = clamp(age <= 23 ? ovr + 5 + Math.floor(rng() * 6) : ovr + 1, ovr, 91);
      const pa = clamp(pot * 2 - 2 + Math.floor(rng() * 5), 110, 188);
      generated.push(
        createGeneratedPlayer({
          id: `p-${clubId}-s${sIdx}`,
          name,
          age,
          nat,
          pos,
          ovr,
          pot,
          hiddenPotential: pa,
          clubId,
          clubName,
          leagueId,
          squadTier: 'PRINCIPAL',
          isHomegrown: nat === domesticNat,
          rng,
        })
      );
    }
  }

  // Ensure at least 25 senior players
  while (existingPlayers.length + generated.length < 25) {
    sIdx += 1;
    const positions: Position[] = ['ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
    const pos = positions[sIdx % positions.length];
    const nat = domesticNat;
    const ovr = clamp(clubRep - 5 + Math.floor(rng() * 5), 65, 82);
    const pot = clamp(ovr + 5, ovr, 88);
    generated.push(
      createGeneratedPlayer({
        id: `p-${clubId}-s${sIdx}`,
        name: generateRealisticName(nat, rng, usedNames),
        age: 21 + Math.floor(rng() * 8),
        nat,
        pos,
        ovr,
        pot,
        hiddenPotential: pot * 2,
        clubId,
        clubName,
        leagueId,
        squadTier: 'PRINCIPAL',
        isHomegrown: true,
        rng,
      })
    );
  }

  // Generate 16 Youth Squad players (Sub-20 / Sub-23, aged 16-21)
  const youthLayout: Position[] = [
    'GOL', 'GOL',
    'ZAG', 'ZAG', 'ZAG',
    'LAT', 'LAT', 'LAT',
    'VOL', 'VOL',
    'MEI', 'MEI', 'MEI',
    'ATA', 'ATA', 'ATA',
  ];
  youthLayout.forEach((pos, yIdx) => {
    const nat = pickNationality(domesticNat, rng, 0.12);
    const name = generateRealisticName(nat, rng, usedNames);
    const age = 16 + (yIdx % 6); // 16 to 21
    const baseAcademyFloor = clamp(clubRep - 19, 55, 70);
    const ovr = clamp(baseAcademyFloor + Math.floor(rng() * 7), 55, 73);
    const paRoll = rng();
    const hiddenPotential = clamp(
      paRoll > 0.88
        ? 162 + Math.floor(rng() * 30) // Wonderkid (162-191 PA)
        : paRoll > 0.55
          ? 136 + Math.floor(rng() * 26) // Good prospect (136-161 PA)
          : 108 + Math.floor(rng() * 28), // Squad prospect (108-135 PA)
      100,
      195
    );
    const pot = clamp(Math.round(hiddenPotential / 2), ovr + 4, 96);
    generated.push(
      createGeneratedPlayer({
        id: `p-${clubId}-y${yIdx + 1}`,
        name,
        age,
        nat,
        pos,
        ovr,
        pot,
        hiddenPotential,
        clubId,
        clubName,
        leagueId,
        squadTier: 'BASE',
        isHomegrown: true,
        rng,
        trait: hiddenPotential >= 170 ? 'Joia da Base' : undefined,
      })
    );
  });

  return generated;
}

export function generateClubStaff(
  clubId: string,
  leagueId: LeagueId,
  clubRep: number,
  usedNames: Set<string>
): StaffMember[] {
  const rng = makeRng(`staff-${clubId}-${leagueId}`);
  const domesticNat = LEAGUE_COUNTRY_MAP[leagueId] ?? 'Brasil';
  const roles: StaffRole[] = [
    'AUXILIAR_TECNICO',
    'PREPARADOR_FISICO',
    'TREINADOR_GOLEIROS',
    'OLHEIRO_CHEFE',
    'CHEFE_MEDICO',
  ];
  const baseAttr = clamp(Math.round((clubRep - 45) / 2.6), 9, 17);

  return roles.map((role, idx) => {
    const nat = pickNationality(domesticNat, rng, 0.25);
    const name = generateRealisticName(nat, rng, usedNames);
    const boost = (matchRole: StaffRole) =>
      role === matchRole ? clamp(baseAttr + 2 + Math.floor(rng() * 3), 10, 20) : clamp(baseAttr - 2 + Math.floor(rng() * 4), 7, 19);

    return {
      id: `stf-${clubId}-${idx + 1}`,
      name,
      age: 36 + Math.floor(rng() * 22),
      nationality: nat,
      role,
      wage: Math.round(((baseAttr * 165_000 + clubRep * 14_000) / 50_000)) * 50_000,
      reputation: clamp(clubRep - 4 + Math.floor(rng() * 8), 50, 96),
      clubId,
      loyalToManagerId: null,
      attributes: {
        tacticalCoaching: boost('AUXILIAR_TECNICO'),
        fitnessCoaching: Math.max(boost('PREPARADOR_FISICO'), boost('CHEFE_MEDICO')),
        judgingPotential: boost('OLHEIRO_CHEFE'),
        judgingAbility: role === 'OLHEIRO_CHEFE' || role === 'AUXILIAR_TECNICO' ? clamp(baseAttr + 2, 10, 20) : clamp(baseAttr, 8, 18),
        motivation: clamp(baseAttr + Math.floor(rng() * 4) - 1, 9, 20),
      },
    };
  });
}

export function generateFreeAgentStaffPool(usedNames: Set<string>): StaffMember[] {
  const rng = makeRng('free-agent-staff-pool-2026');
  const roles: StaffRole[] = [
    'AUXILIAR_TECNICO',
    'PREPARADOR_FISICO',
    'TREINADOR_GOLEIROS',
    'OLHEIRO_CHEFE',
    'CHEFE_MEDICO',
  ];
  const nats = ['Brasil', 'Inglaterra', 'Espanha', 'Itália', 'Alemanha', 'França', 'Argentina'];
  const pool: StaffMember[] = [];

  for (let i = 0; i < 25; i++) {
    const role = roles[i % roles.length];
    const nat = nats[i % nats.length];
    const tier = 12 + (i % 8); // 12 to 19 specialty rating
    const sec = 10 + ((i * 3) % 7);
    pool.push({
      id: `stf-free-${i + 1}`,
      name: generateRealisticName(nat, rng, usedNames),
      age: 35 + (i % 24),
      nationality: nat,
      role,
      wage: Math.round(((tier * 220_000) / 50_000)) * 50_000,
      reputation: clamp(58 + tier * 2, 60, 96),
      clubId: null,
      loyalToManagerId: null,
      attributes: {
        tacticalCoaching: role === 'AUXILIAR_TECNICO' || role === 'TREINADOR_GOLEIROS' ? tier : sec,
        fitnessCoaching: role === 'PREPARADOR_FISICO' || role === 'CHEFE_MEDICO' ? tier : sec,
        judgingPotential: role === 'OLHEIRO_CHEFE' ? tier : sec,
        judgingAbility: role === 'OLHEIRO_CHEFE' || role === 'AUXILIAR_TECNICO' ? tier : sec,
        motivation: clamp(sec + 2, 10, 20),
      },
    });
  }
  return pool;
}

export function runAnnualYouthIntake(room: RoomState): void {
  if (room.youthIntakeDoneSeason === room.season) return;
  room.youthIntakeDoneSeason = room.season;

  const usedNames = new Set(Object.values(room.players).map((p) => p.name));
  const positions: Position[] = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];

  for (const club of Object.values(room.clubs)) {
    const rng = makeRng(`intake-${room.season}-${club.id}`);
    const domesticNat = LEAGUE_COUNTRY_MAP[club.leagueId] ?? 'Brasil';
    const clubRep = club.reputation ?? 75;
    let bestGem: Player | null = null;

    const intakeCount = 3;
    for (let i = 0; i < intakeCount; i++) {
      const pos = positions[Math.floor(rng() * positions.length)];
      const age = 15 + Math.floor(rng() * 3); // 15-17
      const ovr = clamp(54 + Math.floor((clubRep - 65) / 3) + Math.floor(rng() * 7), 53, 69);
      const hiddenPotential = clamp(
        i === 0 ? 155 + Math.floor(rng() * 39) : 115 + Math.floor(rng() * 48),
        110,
        196
      );
      const pot = clamp(Math.round(hiddenPotential / 2), ovr + 6, 97);
      const p = createGeneratedPlayer({
        id: `p-${club.id}-int${room.season}-${i + 1}`,
        name: generateRealisticName(domesticNat, rng, usedNames),
        age,
        nat: domesticNat,
        pos,
        ovr,
        pot,
        hiddenPotential,
        clubId: club.id,
        clubName: club.name,
        leagueId: club.leagueId,
        squadTier: 'BASE',
        isHomegrown: true,
        rng,
        trait: hiddenPotential >= 175 ? 'Geração de Ouro' : 'Fornada ' + (2025 + room.season),
      });
      room.players[p.id] = p;
      if (!bestGem || (p.hiddenPotential ?? 0) > (bestGem.hiddenPotential ?? 0)) {
        bestGem = p;
      }
    }

    if (club.managerId && bestGem) {
      room.news.unshift({
        id: `news-intake-${club.id}-${room.season}-${Date.now()}`,
        timestamp: Date.now(),
        type: 'BASE',
        text: `FORNADA DE JOVENS (${club.shortName}): ${bestGem.name} (${bestGem.age} anos, ${bestGem.position}) chegou ao Sub-20 como grande promessa da academia!`,
      });
    }
  }
  room.news = room.news.slice(0, 40);
}

/**
 * Builds all 23 Official Competitions:
 * - 5 Brazilian Estaduais / Regionais (Paulistão, Carioca, Mineiro, Gaúcho, Copa do Nordeste)
 * - 6 National Cups (Copa do Brasil, FA Cup, Copa del Rey, Coppa Italia, DFB-Pokal, Coupe de France)
 * - 1 League Cup (EFL Cup / Carabao Cup)
 * - 6 Supercups (Supercopa do Brasil, Community Shield, Supercopa de España, Supercoppa Italiana, DFL-Supercup, Trophée des Champions)
 * - 5 Continental Cups (Champions League, Europa League, Conference League, Libertadores, Sul-Americana)
 */
export function buildInitialCupsAndFixtures(clubs: Record<string, Club>): {
  cups: Record<string, CupInfo>;
  cupFixtures: Fixture[];
} {
  const cups: Record<string, CupInfo> = {};
  const cupFixtures: Fixture[] = [];

  const pickTop = (lid: LeagueId, count: number, offset = 0) =>
    Object.values(clubs)
      .filter((c) => c.leagueId === lid)
      .sort((a, b) => (b.reputation ?? 75) - (a.reputation ?? 75) || b.budget - a.budget)
      .slice(offset, offset + count)
      .map((c) => c.id);

  const registerKnockoutCup = (cfg: {
    id: CupId;
    name: string;
    country: string;
    isContinental: boolean;
    cupCategory: CupCategory;
    leagueId?: LeagueId;
    participants: string[];
    byeClubIds?: string[];
  }) => {
    const activeIds = cfg.participants.filter((id) => Boolean(clubs[id]));
    const byes = (cfg.byeClubIds ?? []).filter((id) => Boolean(clubs[id]));
    const playInCount = activeIds.length - byes.length;
    const totalTeams = activeIds.length;
    const stage: CupStage =
      totalTeams > 8 ? 'OITAVAS' : totalTeams > 4 ? 'QUARTAS' : totalTeams > 2 ? 'SEMI' : 'FINAL';

    cups[cfg.id] = {
      id: cfg.id,
      name: cfg.name,
      country: cfg.country,
      isContinental: cfg.isContinental,
      cupCategory: cfg.cupCategory,
      leagueId: cfg.leagueId,
      stage,
      stageRound: 1,
      participantIds: activeIds,
      byeClubIds: byes,
      championClubId: null,
    };

    const playInClubs = activeIds.filter((id) => !byes.includes(id));
    for (let i = 0; i < Math.floor(playInClubs.length / 2); i++) {
      const home = playInClubs[i];
      const away = playInClubs[playInClubs.length - 1 - i];
      if (!home || !away) continue;
      cupFixtures.push({
        id: `cup-${cfg.id}-r1-${i}`,
        leagueId: cfg.id,
        cupId: cfg.id,
        stage,
        round: 1,
        homeClubId: home,
        awayClubId: away,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    }
    void playInCount;
  };

  // 1. 6 National Cups (16 clubs each)
  const nationalConfigs: Array<{ id: CupId; name: string; country: string; leagueId: LeagueId }> = [
    { id: 'COPA_BRASIL', name: 'Copa do Brasil', country: 'Brasil', leagueId: 'BRASILEIRAO_A' },
    { id: 'FA_CUP', name: 'FA Cup', country: 'Inglaterra', leagueId: 'PREMIER_LEAGUE' },
    { id: 'COPA_DEL_REY', name: 'Copa del Rey', country: 'Espanha', leagueId: 'LA_LIGA' },
    { id: 'COPPA_ITALIA', name: 'Coppa Italia', country: 'Itália', leagueId: 'SERIE_A_IT' },
    { id: 'DFB_POKAL', name: 'DFB-Pokal', country: 'Alemanha', leagueId: 'BUNDESLIGA' },
    { id: 'COUPE_DE_FRANCE', name: 'Coupe de France', country: 'França', leagueId: 'LIGUE_1' },
  ];
  for (const cfg of nationalConfigs) {
    registerKnockoutCup({
      ...cfg,
      isContinental: false,
      cupCategory: 'COPA_NACIONAL',
      participants: pickTop(cfg.leagueId, 16),
    });
  }

  // 2. EFL Cup / Carabao Cup (England League Cup - 16 clubs)
  registerKnockoutCup({
    id: 'EFL_CUP',
    name: 'Carabao Cup (EFL Cup)',
    country: 'Inglaterra',
    isContinental: false,
    cupCategory: 'COPA_LIGA',
    leagueId: 'PREMIER_LEAGUE',
    participants: pickTop('PREMIER_LEAGUE', 16),
  });

  // 3. 6 National Supercups
  const supercupConfigs: Array<{
    id: CupId;
    name: string;
    country: string;
    leagueId: LeagueId;
    size: 2 | 4;
  }> = [
    { id: 'SUPERCOPA_BRASIL', name: 'Supercopa do Brasil', country: 'Brasil', leagueId: 'BRASILEIRAO_A', size: 2 },
    { id: 'COMMUNITY_SHIELD', name: 'FA Community Shield', country: 'Inglaterra', leagueId: 'PREMIER_LEAGUE', size: 2 },
    { id: 'SUPERCOPA_ESPANA', name: 'Supercopa de España', country: 'Espanha', leagueId: 'LA_LIGA', size: 4 },
    { id: 'SUPERCOPPA_ITALIANA', name: 'Supercoppa Italiana', country: 'Itália', leagueId: 'SERIE_A_IT', size: 4 },
    { id: 'DFL_SUPERCUP', name: 'DFL-Supercup', country: 'Alemanha', leagueId: 'BUNDESLIGA', size: 2 },
    { id: 'TROPHEE_CHAMPIONS', name: 'Trophée des Champions', country: 'França', leagueId: 'LIGUE_1', size: 2 },
  ];
  for (const sc of supercupConfigs) {
    registerKnockoutCup({
      id: sc.id,
      name: sc.name,
      country: sc.country,
      isContinental: false,
      cupCategory: 'SUPERCOPA',
      leagueId: sc.leagueId,
      participants: pickTop(sc.leagueId, sc.size),
    });
  }

  // 4. Brazilian Estaduais & Copa do Nordeste (covers all 20 Série A clubs)
  const estadualConfigs: Array<{
    id: CupId;
    name: string;
    country: string;
    participants: string[];
    byeClubIds?: string[];
  }> = [
    {
      id: 'PAULISTAO',
      name: 'Campeonato Paulista (Paulistão)',
      country: 'São Paulo',
      participants: ['pal', 'cor', 'sao', 'san', 'bra', 'mir'],
      byeClubIds: ['pal', 'cor'],
    },
    {
      id: 'CARIOCA',
      name: 'Campeonato Carioca',
      country: 'Rio de Janeiro',
      participants: ['fla', 'bot', 'flu', 'vas'],
    },
    {
      id: 'MINEIRO',
      name: 'Campeonato Mineiro',
      country: 'Minas Gerais',
      participants: ['cam', 'cru'],
    },
    {
      id: 'GAUCHO',
      name: 'Campeonato Gaúcho (Gauchão)',
      country: 'Rio Grande do Sul',
      participants: ['int', 'gre', 'juv-rs'],
      byeClubIds: ['int'],
    },
    {
      id: 'COPA_NORDESTE',
      name: 'Copa do Nordeste',
      country: 'Nordeste (BR)',
      participants: ['bah', 'for', 'vit', 'cea', 'spo'],
      byeClubIds: ['bah', 'for', 'vit'],
    },
  ];
  for (const est of estadualConfigs) {
    if (est.participants.every((id) => Boolean(clubs[id]))) {
      registerKnockoutCup({
        id: est.id,
        name: est.name,
        country: est.country,
        isContinental: false,
        cupCategory: 'ESTADUAL',
        leagueId: 'BRASILEIRAO_A',
        participants: est.participants,
        byeClubIds: est.byeClubIds,
      });
    }
  }

  // 5. Continental Cups (Europe: Champions, Europa League, Conference League | South America: Libertadores, Sul-Americana)
  registerKnockoutCup({
    id: 'CHAMPIONS_LEAGUE',
    name: 'UEFA Champions League',
    country: 'Europa',
    isContinental: true,
    cupCategory: 'CONTINENTAL',
    participants: [
      ...pickTop('PREMIER_LEAGUE', 4, 0),
      ...pickTop('LA_LIGA', 4, 0),
      ...pickTop('SERIE_A_IT', 3, 0),
      ...pickTop('BUNDESLIGA', 3, 0),
      ...pickTop('LIGUE_1', 2, 0),
    ],
  });

  registerKnockoutCup({
    id: 'EUROPA_LEAGUE',
    name: 'UEFA Europa League',
    country: 'Europa',
    isContinental: true,
    cupCategory: 'CONTINENTAL',
    participants: [
      ...pickTop('PREMIER_LEAGUE', 3, 4),
      ...pickTop('LA_LIGA', 3, 4),
      ...pickTop('SERIE_A_IT', 3, 3),
      ...pickTop('BUNDESLIGA', 4, 3),
      ...pickTop('LIGUE_1', 3, 2),
    ],
  });

  registerKnockoutCup({
    id: 'CONFERENCE_LEAGUE',
    name: 'UEFA Conference League',
    country: 'Europa',
    isContinental: true,
    cupCategory: 'CONTINENTAL',
    participants: [
      ...pickTop('PREMIER_LEAGUE', 2, 7),
      ...pickTop('LA_LIGA', 2, 7),
      ...pickTop('SERIE_A_IT', 2, 6),
      ...pickTop('BUNDESLIGA', 1, 7),
      ...pickTop('LIGUE_1', 1, 5),
    ],
  });

  registerKnockoutCup({
    id: 'LIBERTADORES',
    name: 'Copa Libertadores',
    country: 'América do Sul',
    isContinental: true,
    cupCategory: 'CONTINENTAL',
    participants: pickTop('BRASILEIRAO_A', 8, 0),
  });

  registerKnockoutCup({
    id: 'SUL_AMERICANA',
    name: 'Copa Sul-Americana',
    country: 'América do Sul',
    isContinental: true,
    cupCategory: 'CONTINENTAL',
    participants: pickTop('BRASILEIRAO_A', 8, 8),
  });

  return { cups, cupFixtures };
}

/**
 * Generates a full 365-day season calendar containing weekend league rounds,
 * Supercups, Brazilian Estaduais, Carabao Cup, National/Continental cups, FIFA breaks,
 * transfer windows, and Youth Intake without midweek date collisions.
 */
export function buildSeasonCalendarEvents(
  startYear = 2026,
  preset: SeasonStartPreset = 'EUROPA_JUL'
): SeasonCalendarEvent[] {
  const events: SeasonCalendarEvent[] = [];
  const nextYear = startYear + 1;

  if (preset === 'BRASIL_JAN') {
    const lYear = startYear + 1;
    events.push(
      { date: `${startYear}-12-31`, type: 'JANELA_ABRE', label: 'Pré-Temporada Brasil · Abertura Oficial' },
      { date: `${startYear}-12-31`, type: 'JANELA_ABRE', label: 'Abertura da Janela CBF (Início de Ano)' },
      { date: `${lYear}-02-02`, type: 'JANELA_FECHA', label: 'Fechamento da Janela UEFA (Inverno)' },
      { date: `${lYear}-02-28`, type: 'JANELA_FECHA', label: 'Fechamento da Janela CBF' },
      { date: `${lYear}-03-10`, type: 'FORNADA_JOVENS', label: 'Fornada Anual de Jovens (Sub-20)' },
      { date: `${lYear}-06-14`, type: 'JANELA_ABRE', label: 'Abertura da Janela UEFA (Verão)' },
      { date: `${lYear}-07-10`, type: 'JANELA_ABRE', label: 'Abertura da Janela Brasil (CBF)' },
      { date: `${lYear}-09-01`, type: 'JANELA_FECHA', label: 'Fechamento da Janela UEFA (Verão)' },
      { date: `${lYear}-09-02`, type: 'JANELA_FECHA', label: 'Fechamento da Janela CBF' }
    );

    const fifaStarts = [
      { start: `${lYear}-03-23`, label: 'Data FIFA · Eliminatórias (Março)' },
      { start: `${lYear}-06-08`, label: 'Data FIFA · Amistosos Internacionais (Junho)' },
      { start: `${lYear}-09-21`, label: 'Data FIFA · Datas Internacionais (Setembro)' },
      { start: `${lYear}-11-09`, label: 'Data FIFA · Encerramento do Ano (Novembro)' },
    ];
    for (const fb of fifaStarts) {
      const dt = new Date(`${fb.start}T12:00:00Z`);
      for (let d = 0; d < 7; d++) {
        events.push({ date: dt.toISOString().slice(0, 10), type: 'DATA_FIFA', label: fb.label });
        dt.setUTCDate(dt.getUTCDate() + 1);
      }
    }

    const startMs = Date.parse(`${lYear}-01-28T12:00:00Z`);
    const endMs = Date.parse(`${lYear}-12-06T12:00:00Z`);
    const spanDays = Math.round((endMs - startMs) / 86_400_000);
    for (let r = 1; r <= 38; r++) {
      const offsetDays = Math.round(((r - 1) / 37) * spanDays);
      const dt = new Date(startMs + offsetDays * 86_400_000);
      events.push({
        date: dt.toISOString().slice(0, 10),
        type: 'LIGA',
        label: `Brasileirão Rodada ${r}`,
        roundNumber: r,
      });
    }

    events.push(
      {
        date: `${lYear}-01-14`,
        type: 'ESTADUAL',
        label: 'Estaduais · Quartas (Paulistão & Copa do Nordeste)',
        cupStage: 'QUARTAS',
        roundNumber: 1,
      },
      {
        date: `${lYear}-01-21`,
        type: 'ESTADUAL',
        label: 'Estaduais · Semifinais (Paulistão, Carioca, Gauchão, Nordeste)',
        cupStage: 'SEMI',
        roundNumber: 2,
      },
      {
        date: `${lYear}-01-24`,
        type: 'SUPERCOPA',
        label: 'Supercopa do Brasil & Supercopas Internacionais',
        cupStage: 'FINAL',
        roundNumber: 2,
      },
      {
        date: `${lYear}-02-18`,
        type: 'ESTADUAL',
        label: 'Finais dos Estaduais (Paulistão, Carioca, Mineiro, Gauchão, Nordeste)',
        cupStage: 'FINAL',
        roundNumber: 3,
      }
    );

    const nationalCupDates: Array<{ date: string; stage: CupStage; label: string }> = [
      { date: `${lYear}-04-15`, stage: 'OITAVAS', label: 'Oitavas de Final · Copa do Brasil & Nacionais' },
      { date: `${lYear}-07-22`, stage: 'QUARTAS', label: 'Quartas de Final · Copa do Brasil & Nacionais' },
      { date: `${lYear}-10-14`, stage: 'SEMI', label: 'Semifinais · Copa do Brasil & Nacionais' },
      { date: `${lYear}-11-18`, stage: 'FINAL', label: 'Grande Final · Copa do Brasil & Nacionais' },
    ];
    nationalCupDates.forEach((ev, idx) => {
      events.push({
        date: ev.date,
        type: 'COPA_NACIONAL',
        label: ev.label,
        cupStage: ev.stage,
        roundNumber: idx + 1,
      });
    });

    const continentalCupDates: Array<{ date: string; stage: CupStage; label: string }> = [
      { date: `${startYear}-05-13`, stage: 'OITAVAS', label: 'Oitavas · Libertadores & Continentais' },
      { date: `${startYear}-08-19`, stage: 'QUARTAS', label: 'Quartas · Libertadores, Sula & Champions' },
      { date: `${startYear}-10-28`, stage: 'SEMI', label: 'Semifinais · Copas Continentais' },
      { date: `${startYear}-11-28`, stage: 'FINAL', label: 'Finais Continentais (Libertadores, Sula, Champions)' },
    ];
    continentalCupDates.forEach((ev, idx) => {
      events.push({
        date: ev.date,
        type: 'COPA_CONTINENTAL',
        label: ev.label,
        cupStage: ev.stage,
        roundNumber: idx + 1,
      });
    });

    return events.sort((a, b) => a.date.localeCompare(b.date));
  }

  // EUROPA_JUL preset (Pré-Temporada 06/07 -> Mai/Ano Seguinte)
  events.push(
    { date: `${startYear}-07-06`, type: 'JANELA_ABRE', label: 'Abertura da Pré-Temporada Europa (LaLiga / Mercado UEFA)' },
    { date: `${startYear}-07-10`, type: 'JANELA_ABRE', label: 'Abertura da Janela Brasil (CBF)' },
    { date: `${startYear}-09-01`, type: 'JANELA_FECHA', label: 'Fechamento da Janela UEFA (Verão)' },
    { date: `${startYear}-09-02`, type: 'JANELA_FECHA', label: 'Fechamento da Janela CBF' },
    { date: `${nextYear}-01-01`, type: 'JANELA_ABRE', label: 'Abertura da Janela UEFA (Inverno)' },
    { date: `${nextYear}-01-03`, type: 'JANELA_ABRE', label: 'Abertura da Janela CBF (Início de Ano)' },
    { date: `${nextYear}-02-02`, type: 'JANELA_FECHA', label: 'Fechamento da Janela UEFA' },
    { date: `${nextYear}-02-28`, type: 'JANELA_FECHA', label: 'Fechamento da Janela CBF' },
    { date: `${nextYear}-03-10`, type: 'FORNADA_JOVENS', label: 'Fornada Anual de Jovens (Sub-20)' }
  );

  // FIFA Breaks (Pausa para Seleções)
  const fifaStarts = [
    { start: `${startYear}-09-07`, label: 'Data FIFA · Eliminatórias (Setembro)' },
    { start: `${startYear}-10-05`, label: 'Data FIFA · Amistosos e Liga das Nações (Outubro)' },
    { start: `${startYear}-11-09`, label: 'Data FIFA · Datas Internacionais (Novembro)' },
    { start: `${nextYear}-03-22`, label: 'Data FIFA · Convocações de Seleções (Março)' },
  ];
  for (const fb of fifaStarts) {
    const dt = new Date(`${fb.start}T12:00:00Z`);
    for (let d = 0; d < 7; d++) {
      const iso = dt.toISOString().slice(0, 10);
      events.push({ date: iso, type: 'DATA_FIFA', label: fb.label });
      dt.setUTCDate(dt.getUTCDate() + 1);
    }
  }

  // League rounds from 15/08 (LaLiga kickoff) through 30/05 (Premier/Serie A closing)
  const euStartMs = Date.parse(`${startYear}-08-15T12:00:00Z`);
  const euEndMs = Date.parse(`${nextYear}-05-30T12:00:00Z`);
  const euSpanDays = Math.round((euEndMs - euStartMs) / 86_400_000);
  for (let roundNum = 1; roundNum <= 38; roundNum++) {
    const offset = Math.round(((roundNum - 1) / 37) * euSpanDays);
    const dt = new Date(euStartMs + offset * 86_400_000);
    events.push({
      date: dt.toISOString().slice(0, 10),
      type: 'LIGA',
      label: `Rodada ${roundNum} · Ligas Europeias`,
      roundNumber: roundNum,
    });
  }

  // Supercopas (Pré-Temporada / Abertura Oficial)
  events.push(
    {
      date: `${startYear}-08-05`,
      type: 'SUPERCOPA',
      label: 'Semifinais · Supercopas (Espanha / Itália)',
      cupStage: 'SEMI',
      roundNumber: 1,
    },
    {
      date: `${startYear}-08-12`,
      type: 'SUPERCOPA',
      label: 'Finais das Supercopas (Brasil, Inglaterra, Espanha, Itália, Alemanha, França)',
      cupStage: 'FINAL',
      roundNumber: 2,
    }
  );

  // Campeonatos Estaduais & Copa do Nordeste (Jan-Fev)
  events.push(
    {
      date: `${nextYear}-01-13`,
      type: 'ESTADUAL',
      label: 'Estaduais · Quartas (Paulistão & Copa do Nordeste)',
      cupStage: 'QUARTAS',
      roundNumber: 1,
    },
    {
      date: `${nextYear}-01-27`,
      type: 'ESTADUAL',
      label: 'Estaduais · Semifinais (Paulistão, Carioca, Gauchão, Nordeste)',
      cupStage: 'SEMI',
      roundNumber: 2,
    },
    {
      date: `${nextYear}-02-17`,
      type: 'ESTADUAL',
      label: 'Finais dos Estaduais (Paulistão, Carioca, Mineiro, Gauchão, Nordeste)',
      cupStage: 'FINAL',
      roundNumber: 3,
    }
  );

  // EFL Cup / Carabao Cup (Inglaterra)
  const eflDates: Array<{ date: string; stage: CupStage; label: string }> = [
    { date: `${startYear}-09-16`, stage: 'OITAVAS', label: 'Oitavas de Final · Carabao Cup (EFL Cup)' },
    { date: `${startYear}-10-14`, stage: 'QUARTAS', label: 'Quartas de Final · Carabao Cup (EFL Cup)' },
    { date: `${startYear}-12-09`, stage: 'SEMI', label: 'Semifinais · Carabao Cup (EFL Cup)' },
    { date: `${nextYear}-02-24`, stage: 'FINAL', label: 'Grande Final · Carabao Cup (Wembley)' },
  ];
  eflDates.forEach((ev, idx) => {
    events.push({
      date: ev.date,
      type: 'COPA_LIGA',
      label: ev.label,
      cupStage: ev.stage,
      roundNumber: idx + 1,
    });
  });

  // National Cups (Copa do Brasil, FA Cup, Copa del Rey, Coppa Italia, DFB-Pokal, Coupe de France)
  const nationalCupDates: Array<{ date: string; stage: CupStage; label: string }> = [
    { date: `${startYear}-08-26`, stage: 'OITAVAS', label: 'Oitavas de Final · Copas Nacionais' },
    { date: `${startYear}-10-28`, stage: 'QUARTAS', label: 'Quartas de Final · Copas Nacionais' },
    { date: `${nextYear}-03-17`, stage: 'SEMI', label: 'Semifinais · Copas Nacionais' },
    { date: `${nextYear}-04-21`, stage: 'FINAL', label: 'Grande Final · Copas Nacionais' },
  ];
  nationalCupDates.forEach((ev, idx) => {
    events.push({
      date: ev.date,
      type: 'COPA_NACIONAL',
      label: ev.label,
      cupStage: ev.stage,
      roundNumber: idx + 1,
    });
  });

  // Continental Cups (Champions, Europa League, Conference League, Libertadores, Sul-Americana)
  const continentalCupDates: Array<{ date: string; stage: CupStage; label: string }> = [
    { date: `${startYear}-09-23`, stage: 'OITAVAS', label: 'Oitavas · Champions & Europa League' },
    { date: `${startYear}-11-25`, stage: 'QUARTAS', label: 'Quartas · Continentais (UCL, UEL, UECL, Liberta, Sula)' },
    { date: `${nextYear}-04-07`, stage: 'SEMI', label: 'Semifinais · Copas Continentais' },
    { date: `${nextYear}-05-19`, stage: 'FINAL', label: 'Finais Continentais (Champions, Europa, Conference, Libertadores, Sula)' },
  ];
  continentalCupDates.forEach((ev, idx) => {
    events.push({
      date: ev.date,
      type: 'COPA_CONTINENTAL',
      label: ev.label,
      cupStage: ev.stage,
      roundNumber: idx + 1,
    });
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

