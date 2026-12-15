import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import type {
  Formation,
  LeagueId,
  LeagueInfo,
  MatchLogistics,
  Mentality,
  PassingStyle,
  PlayerTrainingFocus,
  Position,
  PreferredFoot,
  Pressing,
  RoomState,
  SaveSummary,
  SquadRole,
  SquadTier,
  StaffMember,
  TacticalInstructions,
  TrainingFocus,
  TrainingIntensity,
} from './shared/types.ts';
import {
  deriveFmAttributes,
  deriveSecondaryPosition,
} from './shared/types.ts';
import {
  autoPickLineup,
  buildDefaultLogistics,
  buildDefaultTactics,
  buildPlayerFromSpec,
  computeTransferWindowStatus,
  createInitialRoom,
} from './server/seedData.ts';
import {
  finalizeMatchResults,
  stepLiveMatch,
  substituteMatchPlayer,
} from './server/matchEngine.ts';
import {
  acceptJobOffer,
  applyForClubJob,
  editorCreatePlayer,
  editorImportPlayers,
  editorMovePlayer,
  editorUpdateClub,
  editorUpdateLeague,
  editorUpdatePlayer,
  editorUpdateStaff,
  hireManagerToClub,
  hireStaffMember,
  negotiatePlayerContract,
  resignFromClub,
  respondToClubOffer,
  respondToFriendly,
  scheduleFriendly,
  scoutPlayer,
  submitTransferOffer,
  toggleLoyalStaff,
  togglePlayerRegistration,
  togglePlayerSquadTier,
  updateMatchLogistics,
  validateLineupRegistration,
} from './server/transferEngine.ts';
import {
  likeSocialPost,
  postClubSocialUpdate,
  replyToSocialPost,
  seedInitialMediaAndSocial,
} from './server/mediaEngine.ts';
import {
  advanceOneDay,
  applyWeeklyTrainingAndProgress,
  startNewSeason,
  startRoundMatches,
} from './shared/dayEngine.ts';
import {
  buildInitialCupsAndFixtures,
  buildSeasonCalendarEvents,
  generateClubStaff,
} from './shared/databaseGenerator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const ROOMS_FILE = path.resolve(DATA_DIR, 'rooms.json');

const rooms = new Map<string, RoomState>();

function loadRoomsFromDisk(): void {
  try {
    if (fs.existsSync(ROOMS_FILE)) {
      const raw = fs.readFileSync(ROOMS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, RoomState>;
      for (const [code, room] of Object.entries(parsed)) {
        if (!room.leagues) continue;
        room.managers = room.managers.map((m) => ({
          ...m,
          online: false,
          reputation: m.reputation ?? 55,
          careerHistory: m.careerHistory ?? [],
          jobOffers: m.jobOffers ?? [],
        }));
        room.friendlies = room.friendlies ?? [];
        room.mediaFeed = room.mediaFeed ?? [];
        room.socialPosts = room.socialPosts ?? [];
        for (const lg of Object.values(room.leagues)) {
          lg.seasonLabel = lg.seasonLabel ?? '2026/27';
          lg.windowOpenDate = lg.windowOpenDate ?? '2026-07-10';
          lg.seasonStartDate = lg.seasonStartDate ?? '2026-07-10';
          lg.leaguePhase = lg.leaguePhase ?? (lg.currentRound > 0 ? 'EM_ANDAMENTO' : 'PRE_TEMPORADA');
        }
        for (const p of Object.values(room.players)) {
          p.sharpness = p.sharpness ?? 75;
          p.fatigue = p.fatigue ?? 12;
          p.individualTraining = p.individualTraining ?? 'PADRAO';
          p.secondaryPosition = p.secondaryPosition ?? deriveSecondaryPosition(p.position, p.name.length + p.age);
          p.fmAttributes = p.fmAttributes ?? deriveFmAttributes(p.position, p.ovr, p.attributes);
        }
        for (const c of Object.values(room.clubs)) {
          c.trainingIntensity = c.trainingIntensity ?? 'MODERADA';
          c.tactics = c.tactics ?? buildDefaultTactics(c.lineupIds, room.players);
          c.nextMatchLogistics = c.nextMatchLogistics ?? buildDefaultLogistics();
          c.scoutingTasks = c.scoutingTasks ?? [];
          if (!c.staff || c.staff.length === 0) {
            c.staff = generateClubStaff(c.id, c.leagueId, c.reputation ?? 70, new Set());
          }
        }
        if (!room.cups || Object.keys(room.cups).length === 0) {
          const { cups, cupFixtures } = buildInitialCupsAndFixtures(room.clubs);
          room.cups = cups;
          room.fixtures = [...room.fixtures, ...cupFixtures];
        }
        if (!room.calendarEvents || room.calendarEvents.length === 0) {
          room.calendarEvents = buildSeasonCalendarEvents(2025 + room.season);
        }
        room.freeAgentStaff = room.freeAgentStaff ?? [];
        room.daysUntilMatchday = room.daysUntilMatchday ?? 7;
        if (room.mediaFeed.length === 0) {
          seedInitialMediaAndSocial(room);
        }
        rooms.set(code, room);
      }
    }
  } catch (err) {
    console.error('Failed to load saves from disk:', err);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSaveRooms(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, RoomState> = {};
      for (const [code, room] of rooms.entries()) {
        obj[code] = room;
      }
      fs.writeFileSync(ROOMS_FILE, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      console.error('Failed to save rooms:', err);
    }
  }, 800);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

interface ClientConn {
  ws: WebSocket;
  roomCode: string | null;
  managerId: string | null;
}

const clients = new Set<ClientConn>();

function sendTo(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(roomCode: string, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const c of clients) {
    if (c.roomCode === roomCode && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  }
}

function broadcastRoomState(room: RoomState): void {
  room.updatedAt = Date.now();
  broadcastRoom(room.roomCode, { type: 'room:state', state: room });
  scheduleSaveRooms();
}

function parseJsonLoose(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
}

async function bootstrap() {
  loadRoomsFromDisk();

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, saves: rooms.size });
  });

  app.get('/api/saves', (_req, res) => {
    const list: SaveSummary[] = Array.from(rooms.values())
      .map((r) => ({
        roomCode: r.roomCode,
        saveName: r.saveName,
        season: r.season,
        currentRound: r.currentRound,
        currentDate: r.currentDate,
        updatedAt: r.updatedAt,
        managers: r.managers.map((m) => ({
          name: m.name,
          clubName: m.clubId ? r.clubs[m.clubId]?.name ?? null : null,
        })),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ saves: list });
  });

  app.post('/api/saves', (req, res) => {
    const body = req.body as { saveName?: string };
    const roomCode = generateRoomCode();
    const room = createInitialRoom(roomCode, (body.saveName ?? '').trim());
    rooms.set(roomCode, room);
    scheduleSaveRooms();
    res.json({ roomCode, saveName: room.saveName });
  });

  app.post('/api/saves/import', (req, res) => {
    const incoming = req.body as Partial<RoomState> | null;
    if (!incoming || !incoming.clubs || !incoming.players || !incoming.leagues) {
      res.status(400).json({ error: 'Arquivo ou snapshot de carreira inválido.' });
      return;
    }
    const targetCode =
      typeof incoming.roomCode === 'string' && incoming.roomCode.trim()
        ? incoming.roomCode.toUpperCase().trim()
        : generateRoomCode();
    const restored: RoomState = {
      ...(incoming as RoomState),
      roomCode: targetCode,
      updatedAt: Date.now(),
    };
    restored.managers = (restored.managers ?? []).map((m) => ({
      ...m,
      online: false,
      ready: false,
    }));
    rooms.set(targetCode, restored);
    scheduleSaveRooms();
    res.json({ ok: true, roomCode: targetCode, saveName: restored.saveName });
  });

  app.delete('/api/saves/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    if (!rooms.has(code)) {
      res.status(404).json({ error: 'Save não encontrado.' });
      return;
    }
    rooms.delete(code);
    scheduleSaveRooms();
    res.json({ ok: true });
  });

  // Backwards-compatible aliases
  app.post('/api/rooms', (req, res) => {
    const body = req.body as { saveName?: string; leagueName?: string };
    const roomCode = generateRoomCode();
    const room = createInitialRoom(
      roomCode,
      (body.saveName || body.leagueName || '').trim()
    );
    rooms.set(roomCode, room);
    scheduleSaveRooms();
    res.json({ roomCode, saveName: room.saveName });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Save não encontrado.' });
      return;
    }
    res.json({
      roomCode: room.roomCode,
      saveName: room.saveName,
      phase: room.phase,
      onlineManagers: room.managers.filter((m) => m.online).length,
    });
  });

  app.post('/api/rooms/:code/sync-real-data', async (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Save não encontrado.' });
      return;
    }

    const { clubId, query, playmakerUrl } = req.body as {
      clubId?: string;
      query?: string;
      playmakerUrl?: string;
    };
    const targetClub = clubId ? room.clubs[clubId] : null;
    const cleanUrl = playmakerUrl?.trim();
    const searchSubject = targetClub ? targetClub.name : query || room.saveName;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada no servidor para busca em tempo real.',
      });
      return;
    }

    const schema = {
      type: 'object',
      properties: {
        stadiumName: { type: 'string' },
        transferWindowInfo: { type: 'string' },
        players: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              age: { type: 'integer' },
              nat: { type: 'string' },
              pos: { type: 'string', enum: ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] },
              ovr: { type: 'integer' },
              pot: { type: 'integer' },
              trait: { type: 'string' },
            },
            required: ['name', 'age', 'nat', 'pos', 'ovr'],
          },
        },
      },
      required: ['transferWindowInfo', 'players'],
    };

    const promptText = cleanUrl
      ? `Leia os dados reais da página ${cleanUrl} (PlaymakerStats / zerozero) e complemente com busca web para "${searchSubject}". ` +
        `Extraia o elenco atual principal (até 17 jogadores reais com nome, idade, nacionalidade em português, posição entre GOL/ZAG/LAT/VOL/MEI/ATA, overall realista 65-93, potencial e característica), ` +
        `o nome do estádio atual e as informações da janela de transferências da liga.`
      : `Busque informações reais e atuais do futebol (priorizando playmakerstats.com / dados oficiais) sobre "${searchSubject}". ` +
        `Retorne o elenco atual principal (até 17 jogadores reais com nome, idade, nacionalidade em português, posição entre GOL/ZAG/LAT/VOL/MEI/ATA, overall estimado 65-93, potencial 70-95 e característica), ` +
        `o nome do estádio atual e as datas reais da próxima janela de transferências da liga.`;

    try {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const runInteraction = async (useUrlContext: boolean) =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: promptText,
          tools: useUrlContext
            ? [{ type: 'url_context' }, { type: 'google_search' }]
            : [{ type: 'google_search' }],
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        });

      let interaction;
      try {
        interaction = await runInteraction(Boolean(cleanUrl));
      } catch (firstErr) {
        if (cleanUrl) {
          interaction = await runInteraction(false);
        } else {
          throw firstErr;
        }
      }

      const sources: Array<{ url: string; title?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  sources.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }
      if (cleanUrl && !sources.some((s) => s.url === cleanUrl)) {
        sources.unshift({ url: cleanUrl, title: 'PlaymakerStats' });
      }

      const parsed = parseJsonLoose(interaction.output_text || '{}') as {
        stadiumName?: string;
        transferWindowInfo?: string;
        players?: Array<{
          name: string;
          age: number;
          nat: string;
          pos: Position;
          ovr: number;
          pot?: number;
          trait?: string;
        }>;
      };

      let updatedCount = 0;
      if (targetClub && Array.isArray(parsed.players) && parsed.players.length > 0) {
        if (parsed.stadiumName) targetClub.stadiumName = parsed.stadiumName;
        for (const [pid, pl] of Object.entries(room.players)) {
          if (pl.clubId === targetClub.id) {
            delete room.players[pid];
          }
        }
        const newPlayers = parsed.players.slice(0, 18).map((spec, idx) => {
          const p = buildPlayerFromSpec(
            `p-sync-${targetClub.id}-${Date.now()}-${idx}`,
            {
              name: spec.name,
              age: Math.max(16, Math.min(42, spec.age || 25)),
              nat: spec.nat || 'Brasil',
              pos: spec.pos || 'MEI',
              ovr: Math.max(62, Math.min(94, spec.ovr || 77)),
              pot: spec.pot,
              trait: spec.trait,
            },
            targetClub.id,
            idx >= 15,
            targetClub.leagueId,
            targetClub.name
          );
          room.players[p.id] = p;
          return p;
        });
        const picked = autoPickLineup(newPlayers, targetClub.formation);
        targetClub.lineupIds = picked.lineupIds;
        targetClub.benchIds = picked.benchIds;
        targetClub.registeredPlayerIds = newPlayers.map((p) => p.id);
        updatedCount = newPlayers.length;
      } else if (Array.isArray(parsed.players)) {
        const existingNames = new Set(
          Object.values(room.players).map((p) => p.name.toLowerCase())
        );
        parsed.players.forEach((spec, idx) => {
          if (existingNames.has(spec.name.toLowerCase())) return;
          const p = buildPlayerFromSpec(
            `p-sync-mkt-${Date.now()}-${idx}`,
            {
              name: spec.name,
              age: Math.max(16, Math.min(42, spec.age || 25)),
              nat: spec.nat || 'Brasil',
              pos: spec.pos || 'MEI',
              ovr: Math.max(62, Math.min(94, spec.ovr || 77)),
              pot: spec.pot,
              trait: spec.trait,
            },
            null,
            true
          );
          room.players[p.id] = p;
          updatedCount += 1;
        });
      }

      room.news.unshift({
        id: `news-sync-${Date.now()}`,
        timestamp: Date.now(),
        type: 'LIGA',
        text: `Dados reais sincronizados (${searchSubject}): ${updatedCount} jogadores atualizados. ${parsed.transferWindowInfo || ''}`,
      });
      broadcastRoomState(room);

      res.json({
        ok: true,
        updatedCount,
        transferWindowInfo: parsed.transferWindowInfo,
        sources: sources.slice(0, 6),
      });
    } catch (err) {
      console.error('Real data sync error:', err);
      res.status(500).json({
        error: 'Não foi possível consultar a fonte online no momento. Você pode editar manualmente no Editor.',
      });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const conn: ClientConn = { ws, roomCode: null, managerId: null };
    clients.add(conn);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        const type = String(msg.type || '');

        if (type === 'room:join') {
          const roomCode = String(msg.roomCode || '').toUpperCase().trim();
          const managerId = String(msg.managerId || '').trim();
          const managerName = String(msg.managerName || 'Técnico').trim().slice(0, 28);
          const room = rooms.get(roomCode);
          if (!room) {
            sendTo(ws, { type: 'error', message: `Save ${roomCode} não encontrado.` });
            return;
          }

          conn.roomCode = roomCode;
          conn.managerId = managerId;

          let manager = room.managers.find((m) => m.id === managerId);
          if (!manager) {
            manager = {
              id: managerId,
              name: managerName,
              clubId: null,
              online: true,
              ready: false,
              reputation: 55,
              careerHistory: [],
              jobOffers: [],
            };
            room.managers.push(manager);
          } else {
            manager.online = true;
            if (managerName) manager.name = managerName;
            if (manager.clubId && room.clubs[manager.clubId]) {
              room.clubs[manager.clubId].managerName = manager.name;
            }
          }

          broadcastRoomState(room);
          return;
        }

        if (!conn.roomCode || !conn.managerId) return;
        const room = rooms.get(conn.roomCode);
        if (!room) return;
        const manager = room.managers.find((m) => m.id === conn.managerId);
        if (!manager) return;

        switch (type) {
          case 'club:select': {
            const clubId = String(msg.clubId || '');
            const targetClub = room.clubs[clubId];
            if (!targetClub) return;
            if (targetClub.managerId && targetClub.managerId !== manager.id) {
              sendTo(ws, { type: 'error', message: 'Este clube já está sendo comandado por outro técnico.' });
              return;
            }
            hireManagerToClub(room, manager, targetClub);
            broadcastRoomState(room);
            break;
          }

          case 'league:start': {
            const clubsClaimed = room.managers.some((m) => m.clubId !== null);
            if (!clubsClaimed) {
              sendTo(ws, { type: 'error', message: 'Ao menos um técnico deve escolher um clube.' });
              return;
            }
            room.phase = 'PREPARACAO';
            broadcastRoomState(room);
            break;
          }

          case 'tactics:update': {
            if (!manager.clubId) return;
            const club = room.clubs[manager.clubId];
            if (!club) return;

            if (Array.isArray(msg.lineupIds)) {
              const check = validateLineupRegistration(room, club, msg.lineupIds as string[]);
              if (!check.ok) {
                sendTo(ws, { type: 'error', message: check.error });
                return;
              }
              club.lineupIds = msg.lineupIds as string[];
            }
            if (msg.formation) club.formation = msg.formation as Formation;
            if (msg.mentality) club.mentality = msg.mentality as Mentality;
            if (msg.passing) club.passing = msg.passing as PassingStyle;
            if (msg.pressing) club.pressing = msg.pressing as Pressing;
            if (msg.training) club.training = msg.training as TrainingFocus;
            if (msg.trainingIntensity) club.trainingIntensity = msg.trainingIntensity as TrainingIntensity;
            if (msg.tactics && typeof msg.tactics === 'object') {
              const incoming = msg.tactics as Partial<TacticalInstructions>;
              club.tactics = {
                ...club.tactics,
                ...incoming,
                playerRoles: {
                  ...(club.tactics?.playerRoles ?? {}),
                  ...(incoming.playerRoles ?? {}),
                },
              };
            }
            if (Array.isArray(msg.benchIds)) club.benchIds = msg.benchIds as string[];
            if (msg.captainId) club.captainId = String(msg.captainId);
            if (msg.penaltyTakerId) club.penaltyTakerId = String(msg.penaltyTakerId);
            broadcastRoomState(room);
            break;
          }

          case 'training:update': {
            if (!manager.clubId) return;
            const club = room.clubs[manager.clubId];
            if (!club) return;
            if (msg.training) club.training = msg.training as TrainingFocus;
            if (msg.trainingIntensity) club.trainingIntensity = msg.trainingIntensity as TrainingIntensity;
            if (msg.playerId && msg.individualTraining) {
              const p = room.players[String(msg.playerId)];
              if (p && p.clubId === club.id) {
                p.individualTraining = msg.individualTraining as PlayerTrainingFocus;
              }
            }
            broadcastRoomState(room);
            break;
          }

          case 'logistics:update': {
            if (!manager.clubId) return;
            const res = updateMatchLogistics(
              room,
              manager.clubId,
              msg.logistics as MatchLogistics
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'friendly:schedule': {
            if (!manager.clubId) return;
            const res = scheduleFriendly(
              room,
              manager.clubId,
              String(msg.opponentId || ''),
              (msg.venueType as 'CASA' | 'FORA' | 'EXCURSAO') || 'CASA',
              msg.tourLocation ? String(msg.tourLocation) : undefined
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'friendly:respond': {
            if (!manager.clubId) return;
            const res = respondToFriendly(
              room,
              manager.clubId,
              String(msg.friendlyId || ''),
              Boolean(msg.accept)
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'social:post': {
            const res = postClubSocialUpdate(room, manager.id, String(msg.text || ''));
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'social:like': {
            likeSocialPost(room, manager.id, String(msg.postId || ''));
            broadcastRoomState(room);
            break;
          }

          case 'social:reply': {
            const res = replyToSocialPost(
              room,
              manager.id,
              String(msg.postId || ''),
              String(msg.text || '')
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'player:toggleRegistration': {
            if (!manager.clubId) return;
            const res = togglePlayerRegistration(room, manager.clubId, String(msg.playerId || ''));
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'player:toggleTransferList': {
            if (!manager.clubId) return;
            const playerId = String(msg.playerId || '');
            const p = room.players[playerId];
            if (!p || p.clubId !== manager.clubId) return;
            p.transferListed = Boolean(msg.transferListed);
            if (typeof msg.askingPrice === 'number' && msg.askingPrice > 0) {
              p.askingPrice = msg.askingPrice;
            }
            broadcastRoomState(room);
            break;
          }

          case 'player:renewContract': {
            if (!manager.clubId) return;
            const club = room.clubs[manager.clubId];
            const playerId = String(msg.playerId || '');
            const p = room.players[playerId];
            const newWage = Number(msg.wage || p?.wage || 0);
            const years = Number(msg.years || 3);
            if (!p || p.clubId !== club.id) return;
            if (newWage < p.wage * 0.9) {
              sendTo(ws, { type: 'error', message: `${p.name} não aceita redução salarial para renovar.` });
              return;
            }
            p.wage = newWage;
            p.contractYears = Math.min(5, Math.max(1, years));
            p.morale = Math.min(99, p.morale + 8);
            room.news.unshift({
              id: `news-${Date.now()}`,
              timestamp: Date.now(),
              type: 'TRANSFERENCIA',
              text: `${p.name} renovou contrato com o ${club.name} por ${p.contractYears} anos.`,
            });
            broadcastRoomState(room);
            break;
          }

          case 'player:toggleSquadTier': {
            if (!manager.clubId) return;
            const res = togglePlayerSquadTier(
              room,
              manager.clubId,
              String(msg.playerId || ''),
              (msg.targetTier as SquadTier) || 'PRINCIPAL'
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'staff:hire': {
            if (!manager.clubId) return;
            const res = hireStaffMember(room, manager.clubId, String(msg.staffId || ''));
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'staff:toggleLoyal': {
            const res = toggleLoyalStaff(room, manager.id, String(msg.staffId || ''));
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'career:resign': {
            const res = resignFromClub(room, manager.id);
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'career:acceptJob': {
            const res = acceptJobOffer(
              room,
              manager.id,
              String(msg.offerId || ''),
              Boolean(msg.bringLoyalStaff)
            );
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'career:applyClub': {
            const res = applyForClubJob(
              room,
              manager.id,
              String(msg.clubId || ''),
              Boolean(msg.bringLoyalStaff)
            );
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'market:scout': {
            if (!manager.clubId) return;
            const res = scoutPlayer(room, manager.clubId, String(msg.playerId || ''));
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'market:offer': {
            if (!manager.clubId) return;
            const res = submitTransferOffer(room, {
              playerId: String(msg.playerId || ''),
              fromClubId: manager.clubId,
              fee: Number(msg.fee || 0),
              swapPlayerId: msg.swapPlayerId ? String(msg.swapPlayerId) : undefined,
              sellOnPct: Number(msg.sellOnPct || 0),
              offeredWage: Number(msg.offeredWage || 0),
              contractYears: Number(msg.contractYears || 3),
              signingBonus: Number(msg.signingBonus || 0),
              role: (msg.role as SquadRole) || 'TITULAR',
            });
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'market:respondClub': {
            if (!manager.clubId) return;
            const res = respondToClubOffer(
              room,
              manager.clubId,
              String(msg.offerId || ''),
              msg.decision as 'ACEITAR' | 'RECUSAR' | 'CONTRAPROPOSTA',
              typeof msg.counterFee === 'number' ? msg.counterFee : undefined
            );
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'market:negotiatePlayer': {
            if (!manager.clubId) return;
            const res = negotiatePlayerContract(room, manager.clubId, String(msg.offerId || ''), {
              offeredWage: Number(msg.offeredWage || 0),
              contractYears: Number(msg.contractYears || 3),
              signingBonus: Number(msg.signingBonus || 0),
              role: (msg.role as SquadRole) || 'TITULAR',
            });
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoomState(room);
            break;
          }

          case 'editor:updateClub': {
            const res = editorUpdateClub(
              room,
              String(msg.clubId || ''),
              msg.patch as Record<string, unknown>
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:updatePlayer': {
            const res = editorUpdatePlayer(
              room,
              String(msg.playerId || ''),
              msg.patch as Record<string, unknown>
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:movePlayer': {
            const res = editorMovePlayer(
              room,
              String(msg.playerId || ''),
              msg.targetClubId ? String(msg.targetClubId) : null
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:createPlayer': {
            const res = editorCreatePlayer(room, {
              name: String(msg.name || 'Novo Jogador'),
              age: Number(msg.age || 21),
              nationality: String(msg.nationality || 'Brasil'),
              position: (msg.position as Position) || 'MEI',
              ovr: Number(msg.ovr || 76),
              pot: Number(msg.pot || 84),
              clubId: msg.clubId ? String(msg.clubId) : null,
              marketValue: Number(msg.marketValue || 10_000_000),
              wage: Number(msg.wage || 1_200_000),
              releaseClause: msg.releaseClause ? Number(msg.releaseClause) : undefined,
              contractEndYear: msg.contractEndYear ? Number(msg.contractEndYear) : undefined,
              agentName: msg.agentName ? String(msg.agentName) : undefined,
              trait: msg.trait ? String(msg.trait) : undefined,
            });
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:importPlayers': {
            const res = editorImportPlayers(
              room,
              (msg.players as Array<{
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
                trait?: string;
              }>) || []
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:updateLeague': {
            const res = editorUpdateLeague(
              room,
              msg.leagueId as LeagueId,
              msg.patch as Partial<LeagueInfo>
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:updateStaff': {
            const res = editorUpdateStaff(
              room,
              String(msg.clubId || ''),
              msg.staffMember as StaffMember
            );
            if (!res.ok) sendTo(ws, { type: 'error', message: res.error });
            else broadcastRoomState(room);
            break;
          }

          case 'editor:toggleTransferWindowMode': {
            room.transferWindowAlwaysOpen = !room.transferWindowAlwaysOpen;
            for (const league of Object.values(room.leagues)) {
              const win = computeTransferWindowStatus(
                league.windowRegion,
                room.currentDate,
                room.transferWindowAlwaysOpen
              );
              league.transferWindowOpen = win.open;
              league.windowLabel = win.label;
            }
            broadcastRoomState(room);
            break;
          }

          case 'round:toggleReady': {
            if (room.phase !== 'PREPARACAO') return;
            manager.ready = !manager.ready;

            const activeHumanManagers = room.managers.filter((m) => m.online);
            const allReady =
              activeHumanManagers.length > 0 && activeHumanManagers.every((m) => m.ready);

            if (allReady || msg.force === true) {
              startRoundMatches(room);
            }
            broadcastRoomState(room);
            break;
          }

          case 'match:setSpeed': {
            const matchId = String(msg.matchId || '');
            const speed = Number(msg.speed) as 1 | 2 | 4;
            const match = room.liveMatches[matchId];
            if (match && (speed === 1 || speed === 2 || speed === 4)) {
              match.speed = speed;
              broadcastRoom(room.roomCode, {
                type: 'match:tick',
                liveMatches: room.liveMatches,
              });
            }
            break;
          }

          case 'match:togglePause': {
            const matchId = String(msg.matchId || '');
            const match = room.liveMatches[matchId];
            if (match) {
              if (match.half === 'HT') {
                match.half = 2;
                match.minute = 45;
                match.paused = false;
              } else {
                match.paused = !match.paused;
              }
              broadcastRoom(room.roomCode, {
                type: 'match:tick',
                liveMatches: room.liveMatches,
              });
            }
            break;
          }

          case 'match:liveMentality': {
            if (!manager.clubId) return;
            const matchId = String(msg.matchId || '');
            const mentality = msg.mentality as Mentality;
            const match = room.liveMatches[matchId];
            if (!match) return;
            if (match.homeClubId === manager.clubId) match.homeMentality = mentality;
            if (match.awayClubId === manager.clubId) match.awayMentality = mentality;
            room.clubs[manager.clubId].mentality = mentality;
            broadcastRoom(room.roomCode, {
              type: 'match:tick',
              liveMatches: room.liveMatches,
            });
            break;
          }

          case 'match:substitute': {
            if (!manager.clubId) return;
            const matchId = String(msg.matchId || '');
            const match = room.liveMatches[matchId];
            if (!match) return;
            const res = substituteMatchPlayer(
              room,
              match,
              manager.clubId,
              String(msg.outPlayerId || ''),
              String(msg.inPlayerId || '')
            );
            if (!res.ok) {
              sendTo(ws, { type: 'error', message: res.error });
              return;
            }
            broadcastRoom(room.roomCode, {
              type: 'match:tick',
              liveMatches: room.liveMatches,
            });
            break;
          }

          case 'round:advanceDay': {
            if (room.phase !== 'PREPARACAO') return;
            advanceOneDay(room);
            broadcastRoomState(room);
            break;
          }

          case 'round:advanceNext': {
            if (room.phase !== 'POS_RODADA') return;
            applyWeeklyTrainingAndProgress(room, true);
            broadcastRoomState(room);
            break;
          }

          case 'round:newSeason': {
            if (room.phase !== 'FIM_TEMPORADA') return;
            startNewSeason(room);
            broadcastRoomState(room);
            break;
          }

          case 'chat:send': {
            const text = String(msg.text || '').trim().slice(0, 240);
            if (!text) return;
            const club = manager.clubId ? room.clubs[manager.clubId] : null;
            room.chat.push({
              id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              managerName: manager.name,
              clubShort: club?.shortName ?? 'LIVRE',
              color: club?.primaryColor ?? '#64748B',
              text,
              timestamp: Date.now(),
            });
            room.chat = room.chat.slice(-60);
            broadcastRoomState(room);
            break;
          }
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      clients.delete(conn);
      if (conn.roomCode && conn.managerId) {
        const room = rooms.get(conn.roomCode);
        if (room) {
          const m = room.managers.find((item) => item.id === conn.managerId);
          if (m) {
            m.online = false;
            m.ready = false;
            broadcastRoomState(room);
          }
        }
      }
    });
  });

  // Authoritative real-time match simulation loop (150ms ticks)
  setInterval(() => {
    for (const room of rooms.values()) {
      if (room.phase !== 'AO_VIVO') continue;

      const matches = Object.values(room.liveMatches);
      if (matches.length === 0) continue;

      let anyFinishedNow = false;
      for (const match of matches) {
        const finished = stepLiveMatch(room, match);
        if (finished) {
          finalizeMatchResults(room, match);
          anyFinishedNow = true;
        }
      }

      const allFinished = matches.every((m) => m.half === 'FT');
      if (allFinished) {
        const allLeaguesDone = Object.values(room.leagues).every(
          (lg) => lg.leaguePhase === 'ENCERRADA' || lg.currentRound >= lg.totalRounds
        );
        room.phase = allLeaguesDone ? 'FIM_TEMPORADA' : 'POS_RODADA';
        broadcastRoomState(room);
      } else if (anyFinishedNow) {
        broadcastRoomState(room);
      } else {
        broadcastRoom(room.roomCode, {
          type: 'match:tick',
          liveMatches: room.liveMatches,
        });
      }
    }
  }, 150);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Prancheta Pro server listening on http://localhost:${port}`);
  });
}

bootstrap();
