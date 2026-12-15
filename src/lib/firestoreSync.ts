import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ClientMessage,
  LeagueId,
  LiveMatchState,
  ManagerPresence,
  Mentality,
  Player,
  RoomState,
  SaveSummary,
  SeasonStartPreset,
} from '../../shared/types';
import { createInitialRoom } from '../../server/seedData';
import {
  finalizeMatchResults,
  stepLiveMatch,
  substituteMatchPlayer,
} from '../../server/matchEngine';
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
  renewPlayerContract,
  resignFromClub,
  respondToClubOffer,
  respondToFriendly,
  scheduleFriendly,
  scoutPlayer,
  submitTransferOffer,
  toggleLoyalStaff,
  togglePlayerRegistration,
  togglePlayerSquadTier,
  togglePlayerTransferList,
  updateClubTactics,
  updateMatchLogistics,
  validateLineupRegistration,
} from '../../server/transferEngine';
import {
  likeSocialPost,
  postClubSocialUpdate,
  replyToSocialPost,
} from '../../server/mediaEngine';
import {
  advanceOneDay,
  applyWeeklyTrainingAndProgress,
  computeDaysUntilNextMatchday,
  getPlayerBucketId,
  partitionPlayersByBucket,
  startNewSeason,
  startRoundMatches,
} from '../../shared/dayEngine';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebaseConfig';

export interface FirestoreLiveCommand {
  uid: string;
  clubId: string | null;
  type: 'MENTALITY' | 'SUB' | 'SPEED' | 'PAUSE';
  matchId: string;
  mentality?: Mentality;
  outPlayerId?: string;
  inPlayerId?: string;
  speed?: 1 | 2 | 4;
  seq: number;
}

interface FirestoreRoomDoc {
  roomCode: string;
  saveName: string;
  hostUid: string;
  memberUids: string[];
  statePayload: Omit<RoomState, 'players' | 'liveMatches'>;
  createdAt: unknown;
  updatedAt: unknown;
}

interface FirestoreSquadDoc {
  bucketId: string;
  players: Record<string, Player>;
  updatedAt: unknown;
}

interface FirestoreLiveDoc {
  hostUid: string;
  liveMatches: Record<string, LiveMatchState>;
  commands: Record<string, FirestoreLiveCommand>;
  updatedAt: unknown;
}

/**
 * Recursively removes keys with `undefined` values so Firestore never rejects optional properties.
 */
export function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

export function generateOnlineRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function buildStatePayload(room: RoomState): Omit<RoomState, 'players' | 'liveMatches'> {
  return stripUndefined({
    roomCode: room.roomCode,
    saveName: room.saveName,
    season: room.season,
    seasonStartPreset: room.seasonStartPreset ?? 'EUROPA_JUL',
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    currentDate: room.currentDate,
    daysUntilMatchday: room.daysUntilMatchday ?? 7,
    transferWindowAlwaysOpen: room.transferWindowAlwaysOpen,
    phase: room.phase,
    leagues: room.leagues,
    cups: room.cups ?? {},
    calendarEvents: room.calendarEvents ?? [],
    freeAgentStaff: room.freeAgentStaff ?? [],
    isFifaBreak: Boolean(room.isFifaBreak),
    fifaBreakLabel: room.fifaBreakLabel,
    youthIntakeDoneSeason: room.youthIntakeDoneSeason,
    managers: room.managers,
    clubs: room.clubs,
    fixtures: room.fixtures,
    friendlies: room.friendlies,
    offers: room.offers,
    news: room.news,
    mediaFeed: room.mediaFeed,
    socialPosts: room.socialPosts,
    chat: room.chat,
    updatedAt: Date.now(),
  });
}

async function commitBucketsInChunks(
  roomCode: string,
  buckets: Record<string, Record<string, Player>>,
  targetBucketIds: string[],
  livePatch?: Record<string, unknown>
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const CHUNK_SIZE = 8;
  for (let i = 0; i < targetBucketIds.length; i += CHUNK_SIZE) {
    const slice = targetBucketIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const bucketId of slice) {
      batch.set(doc(db, 'rooms', code, 'squads', bucketId), {
        bucketId,
        players: stripUndefined(buckets[bucketId] ?? {}),
        updatedAt: serverTimestamp(),
      });
    }
    if (livePatch && i + CHUNK_SIZE >= targetBucketIds.length) {
      batch.set(doc(db, 'rooms', code, 'live', 'current'), livePatch);
    }
    await batch.commit();
  }
  if (livePatch && targetBucketIds.length === 0) {
    await setDoc(doc(db, 'rooms', code, 'live', 'current'), livePatch);
  }
}

export async function ensureUserProfile(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const cleanName = displayName.trim().slice(0, 60) || 'Técnico';
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.displayName !== cleanName) {
      await updateDoc(ref, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listUserOnlineRooms(uid: string): Promise<SaveSummary[]> {
  const path = 'rooms';
  try {
    const q = query(
      collection(db, 'rooms'),
      where('memberUids', 'array-contains', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as FirestoreRoomDoc;
        const p = data.statePayload;
        return {
          roomCode: data.roomCode,
          saveName: data.saveName,
          season: p?.season ?? 1,
          currentRound: p?.currentRound ?? 0,
          currentDate: p?.currentDate ?? '2026-07-03',
          updatedAt: p?.updatedAt ?? Date.now(),
          managers: (p?.managers ?? []).map((m) => ({
            name: m.name,
            clubName: m.clubId ? p?.clubs?.[m.clubId]?.name ?? null : null,
          })),
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOnlineRoom(
  hostUid: string,
  managerName: string,
  saveName: string,
  importedState?: RoomState,
  seasonStartPreset: SeasonStartPreset = 'EUROPA_JUL'
): Promise<string> {
  const roomCode = generateOnlineRoomCode();
  const cleanSave = (saveName || 'Liga Online Várzea 27').trim().slice(0, 80);
  const cleanName = (managerName || 'Técnico 1').trim().slice(0, 60);

  const baseRoom: RoomState = importedState
    ? {
        ...importedState,
        roomCode,
        saveName: cleanSave,
        managers: [
          {
            id: hostUid,
            name: cleanName,
            clubId: importedState.managers[0]?.clubId ?? null,
            online: true,
            ready: false,
            reputation: importedState.managers[0]?.reputation ?? 60,
            careerHistory: importedState.managers[0]?.careerHistory ?? [],
            jobOffers: [],
          },
        ],
      }
    : createInitialRoom(roomCode, cleanSave, seasonStartPreset);

  if (!importedState) {
    baseRoom.managers = [
      {
        id: hostUid,
        name: cleanName,
        clubId: null,
        online: true,
        ready: false,
        reputation: 60,
        careerHistory: [],
        jobOffers: [],
      },
    ];
  }

  const roomPath = `rooms/${roomCode}`;
  try {
    await setDoc(doc(db, 'rooms', roomCode), {
      roomCode,
      saveName: cleanSave,
      hostUid,
      memberUids: [hostUid],
      statePayload: buildStatePayload(baseRoom),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const buckets = partitionPlayersByBucket(baseRoom.players, baseRoom.clubs);
    await commitBucketsInChunks(roomCode, buckets, Object.keys(buckets), {
      hostUid,
      liveMatches: {},
      commands: {},
      updatedAt: serverTimestamp(),
    });
    return roomCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, roomPath);
  }
}

export async function joinOnlineRoom(
  roomCode: string,
  uid: string,
  managerName: string
): Promise<boolean> {
  const code = roomCode.trim().toUpperCase();
  const roomPath = `rooms/${code}`;
  const cleanName = (managerName || 'Técnico').trim().slice(0, 60);

  try {
    const roomRef = doc(db, 'rooms', code);
    const exists = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return false;
      const data = snap.data() as FirestoreRoomDoc;
      const payload = structuredClone(data.statePayload);
      const alreadyMember = data.memberUids.includes(uid);
      const nextMemberUids = alreadyMember
        ? data.memberUids
        : [...data.memberUids, uid];

      const existingMgr = payload.managers.find((m) => m.id === uid);
      if (existingMgr) {
        existingMgr.name = cleanName;
        existingMgr.online = true;
      } else {
        payload.managers.push({
          id: uid,
          name: cleanName,
          clubId: null,
          online: true,
          ready: false,
          reputation: 60,
          careerHistory: [],
          jobOffers: [],
        });
      }
      payload.updatedAt = Date.now();

      tx.update(roomRef, {
        memberUids: nextMemberUids,
        statePayload: stripUndefined(payload),
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    return exists;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

export async function deleteOnlineRoom(roomCode: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const path = `rooms/${code}`;
  try {
    await deleteDoc(doc(db, 'rooms', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface OnlineRoomSubscription {
  unsubscribe: () => void;
  getHostUid: () => string | null;
}

export function subscribeOnlineRoom(
  roomCode: string,
  onRoomUpdate: (room: RoomState, hostUid: string) => void,
  onLiveCommands: (commands: Record<string, FirestoreLiveCommand>, hostUid: string) => void,
  onError: (msg: string) => void
): OnlineRoomSubscription {
  const code = roomCode.trim().toUpperCase();
  let latestRoomPayload: Omit<RoomState, 'players' | 'liveMatches'> | null = null;
  let latestPlayers: Record<string, Player> = {};
  let latestLiveMatches: Record<string, LiveMatchState> = {};
  let latestHostUid: string | null = null;
  let squadsLoaded = false;

  const emitIfReady = () => {
    if (!latestRoomPayload || !squadsLoaded || !latestHostUid) return;
    const fullRoom: RoomState = {
      ...latestRoomPayload,
      players: latestPlayers,
      liveMatches: latestLiveMatches,
    };
    onRoomUpdate(fullRoom, latestHostUid);
  };

  const unsubRoom: Unsubscribe = onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onError(`Liga ${code} não encontrada no Firestore.`);
        return;
      }
      const data = snap.data() as FirestoreRoomDoc;
      latestHostUid = data.hostUid;
      latestRoomPayload = data.statePayload;
      emitIfReady();
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
    }
  );

  const unsubSquads: Unsubscribe = onSnapshot(
    collection(db, 'rooms', code, 'squads'),
    (snap) => {
      const merged: Record<string, Player> = {};
      snap.forEach((docSnap) => {
        const bucket = docSnap.data() as FirestoreSquadDoc;
        if (bucket.players) {
          Object.assign(merged, bucket.players);
        }
      });
      latestPlayers = merged;
      squadsLoaded = true;
      emitIfReady();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `rooms/${code}/squads`);
    }
  );

  const unsubLive: Unsubscribe = onSnapshot(
    doc(db, 'rooms', code, 'live', 'current'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreLiveDoc;
      latestLiveMatches = data.liveMatches ?? {};
      emitIfReady();
      if (data.commands && Object.keys(data.commands).length > 0 && latestHostUid) {
        onLiveCommands(data.commands, latestHostUid);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `rooms/${code}/live/current`);
    }
  );

  return {
    unsubscribe: () => {
      unsubRoom();
      unsubSquads();
      unsubLive();
    },
    getHostUid: () => latestHostUid,
  };
}

export async function pushRoomSnapshotToFirestore(
  roomCode: string,
  room: RoomState,
  opts?: { syncAllPlayers?: boolean; touchedBuckets?: string[]; syncLive?: boolean }
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      statePayload: buildStatePayload(room),
      updatedAt: serverTimestamp(),
    });

    if (opts?.syncAllPlayers || (opts?.touchedBuckets && opts.touchedBuckets.length > 0)) {
      const buckets = partitionPlayersByBucket(room.players, room.clubs);
      const targets = opts.syncAllPlayers
        ? Object.keys(buckets)
        : opts.touchedBuckets ?? [];
      await commitBucketsInChunks(code, buckets, targets);
    }

    if (opts?.syncLive) {
      await updateDoc(doc(db, 'rooms', code, 'live', 'current'), {
        liveMatches: stripUndefined(room.liveMatches),
        commands: {},
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function pushLiveMatchTickToFirestore(
  roomCode: string,
  liveMatches: Record<string, LiveMatchState>,
  clearCommands = true
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const path = `rooms/${code}/live/current`;
  try {
    const patch: Record<string, unknown> = {
      liveMatches: stripUndefined(liveMatches),
      updatedAt: serverTimestamp(),
    };
    if (clearCommands) {
      patch.commands = {};
    }
    await updateDoc(doc(db, 'rooms', code, 'live', 'current'), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendLiveCommandToFirestore(
  roomCode: string,
  cmd: FirestoreLiveCommand
): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const path = `rooms/${code}/live/current`;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'rooms', code, 'live', 'current');
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreLiveDoc;
      const nextCommands = {
        ...(data.commands ?? {}),
        [cmd.uid]: stripUndefined(cmd),
      };
      tx.update(ref, {
        commands: nextCommands,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Executes any manager action against the Firestore room cleanly and syncs only touched buckets.
 */
export async function applyOnlineAction(
  roomCode: string,
  uid: string,
  currentRoom: RoomState,
  msg: ClientMessage
): Promise<{ ok: boolean; error?: string }> {
  const room = structuredClone(currentRoom);
  const manager = room.managers.find((m) => m.id === uid);
  if (!manager) {
    return { ok: false, error: 'Treinador não encontrado nesta sala.' };
  }
  const myClubId = manager.clubId;
  const myClub = myClubId ? room.clubs[myClubId] : null;
  const myLeague = myClub ? room.leagues[myClub.leagueId] : null;

  let syncAllPlayers = false;
  const touchedBuckets = new Set<string>();
  let syncLive = false;

  switch (msg.type) {
    case 'club:select': {
      const targetClub = room.clubs[msg.clubId];
      if (!targetClub) return { ok: false, error: 'Clube inválido.' };
      if (targetClub.managerId && targetClub.managerId !== uid) {
        return { ok: false, error: `Clube já escolhido por ${targetClub.managerName}.` };
      }
      if (myClub) {
        myClub.managerId = null;
        myClub.managerName = 'CPU';
      }
      hireManagerToClub(room, manager, targetClub);
      break;
    }

    case 'league:start': {
      if (!myClub) return { ok: false, error: 'Escolha um clube antes de iniciar a liga.' };
      room.phase = 'PREPARACAO';
      room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
      for (const m of room.managers) m.ready = false;
      room.news.unshift({
        id: `news-start-${Date.now()}`,
        timestamp: Date.now(),
        type: 'LIGA',
        text: `CARREIRA ONLINE INICIADA (${room.saveName}): Bom jogo aos treinadores!`,
      });
      break;
    }

    case 'round:advanceDay':
    case 'round:toggleReady': {
      const force = 'force' in msg ? Boolean(msg.force) : false;
      const roomRef = doc(db, 'rooms', roomCode.trim().toUpperCase());
      let advancedToMatchday = false;
      let didAdvanceCalendar = false;
      let daySyncInfo: { playersTouchedAll: boolean; touchedClubIds: string[] } = {
        playersTouchedAll: false,
        touchedClubIds: [],
      };

      const txRes = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return { ok: false, error: 'Sala não encontrada.' };
        const data = snap.data() as FirestoreRoomDoc;
        const txRoom: RoomState = {
          ...structuredClone(data.statePayload),
          players: room.players,
          liveMatches: room.liveMatches,
        };
        if (txRoom.phase !== 'PREPARACAO') {
          return { ok: false, error: 'Aguarde o fim da rodada atual.' };
        }
        const txMgr = txRoom.managers.find((m) => m.id === uid);
        if (!txMgr) return { ok: false, error: 'Treinador não encontrado.' };

        const activeHumans = txRoom.managers.filter((m) => m.online);
        const targetHumans = activeHumans.length > 0 ? activeHumans : txRoom.managers;
        const isSolo = targetHumans.length <= 1;

        if (isSolo || force) {
          txMgr.ready = true;
        } else {
          txMgr.ready = !txMgr.ready;
        }

        const shouldAdvance =
          isSolo || force || (targetHumans.length > 0 && targetHumans.every((m) => m.ready));

        if (shouldAdvance) {
          const checkLineups =
            msg.type === 'round:toggleReady' ||
            ((txRoom.daysUntilMatchday ?? 7) <= 1 &&
              targetHumans.some((hm) => {
                const c = hm.clubId ? txRoom.clubs[hm.clubId] : null;
                return c && txRoom.leagues[c.leagueId]?.leaguePhase === 'EM_ANDAMENTO';
              }));

          if (checkLineups) {
            for (const hm of targetHumans) {
              if (hm.clubId && txRoom.clubs[hm.clubId]) {
                const club = txRoom.clubs[hm.clubId];
                const check = validateLineupRegistration(txRoom, club, club.lineupIds);
                if (!check.ok) {
                  hm.ready = false;
                  tx.update(roomRef, {
                    statePayload: buildStatePayload(txRoom),
                    updatedAt: serverTimestamp(),
                  });
                  return {
                    ok: false,
                    error: `${club.shortName}: ${check.error}`,
                  };
                }
              }
            }
          }

          if (msg.type === 'round:advanceDay') {
            daySyncInfo = advanceOneDay(txRoom);
          } else {
            startRoundMatches(txRoom);
            daySyncInfo = { playersTouchedAll: true, touchedClubIds: [] };
          }
          didAdvanceCalendar = true;
          advancedToMatchday = (txRoom.phase as string) === 'AO_VIVO';
        }

        tx.update(roomRef, {
          statePayload: buildStatePayload(txRoom),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, txRoom, hostUid: data.hostUid };
      });

      if (!txRes.ok) return { ok: false, error: txRes.error };

      if (didAdvanceCalendar && txRes.txRoom) {
        const buckets = partitionPlayersByBucket(txRes.txRoom.players, txRes.txRoom.clubs);
        let targetBucketIds: string[] = [];
        if (daySyncInfo.playersTouchedAll || advancedToMatchday) {
          targetBucketIds = Object.keys(buckets);
        } else if (daySyncInfo.touchedClubIds.length > 0) {
          const touchedSet = new Set(daySyncInfo.touchedClubIds);
          const dirty = new Set<string>();
          for (const p of Object.values(txRes.txRoom.players)) {
            if (p.clubId && touchedSet.has(p.clubId)) {
              dirty.add(getPlayerBucketId(p, txRes.txRoom.clubs));
            }
          }
          targetBucketIds = Array.from(dirty);
        }

        const livePatch = advancedToMatchday
          ? {
              hostUid: txRes.hostUid ?? room.managers[0]?.id ?? uid,
              liveMatches: stripUndefined(txRes.txRoom.liveMatches),
              commands: {},
              updatedAt: serverTimestamp(),
            }
          : undefined;

        await commitBucketsInChunks(roomCode, buckets, targetBucketIds, livePatch);
      }
      return { ok: true };
    }

    case 'round:advanceNext': {
      if (room.phase !== 'POS_RODADA') return { ok: false, error: 'Partidas ainda em andamento.' };
      applyWeeklyTrainingAndProgress(room, true);
      const activeClubs = new Set<string>();
      for (const m of room.managers) {
        if (m.clubId) activeClubs.add(m.clubId);
      }
      const buckets = partitionPlayersByBucket(room.players, room.clubs);
      const dirtyBuckets = new Set<string>();
      for (const p of Object.values(room.players)) {
        if (p.clubId && activeClubs.has(p.clubId)) {
          dirtyBuckets.add(getPlayerBucketId(p, room.clubs));
        }
      }
      await commitBucketsInChunks(roomCode, buckets, Array.from(dirtyBuckets), {
        hostUid: manager.id,
        liveMatches: {},
        commands: {},
        updatedAt: serverTimestamp(),
      });
      room.phase = 'PREPARACAO';
      room.currentRound += 1;
      room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
      for (const m of room.managers) m.ready = false;
      await pushRoomSnapshotToFirestore(roomCode, room, { syncLive: true });
      return { ok: true };
    }

    case 'round:newSeason': {
      startNewSeason(room);
      syncAllPlayers = true;
      syncLive = true;
      break;
    }

    case 'tactics:update': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = updateClubTactics(room, myClub.id, msg);
      if (!res.ok) return res;
      break;
    }

    case 'training:update': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      if (msg.training) myClub.training = msg.training;
      if (msg.trainingIntensity) myClub.trainingIntensity = msg.trainingIntensity;
      if (msg.playerId && msg.individualTraining && room.players[msg.playerId]?.clubId === myClub.id) {
        room.players[msg.playerId].individualTraining = msg.individualTraining;
        touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      }
      break;
    }

    case 'logistics:update': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = updateMatchLogistics(room, myClub.id, msg.logistics);
      if (!res.ok) return res;
      break;
    }

    case 'friendly:schedule': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = scheduleFriendly(room, myClub.id, msg.opponentId, msg.venueType, msg.tourLocation);
      if (!res.ok) return res;
      break;
    }

    case 'friendly:respond': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = respondToFriendly(room, myClub.id, msg.friendlyId, msg.accept);
      if (!res.ok) return res;
      break;
    }

    case 'player:toggleRegistration': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = togglePlayerRegistration(room, myClub.id, msg.playerId);
      if (!res.ok) return res;
      break;
    }

    case 'player:toggleSquadTier': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = togglePlayerSquadTier(room, myClub.id, msg.playerId, msg.targetTier);
      if (!res.ok) return res;
      touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      break;
    }

    case 'player:toggleTransferList': {
      if (!myClub || !myLeague) return { ok: false, error: 'Sem clube ativo.' };
      const res = togglePlayerTransferList(room, myClub.id, msg.playerId, msg.transferListed, msg.askingPrice);
      if (!res.ok) return res;
      touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      break;
    }

    case 'player:renewContract': {
      if (!myClub || !myLeague) return { ok: false, error: 'Sem clube ativo.' };
      const res = renewPlayerContract(room, myClub.id, msg.playerId, msg.wage, msg.years);
      if (!res.ok) return res;
      touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      break;
    }

    case 'staff:hire': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = hireStaffMember(room, myClub.id, msg.staffId);
      if (!res.ok) return res;
      break;
    }

    case 'staff:toggleLoyal': {
      const res = toggleLoyalStaff(room, uid, msg.staffId);
      if (!res.ok) return res;
      break;
    }

    case 'market:scout': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const res = scoutPlayer(room, myClub.id, msg.playerId);
      if (!res.ok) return res;
      break;
    }

    case 'market:offer': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const targetPlayer = room.players[msg.playerId];
      const oldBucket = getPlayerBucketId(targetPlayer, room.clubs);
      const res = submitTransferOffer(room, {
        playerId: msg.playerId,
        fromClubId: myClub.id,
        fee: msg.fee,
        swapPlayerId: msg.swapPlayerId,
        sellOnPct: msg.sellOnPct,
        offeredWage: msg.offeredWage,
        contractYears: msg.contractYears,
        signingBonus: msg.signingBonus,
        role: msg.role,
      });
      if (!res.ok) return res;
      touchedBuckets.add(oldBucket);
      touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      break;
    }

    case 'market:respondClub': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const offer = room.offers.find((o) => o.id === msg.offerId);
      const res = respondToClubOffer(room, myClub.id, msg.offerId, msg.decision, msg.counterFee);
      if (!res.ok) return res;
      if (offer) {
        const pl = room.players[offer.playerId];
        if (pl) touchedBuckets.add(getPlayerBucketId(pl, room.clubs));
      }
      break;
    }

    case 'market:negotiatePlayer': {
      if (!myClub) return { ok: false, error: 'Sem clube ativo.' };
      const offer = room.offers.find((o) => o.id === msg.offerId);
      const res = negotiatePlayerContract(room, myClub.id, msg.offerId, {
        offeredWage: msg.offeredWage,
        contractYears: msg.contractYears,
        signingBonus: msg.signingBonus,
        role: msg.role,
      });
      if (!res.ok) return res;
      if (offer) {
        const pl = room.players[offer.playerId];
        if (pl) touchedBuckets.add(getPlayerBucketId(pl, room.clubs));
      }
      break;
    }

    case 'social:post': {
      const res = postClubSocialUpdate(room, uid, msg.text);
      if (!res.ok) return res;
      break;
    }

    case 'social:like': {
      likeSocialPost(room, uid, msg.postId);
      break;
    }

    case 'social:reply': {
      const res = replyToSocialPost(room, uid, msg.postId, msg.text);
      if (!res.ok) return res;
      break;
    }

    case 'career:resign': {
      const res = resignFromClub(room, uid);
      if (!res.ok) return res;
      break;
    }

    case 'career:acceptJob': {
      const res = acceptJobOffer(room, uid, msg.offerId, Boolean(msg.bringLoyalStaff));
      if (!res.ok) return res;
      break;
    }

    case 'career:applyClub': {
      const res = applyForClubJob(room, uid, msg.clubId, Boolean(msg.bringLoyalStaff));
      if (!res.ok) return res;
      break;
    }

    case 'chat:send': {
      const clean = msg.text.trim().slice(0, 220);
      if (!clean) return { ok: false, error: 'Mensagem vazia.' };
      room.chat.unshift({
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        managerName: manager.name,
        clubShort: myClub ? myClub.shortName : 'LIVRE',
        color: myClub ? myClub.primaryColor : '#10B981',
        text: clean,
        timestamp: Date.now(),
      });
      room.chat = room.chat.slice(0, 50);
      break;
    }

    case 'editor:updateClub': {
      editorUpdateClub(room, msg.clubId, msg.patch);
      break;
    }

    case 'editor:updatePlayer': {
      editorUpdatePlayer(room, msg.playerId, msg.patch);
      touchedBuckets.add(getPlayerBucketId(room.players[msg.playerId], room.clubs));
      break;
    }

    case 'editor:movePlayer': {
      const oldPl = room.players[msg.playerId];
      const oldBucket = getPlayerBucketId(oldPl, room.clubs);
      editorMovePlayer(room, msg.playerId, msg.targetClubId);
      const newBucket = getPlayerBucketId(room.players[msg.playerId], room.clubs);
      touchedBuckets.add(oldBucket);
      touchedBuckets.add(newBucket);
      break;
    }

    case 'editor:createPlayer': {
      const res = editorCreatePlayer(room, msg);
      if (!res.ok) return res;
      touchedBuckets.add(getPlayerBucketId(res.player, room.clubs));
      break;
    }

    case 'editor:importPlayers': {
      const res = editorImportPlayers(room, msg.players);
      if (!res.ok) return res;
      syncAllPlayers = true;
      break;
    }

    case 'editor:updateLeague': {
      const res = editorUpdateLeague(room, msg.leagueId, msg.patch);
      if (!res.ok) return res;
      break;
    }

    case 'editor:updateStaff': {
      const res = editorUpdateStaff(room, msg.clubId, msg.staffMember);
      if (!res.ok) return res;
      break;
    }

    case 'editor:toggleTransferWindowMode': {
      room.transferWindowAlwaysOpen = !room.transferWindowAlwaysOpen;
      break;
    }

    case 'match:setSpeed':
    case 'match:togglePause':
    case 'match:liveMentality':
    case 'match:substitute': {
      // Sent via lightweight live command channel for instant head-to-head sync
      await sendLiveCommandToFirestore(roomCode, {
        uid,
        clubId: myClubId,
        type:
          msg.type === 'match:setSpeed'
            ? 'SPEED'
            : msg.type === 'match:togglePause'
              ? 'PAUSE'
              : msg.type === 'match:liveMentality'
                ? 'MENTALITY'
                : 'SUB',
        matchId: msg.matchId,
        speed: msg.type === 'match:setSpeed' ? msg.speed : undefined,
        mentality: msg.type === 'match:liveMentality' ? msg.mentality : undefined,
        outPlayerId: msg.type === 'match:substitute' ? msg.outPlayerId : undefined,
        inPlayerId: msg.type === 'match:substitute' ? msg.inPlayerId : undefined,
        seq: Date.now(),
      });
      return { ok: true };
    }
  }

  await pushRoomSnapshotToFirestore(roomCode, room, {
    syncAllPlayers,
    touchedBuckets: Array.from(touchedBuckets),
    syncLive,
  });

  return { ok: true };
}

export function applyIncomingLiveCommands(
  room: RoomState,
  commands: Record<string, FirestoreLiveCommand>,
  processedSeqs: Map<string, number>
): boolean {
  let changed = false;
  for (const [uid, cmd] of Object.entries(commands)) {
    const prevSeq = processedSeqs.get(uid) ?? 0;
    if (cmd.seq <= prevSeq) continue;
    processedSeqs.set(uid, cmd.seq);

    const m = room.liveMatches[cmd.matchId];
    if (!m) continue;
    changed = true;

    if (cmd.type === 'SPEED' && cmd.speed) {
      m.speed = cmd.speed;
    } else if (cmd.type === 'PAUSE') {
      if (m.half === 'HT') {
        m.half = 2;
        m.paused = false;
      } else {
        m.paused = !m.paused;
      }
    } else if (cmd.type === 'MENTALITY' && cmd.mentality && cmd.clubId) {
      if (m.homeClubId === cmd.clubId) m.homeMentality = cmd.mentality;
      if (m.awayClubId === cmd.clubId) m.awayMentality = cmd.mentality;
    } else if (cmd.type === 'SUB' && cmd.clubId && cmd.outPlayerId && cmd.inPlayerId) {
      substituteMatchPlayer(room, m, cmd.clubId, cmd.outPlayerId, cmd.inPlayerId);
    }
  }
  return changed;
}

export function stepOnlineHostMatches(room: RoomState): {
  changed: boolean;
  allFinished: boolean;
} {
  let changed = false;
  const matches = Object.values(room.liveMatches);
  for (const match of matches) {
    if (match.half !== 'FT') {
      const beforeMin = match.minute;
      const beforeHalf = match.half;
      const beforeScore = `${match.homeGoals}-${match.awayGoals}`;
      const beforeEvents = match.events.length;
      const finishedNow = stepLiveMatch(room, match);
      if (finishedNow) {
        finalizeMatchResults(room, match);
        changed = true;
      } else if (
        match.minute !== beforeMin ||
        match.half !== beforeHalf ||
        match.events.length !== beforeEvents ||
        `${match.homeGoals}-${match.awayGoals}` !== beforeScore
      ) {
        changed = true;
      } else {
        // Ball/player movement updates every tick for smooth 3D sync
        changed = true;
      }
    }
  }
  const allFinished = matches.length > 0 && matches.every((m) => m.half === 'FT');
  if (allFinished && room.phase === 'AO_VIVO') {
    const allLeaguesDone = Object.values(room.leagues).every(
      (lg) => lg.leaguePhase === 'ENCERRADA' || lg.currentRound >= lg.totalRounds
    );
    room.phase = allLeaguesDone ? 'FIM_TEMPORADA' : 'POS_RODADA';
    changed = true;
  }
  return { changed, allFinished };
}
