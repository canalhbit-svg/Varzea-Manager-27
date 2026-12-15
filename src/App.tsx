import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Inbox,
  Users,
  ClipboardList,
  ShoppingBag,
  CalendarDays,
  Wallet,
  HeartPulse,
  Newspaper,
  Radio,
  Sliders,
  Copy,
  Check,
  Play,
  LogOut,
  Menu,
  X,
  RotateCcw,
  Save,
  FolderOpen,
  FastForward,
  Briefcase,
  Globe,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { ClientMessage, RoomState, SaveSummary, SeasonStartPreset } from '../shared/types';
import { createInitialRoom } from '../server/seedData';
import {
  editorCreatePlayer,
  editorImportPlayers,
  editorMovePlayer,
  editorUpdateClub,
  editorUpdateLeague,
  editorUpdatePlayer,
  editorUpdateStaff,
} from '../server/transferEngine';
import { formatBRL, formatDateBR } from './lib/format';
import { auth, signInWithGoogle, signOutFirebase } from './firebaseConfig';
import {
  applyIncomingLiveCommands,
  applyOnlineAction,
  createOnlineRoom,
  deleteOnlineRoom,
  ensureUserProfile,
  joinOnlineRoom,
  listUserOnlineRooms,
  pushLiveMatchTickToFirestore,
  pushRoomSnapshotToFirestore,
  stepOnlineHostMatches,
  subscribeOnlineRoom,
} from './lib/firestoreSync';
import { ClubCrest } from './components/ClubCrest';
import { LobbyScreen, type LocalCareerEntry } from './components/LobbyScreen';
import { LeagueDashboard } from './components/LeagueDashboard';
import { SquadView } from './components/SquadView';
import { TacticsView } from './components/TacticsView';
import { TrainingWellnessView } from './components/TrainingWellnessView';
import { LogisticsFriendliesView } from './components/LogisticsFriendliesView';
import { MarketView } from './components/MarketView';
import { MediaSocialView } from './components/MediaSocialView';
import { FinancesView } from './components/FinancesView';
import { StaffView } from './components/StaffView';
import { LiveMatchView } from './components/LiveMatchView';
import { EditorView } from './components/EditorView';

type MainTab =
  | 'dashboard'
  | 'squad'
  | 'tactics'
  | 'staff'
  | 'market'
  | 'league'
  | 'finances'
  | 'training'
  | 'media'
  | 'live'
  | 'editor';

const LOCAL_SAVES_KEY = 'varzea_manager_27_saves';

function readLocalSavesMap(): Record<string, RoomState> {
  try {
    const raw = localStorage.getItem(LOCAL_SAVES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, RoomState>;
  } catch {
    return {};
  }
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [managerName, setManagerName] = useState<string>(
    () => localStorage.getItem('prancheta_manager_name') || ''
  );
  const [roomCode, setRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('room');
    return fromUrl ? fromUrl.toUpperCase().trim() : null;
  });

  const [room, setRoom] = useState<RoomState | null>(null);
  const [hostUid, setHostUid] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [localVersion, setLocalVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [advancingDay, setAdvancingDay] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('dashboard');
  const [lobbyEditorOpen, setLobbyEditorOpen] = useState(false);
  const [preGameEditorOpen, setPreGameEditorOpen] = useState(false);
  const [customDraftDb, setCustomDraftDb] = useState<RoomState | null>(() => {
    try {
      const raw = localStorage.getItem('vm27_custom_db');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as RoomState;
      return parsed?.clubs && parsed?.players && parsed?.leagues ? parsed : null;
    } catch {
      return null;
    }
  });
  const [draftWorkingDb, setDraftWorkingDb] = useState<RoomState | null>(null);
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roomRef = useRef<RoomState | null>(null);
  const processedCmdSeqsRef = useRef<Map<string, number>>(new Map());
  const fileImportRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  // Auth Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        const defaultName = user.displayName || user.email?.split('@')[0] || 'Técnico';
        setManagerName((prev) => {
          const val = prev.trim() || defaultName;
          localStorage.setItem('prancheta_manager_name', val);
          return val;
        });
        void ensureUserProfile(user.uid, defaultName);
      }
    });
    return unsub;
  }, []);

  const fetchCloudSaves = useCallback(async () => {
    if (!firebaseUser) {
      setSaves([]);
      return;
    }
    try {
      const list = await listUserOnlineRooms(firebaseUser.uid);
      setSaves(list);
    } catch {
      // Errors surface via ErrorBoundary/toast
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser && !roomCode) {
      void fetchCloudSaves();
    }
  }, [authReady, firebaseUser, roomCode, fetchCloudSaves]);

  // Subscribe to Firestore room when roomCode + firebaseUser are active
  useEffect(() => {
    if (!authReady || !firebaseUser || !roomCode) {
      setRoom(null);
      setHostUid(null);
      return;
    }
    let active = true;
    let unsub: (() => void) | null = null;

    (async () => {
      try {
        const found = await joinOnlineRoom(
          roomCode,
          firebaseUser.uid,
          managerName.trim() || firebaseUser.displayName || 'Técnico'
        );
        if (!active) return;
        if (!found) {
          setLocalError(`Liga "${roomCode}" não encontrada. Verifique o código de 6 caracteres.`);
          setRoomCode(null);
          return;
        }
        const sub = subscribeOnlineRoom(
          roomCode,
          (nextRoom, nextHostUid) => {
            if (!active) return;
            setRoom(nextRoom);
            setHostUid(nextHostUid);
          },
          (commands, latestHost) => {
            if (!active || !roomRef.current) return;
            if (firebaseUser.uid === latestHost) {
              applyIncomingLiveCommands(roomRef.current, commands, processedCmdSeqsRef.current);
            }
          },
          (msg) => {
            if (active) setLocalError(msg);
          }
        );
        unsub = sub.unsubscribe;
      } catch (err) {
        if (active) {
          setLocalError(err instanceof Error ? err.message : 'Erro ao conectar à liga online.');
        }
      }
    })();

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [authReady, firebaseUser, roomCode]);

  // Host Simulation Loop for synchronized 3D Live Matches
  useEffect(() => {
    if (!roomCode || !firebaseUser || !hostUid || firebaseUser.uid !== hostUid) return;
    if (!room || room.phase !== 'AO_VIVO') return;

    let lastPush = 0;
    const interval = window.setInterval(() => {
      const current = roomRef.current;
      if (!current || current.phase !== 'AO_VIVO') return;

      const working = structuredClone(current);
      const { changed, allFinished } = stepOnlineHostMatches(working);
      roomRef.current = working;
      setRoom(working);

      const now = Date.now();
      if (allFinished) {
        void pushRoomSnapshotToFirestore(roomCode, working, {
          syncAllPlayers: true,
          syncLive: true,
        });
      } else if (changed && now - lastPush >= 280) {
        lastPush = now;
        void pushLiveMatchTickToFirestore(roomCode, working.liveMatches, true);
      }
    }, 150);

    return () => window.clearInterval(interval);
  }, [roomCode, firebaseUser, hostUid, room?.phase]);

  const sendAction = useCallback(
    async (msg: ClientMessage) => {
      if (!roomCode || !firebaseUser || !roomRef.current) return;
      const isCalendarStep =
        msg.type === 'round:advanceDay' ||
        msg.type === 'round:toggleReady' ||
        msg.type === 'round:advanceNext' ||
        msg.type === 'round:newSeason';
      if (isCalendarStep) setAdvancingDay(true);
      setLocalError(null);
      try {
        const res = await applyOnlineAction(roomCode, firebaseUser.uid, roomRef.current, msg);
        if (!res.ok && res.error) {
          setLocalError(res.error);
        }
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        const msg =
          raw.includes('resource-exhausted') || raw.includes('Quota limit exceeded') || raw.includes('Free daily write units')
            ? 'Limite de cota diária do Firestore atingido (plano gratuito). O limite de gravações do Firebase foi alcançado e será resetado em 24 horas.'
            : raw;
        setLocalError(msg);
      } finally {
        if (isCalendarStep) setAdvancingDay(false);
      }
    },
    [roomCode, firebaseUser]
  );

  const handleSignInGoogle = async () => {
    setLocalError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Falha ao entrar com Google.');
    }
  };

  const handleSignOutGoogle = async () => {
    await signOutFirebase();
    setRoomCode(null);
    setRoom(null);
  };

  const handleNameChange = (name: string) => {
    setManagerName(name);
    localStorage.setItem('prancheta_manager_name', name);
  };

  const handleCreateSave = async (
    saveName: string,
    seasonStartPreset: SeasonStartPreset = 'EUROPA_JUL'
  ) => {
    if (!firebaseUser) return;
    setCreating(true);
    setLocalError(null);
    try {
      const code = await createOnlineRoom(
        firebaseUser.uid,
        managerName.trim() || firebaseUser.displayName || 'Técnico 1',
        saveName,
        customDraftDb ?? undefined,
        seasonStartPreset
      );
      const url = new URL(window.location.href);
      url.searchParams.set('room', code);
      window.history.replaceState({}, '', url.toString());
      setRoomCode(code);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erro ao criar liga online.');
    } finally {
      setCreating(false);
    }
  };

  const persistCustomDraft = useCallback((nextDb: RoomState | null) => {
    setCustomDraftDb(nextDb);
    try {
      if (nextDb) {
        localStorage.setItem('vm27_custom_db', JSON.stringify(nextDb));
      } else {
        localStorage.removeItem('vm27_custom_db');
      }
    } catch {
      // If full database exceeds localStorage quota, keep it safely in React state for the session
    }
  }, []);

  const openPreGameEditor = () => {
    setDraftWorkingDb((prev) =>
      prev ?? customDraftDb ?? createInitialRoom('DRAFT0', 'Database Personalizada')
    );
    setPreGameEditorOpen(true);
  };

  const mutateDraftDb = (mutator: (draft: RoomState) => void) => {
    setDraftWorkingDb((prev) => {
      const base = prev ?? createInitialRoom('DRAFT0', 'Database Personalizada');
      const copy = structuredClone(base);
      mutator(copy);
      return copy;
    });
  };

  const handleDeleteSave = async (code: string) => {
    try {
      await deleteOnlineRoom(code);
      void fetchCloudSaves();
    } catch {
      setLocalError('Somente o criador da liga pode excluí-la.');
    }
  };

  const handleJoinRoom = (code: string) => {
    setLocalError(null);
    const clean = code.trim().toUpperCase();
    const url = new URL(window.location.href);
    url.searchParams.set('room', clean);
    window.history.replaceState({}, '', url.toString());
    setRoomCode(clean);
  };

  const handleLeaveRoom = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
    setRoomCode(null);
    setRoom(null);
    setLobbyEditorOpen(false);
    void fetchCloudSaves();
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Career Persistence: LocalStorage + JSON Export / Import
  const handleSaveCareer = () => {
    if (!room) return;
    const savesMap = readLocalSavesMap();
    savesMap[room.roomCode] = room;
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(savesMap));
    setLocalVersion((v) => v + 1);

    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `varzea-manager-27-${room.roomCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Carreira salva no navegador (LocalStorage) e exportada em JSON.');
  };

  const handleImportJsonCareer = async (file: File) => {
    if (!firebaseUser) {
      setLocalError('Faça login com Google primeiro para restaurar a carreira online.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as RoomState;
      if (!parsed || !parsed.clubs || !parsed.players || !parsed.leagues) {
        setLocalError('Arquivo JSON inválido.');
        return;
      }
      setCreating(true);
      const code = await createOnlineRoom(
        firebaseUser.uid,
        managerName.trim() || 'Técnico 1',
        parsed.saveName || 'Carreira Importada',
        parsed
      );
      setLoadModalOpen(false);
      handleJoinRoom(code);
      showToast(`Carreira restaurada na nova sala online ${code}!`);
    } catch {
      setLocalError('Falha ao ler arquivo JSON de carreira.');
    } finally {
      setCreating(false);
    }
  };

  const handleLoadLocalCareer = async (key: string) => {
    if (!firebaseUser) return;
    const map = readLocalSavesMap();
    const target = map[key];
    if (!target) return;
    setCreating(true);
    try {
      const code = await createOnlineRoom(
        firebaseUser.uid,
        managerName.trim() || 'Técnico 1',
        target.saveName,
        target
      );
      setLoadModalOpen(false);
      handleJoinRoom(code);
      showToast(`Backup restaurado na sala online ${code}!`);
    } catch {
      setLocalError('Erro ao restaurar backup no Firestore.');
    } finally {
      setCreating(false);
    }
  };

  const localCareers = useMemo<LocalCareerEntry[]>(() => {
    const map = readLocalSavesMap();
    return Object.entries(map)
      .map(([key, r]) => ({
        key,
        roomCode: r.roomCode,
        saveName: r.saveName,
        season: r.season,
        currentRound: r.currentRound,
        currentDate: r.currentDate,
        savedAt: r.updatedAt || Date.now(),
      }))
      .sort((a, b) => b.savedAt - a.savedAt);
  }, [localVersion]);

  const managerId = firebaseUser?.uid ?? '';
  const myManager = room?.managers.find((m) => m.id === managerId) ?? null;
  const myClubId = myManager?.clubId ?? null;
  const myClub = myClubId && room ? room.clubs[myClubId] : null;
  const myLeague = myClub && room ? room.leagues[myClub.leagueId] : null;

  // Auto-switch to Live 3D view on kickoff & Finances/Career if fired
  const prevPhaseRef = useRef<string | null>(null);
  const prevClubIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!room) return;
    if (prevPhaseRef.current !== 'AO_VIVO' && room.phase === 'AO_VIVO') {
      setActiveTab('live');
    }
    if (room.phase !== 'LOBBY' && prevClubIdRef.current !== null && myClubId === null) {
      setActiveTab('finances');
    }
    prevPhaseRef.current = room.phase;
    prevClubIdRef.current = myClubId;
  }, [room, myClubId]);

  const pendingMarketCount = useMemo(() => {
    if (!room || !myClubId) return 0;
    return room.offers.filter(
      (o) =>
        (o.toClubId === myClubId && o.status === 'AGUARDANDO_CLUBE') ||
        (o.fromClubId === myClubId &&
          (o.status === 'CONTRAPROPOSTA_CLUBE' || o.status === 'NEGOCIANDO_JOGADOR'))
    ).length;
  }, [room, myClubId]);

  const pendingFriendlyCount = useMemo(() => {
    if (!room || !myClubId) return 0;
    return room.friendlies.filter(
      (f) =>
        f.status === 'PENDENTE_AMIGO' &&
        f.requestedByClubId !== myClubId &&
        (f.homeClubId === myClubId || f.awayClubId === myClubId)
    ).length;
  }, [room, myClubId]);

  const handleCopyInvite = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!room && preGameEditorOpen && draftWorkingDb) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-slate-100">
        <header className="border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-3 max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <span className="font-display text-2xl font-bold text-white">
              Várzea Manager 27 · Editor de Database (Pré-Jogo)
            </span>
            <span className="text-xs text-sky-400">6 Ligas · 116 Clubes · R$ Anual</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                persistCustomDraft(draftWorkingDb);
                setPreGameEditorOpen(false);
                showToast('Database salva! Clique em "Criar Sala Online com Database Editada" para subir ao Firebase.');
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
            >
              Usar esta Database ao Criar Sala Online
            </button>
            <button
              type="button"
              onClick={() => setPreGameEditorOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
            >
              Voltar ao Lobby
            </button>
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-6 py-6">
          <EditorView
            room={draftWorkingDb}
            isPreGameDraft={true}
            onUpdateClub={(clubId, patch) =>
              mutateDraftDb((d) => {
                editorUpdateClub(d, clubId, patch);
              })
            }
            onUpdatePlayer={(playerId, patch) =>
              mutateDraftDb((d) => {
                editorUpdatePlayer(d, playerId, patch);
              })
            }
            onMovePlayer={(playerId, targetClubId) =>
              mutateDraftDb((d) => {
                editorMovePlayer(d, playerId, targetClubId);
              })
            }
            onCreatePlayer={(data) =>
              mutateDraftDb((d) => {
                editorCreatePlayer(d, data);
              })
            }
            onImportPlayers={(players) =>
              mutateDraftDb((d) => {
                editorImportPlayers(d, players);
              })
            }
            onUpdateLeague={(leagueId, patch) =>
              mutateDraftDb((d) => {
                editorUpdateLeague(d, leagueId, patch);
              })
            }
            onUpdateStaff={(clubId, staffMember) =>
              mutateDraftDb((d) => {
                editorUpdateStaff(d, clubId, staffMember);
              })
            }
            onToggleTransferWindowMode={() =>
              mutateDraftDb((d) => {
                d.transferWindowAlwaysOpen = !d.transferWindowAlwaysOpen;
              })
            }
            onReplaceRoom={(nextRoom) => setDraftWorkingDb(nextRoom)}
            onUseDraftForOnline={() => {
              persistCustomDraft(draftWorkingDb);
              setPreGameEditorOpen(false);
              showToast('Database salva e ativada para a próxima sala online!');
            }}
          />
        </main>
      </div>
    );
  }

  if (!room || room.phase === 'LOBBY') {
    if (room && lobbyEditorOpen) {
      return (
        <div className="min-h-screen bg-[#0f172a] text-slate-100">
          <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <span className="font-display text-2xl font-bold text-white">
                Várzea Manager 27 · Editor
              </span>
              <span className="text-xs text-slate-400">· {room.saveName}</span>
            </div>
            <button
              type="button"
              onClick={() => setLobbyEditorOpen(false)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
            >
              Voltar para Seleção de Clubes
            </button>
          </header>
          <main className="max-w-7xl mx-auto px-6 py-6">
            <EditorView
              room={room}
              onUpdateClub={(clubId, patch) => void sendAction({ type: 'editor:updateClub', clubId, patch })}
              onUpdatePlayer={(playerId, patch) =>
                void sendAction({ type: 'editor:updatePlayer', playerId, patch })
              }
              onMovePlayer={(playerId, targetClubId) =>
                void sendAction({ type: 'editor:movePlayer', playerId, targetClubId })
              }
              onCreatePlayer={(data) => void sendAction({ type: 'editor:createPlayer', ...data })}
              onImportPlayers={(players) =>
                void sendAction({ type: 'editor:importPlayers', players })
              }
              onUpdateLeague={(leagueId, patch) =>
                void sendAction({ type: 'editor:updateLeague', leagueId, patch })
              }
              onUpdateStaff={(clubId, staffMember) =>
                void sendAction({ type: 'editor:updateStaff', clubId, staffMember })
              }
              onToggleTransferWindowMode={() =>
                void sendAction({ type: 'editor:toggleTransferWindowMode' })
              }
              onReplaceRoom={(nextRoom) => {
                setRoom(nextRoom);
                if (roomCode) {
                  void pushRoomSnapshotToFirestore(roomCode, nextRoom, { syncAllPlayers: true });
                }
              }}
            />
          </main>
        </div>
      );
    }

    return (
      <LobbyScreen
        firebaseUser={firebaseUser}
        authReady={authReady}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        room={room}
        saves={saves}
        localCareers={localCareers}
        managerId={managerId}
        managerName={managerName}
        onChangeManagerName={handleNameChange}
        onCreateSave={handleCreateSave}
        onDeleteSave={handleDeleteSave}
        onJoinRoom={handleJoinRoom}
        onImportJsonCareer={handleImportJsonCareer}
        onLoadLocalCareer={handleLoadLocalCareer}
        onSelectClub={(clubId) => void sendAction({ type: 'club:select', clubId })}
        onStartLeague={() => void sendAction({ type: 'league:start' })}
        onOpenEditorFromLobby={room ? () => setLobbyEditorOpen(true) : undefined}
        onOpenPreGameEditor={!room ? openPreGameEditor : undefined}
        hasCustomDb={Boolean(customDraftDb)}
        onClearCustomDb={() => persistCustomDraft(null)}
        creating={creating}
        errorMsg={localError}
      />
    );
  }

  const navItems: Array<{
    id: MainTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    requiresClub?: boolean;
  }> = [
    { id: 'dashboard', label: 'Início (Inbox)', icon: <Inbox className="w-4 h-4" /> },
    { id: 'squad', label: 'Elenco & Base', icon: <Users className="w-4 h-4" />, requiresClub: true },
    { id: 'tactics', label: 'Táticas', icon: <ClipboardList className="w-4 h-4" />, requiresClub: true },
    { id: 'staff', label: 'Comissão Técnica', icon: <Briefcase className="w-4 h-4" />, requiresClub: true },
    {
      id: 'market',
      label: 'Transferências',
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: pendingMarketCount,
      requiresClub: true,
    },
    {
      id: 'league',
      label: 'Calendário / Liga',
      icon: <CalendarDays className="w-4 h-4" />,
      badge: pendingFriendlyCount,
      requiresClub: true,
    },
    {
      id: 'finances',
      label: 'Finanças & Carreira',
      icon: <Wallet className="w-4 h-4" />,
      badge: !myClub ? myManager?.jobOffers.length : undefined,
    },
    { id: 'training', label: 'Treinos & Saúde', icon: <HeartPulse className="w-4 h-4" />, requiresClub: true },
    { id: 'media', label: 'Imprensa & Social', icon: <Newspaper className="w-4 h-4" /> },
    { id: 'live', label: 'Dia de Jogo (3D)', icon: <Radio className="w-4 h-4" /> },
    { id: 'editor', label: 'Editor', icon: <Sliders className="w-4 h-4" /> },
  ];

  const activeHumans = room.managers.filter((m) => m.online);
  const readyHumans = activeHumans.length > 0 ? activeHumans : room.managers;
  const readyCount = readyHumans.filter((m) => m.ready).length;
  const daysLeft = room.daysUntilMatchday ?? 7;

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex flex-col lg:flex-row">
      {/* Fixed Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
        } lg:flex lg:w-64 lg:shrink-0 flex-col bg-[#1e293b] border-r border-slate-800`}
      >
        <div className="p-5 border-b border-slate-700/80 flex items-center justify-between">
          <div className="min-w-0">
            <div className="font-display text-xl font-bold text-white tracking-tight truncate">
              Várzea Manager 27
            </div>
            <div className="text-xs text-sky-400 font-mono-num truncate">
              Sala {room.roomCode} · Online (Firebase)
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* My Club Card */}
        {myClub ? (
          <div className="p-4 border-b border-slate-700/80 space-y-2.5">
            <div className="flex items-center gap-3">
              <ClubCrest
                shortName={myClub.shortName}
                primaryColor={myClub.primaryColor}
                secondaryColor={myClub.secondaryColor}
                crestUrl={myClub.crestUrl}
                name={myClub.name}
              />
              <div className="min-w-0">
                <div className="font-semibold text-sm text-white truncate">{myClub.name}</div>
                <div className="text-xs text-slate-400 truncate">{myLeague?.name}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div>
                <span className="text-slate-400 block">Orçamento</span>
                <span className="font-mono-num font-semibold text-emerald-400">
                  {formatBRL(myClub.budget)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Diretoria</span>
                <span
                  className={`font-mono-num font-semibold ${
                    myClub.boardConfidence >= 60
                      ? 'text-emerald-400'
                      : myClub.boardConfidence >= 30
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {myClub.boardConfidence}%
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 border-b border-slate-700/80 space-y-1.5">
            <div className="text-xs font-semibold text-amber-400">Sem Clube Atual</div>
            <div className="text-[11px] text-slate-400">
              Confira ofertas na aba Finanças &amp; Carreira.
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            if (item.requiresClub && !myClub) return null;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="font-mono-num text-[11px] font-bold text-amber-400">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Managers Presence & Persistence */}
        <div className="p-4 border-t border-slate-700/80 space-y-2.5">
          <div className="text-[11px] font-medium text-slate-400">
            Treinadores ({readyHumans.length})
          </div>
          <div className="space-y-1.5">
            {room.managers.map((m) => {
              const c = m.clubId ? room.clubs[m.clubId] : null;
              return (
                <div key={m.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        m.online ? 'bg-emerald-500' : 'bg-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-slate-200 truncate">{m.name}</span>
                    <span className="text-slate-400">({c ? c.shortName : 'Livre'})</span>
                  </div>
                  {room.phase === 'PREPARACAO' && (
                    <span className={m.ready ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                      {m.ready ? 'Pronto' : 'Aguard.'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleSaveCareer}
              className="py-2 px-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-emerald-400 flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar
            </button>
            <button
              type="button"
              onClick={() => setLoadModalOpen(true)}
              className="py-2 px-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-sky-400 flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Carregar
            </button>
          </div>

          <button
            type="button"
            onClick={handleLeaveRoom}
            className="w-full py-2 px-3 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs text-slate-400 hover:text-white flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair para Lobby
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-slate-800 bg-[#1e293b]/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-700 text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm text-slate-300 truncate">
              <span className="font-semibold text-white">
                {myLeague ? myLeague.name : room.saveName}
              </span>
              <span className="text-slate-600 mx-2">/</span>
              <span className="font-mono-num text-white">{formatDateBR(room.currentDate)}</span>
              <span className="text-slate-600 mx-2">·</span>
              <span className="font-mono-num text-sky-400">
                {daysLeft <= 1 ? 'Jogo Amanhã' : `${daysLeft}d p/ Rodada`}
              </span>
              {myLeague && (
                <>
                  <span className="text-slate-600 mx-2 hidden md:inline">·</span>
                  <span
                    className={`hidden md:inline text-xs ${
                      myLeague.transferWindowOpen ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {myLeague.windowLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="px-3 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : `Código ${room.roomCode}`}
            </button>

            {room.phase === 'PREPARACAO' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={advancingDay}
                  onClick={() => void sendAction({ type: 'round:advanceDay' })}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60 ${
                    myManager?.ready && readyHumans.length > 1
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <FastForward className="w-3.5 h-3.5" />
                  {advancingDay
                    ? 'Avançando...'
                    : readyHumans.length > 1
                      ? `Continuar (${readyCount}/${readyHumans.length} Treinadores Prontos)`
                      : 'Continuar (+1 Dia)'}
                </button>
                {readyHumans.length > 1 && (
                  <button
                    type="button"
                    disabled={advancingDay}
                    onClick={() => void sendAction({ type: 'round:advanceDay', force: true })}
                    title="Avança o calendário mesmo se outro treinador estiver ausente"
                    className="px-3 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-amber-500/40 text-xs font-medium text-amber-300 whitespace-nowrap disabled:opacity-60"
                  >
                    Forçar Avanço (Solo)
                  </button>
                )}
                <button
                  type="button"
                  disabled={advancingDay}
                  onClick={() => void sendAction({ type: 'round:toggleReady' })}
                  className="px-3 py-2 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-sky-400 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  Ir p/ Jogo
                </button>
              </div>
            )}

            {room.phase === 'POS_RODADA' && (
              <button
                type="button"
                disabled={advancingDay}
                onClick={() => void sendAction({ type: 'round:advanceNext' })}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white whitespace-nowrap"
              >
                {advancingDay ? 'Processando...' : 'Continuar (Pós-Jogo) →'}
              </button>
            )}

            {room.phase === 'FIM_TEMPORADA' && (
              <button
                type="button"
                disabled={advancingDay}
                onClick={() => void sendAction({ type: 'round:newSeason' })}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Iniciar Temporada {room.season + 1}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-6 max-w-7xl w-full mx-auto space-y-5">
          {toastMsg && (
            <div className="border border-emerald-500/40 bg-emerald-950/30 text-emerald-200 px-4 py-2.5 rounded-lg text-xs">
              {toastMsg}
            </div>
          )}

          {localError && (
            <div className="border border-rose-500/40 bg-rose-950/30 text-rose-200 px-4 py-3 rounded-lg text-xs flex items-center justify-between">
              <span>{localError}</span>
              <button
                type="button"
                onClick={() => setLocalError(null)}
                className="text-rose-300 hover:text-white ml-4"
              >
                Fechar
              </button>
            </div>
          )}

          {room.isFifaBreak && (
            <div className="border border-violet-500/40 bg-violet-950/30 text-violet-200 px-4 py-2.5 rounded-lg text-xs flex items-center gap-2">
              <Globe className="w-4 h-4 text-violet-400 shrink-0" />
              <span>
                <strong>Data FIFA em Andamento:</strong> {room.fifaBreakLabel || 'Pausa internacional para seleções'}. Aproveite para recuperar condição física, observar jovens da Base ou negociar no mercado.
              </span>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <LeagueDashboard
              room={room}
              myClubId={myClubId}
              onSendChat={(text) => void sendAction({ type: 'chat:send', text })}
              onGoToTab={(tab) => setActiveTab(tab === 'career' ? 'finances' : tab === 'logistics' ? 'league' : tab)}
            />
          )}

          {activeTab === 'squad' && myClub && (
            <SquadView
              room={room}
              club={myClub}
              onToggleRegistration={(playerId) =>
                void sendAction({ type: 'player:toggleRegistration', playerId })
              }
              onToggleSquadTier={(playerId, targetTier) =>
                void sendAction({ type: 'player:toggleSquadTier', playerId, targetTier })
              }
              onToggleTransferList={(playerId, transferListed, askingPrice) =>
                void sendAction({
                  type: 'player:toggleTransferList',
                  playerId,
                  transferListed,
                  askingPrice,
                })
              }
              onRenewContract={(playerId, wage, years) =>
                void sendAction({ type: 'player:renewContract', playerId, wage, years })
              }
            />
          )}

          {activeTab === 'tactics' && myClub && (
            <TacticsView
              room={room}
              club={myClub}
              onUpdateTactics={(patch) => void sendAction({ type: 'tactics:update', ...patch })}
              onToggleRegistration={(playerId) =>
                void sendAction({ type: 'player:toggleRegistration', playerId })
              }
              onToggleTransferList={(playerId, transferListed, askingPrice) =>
                void sendAction({
                  type: 'player:toggleTransferList',
                  playerId,
                  transferListed,
                  askingPrice,
                })
              }
              onRenewContract={(playerId, wage, years) =>
                void sendAction({ type: 'player:renewContract', playerId, wage, years })
              }
            />
          )}

          {activeTab === 'staff' && myClub && (
            <StaffView
              room={room}
              club={myClub}
              manager={myManager}
              onHireStaff={(staffId) => void sendAction({ type: 'staff:hire', staffId })}
              onToggleLoyalStaff={(staffId) => void sendAction({ type: 'staff:toggleLoyal', staffId })}
            />
          )}

          {activeTab === 'market' && myClub && (
            <MarketView
              room={room}
              club={myClub}
              onScoutPlayer={(playerId) => void sendAction({ type: 'market:scout', playerId })}
              onSubmitOffer={(payload) => void sendAction({ type: 'market:offer', ...payload })}
              onRespondClubOffer={(offerId, decision, counterFee) =>
                void sendAction({ type: 'market:respondClub', offerId, decision, counterFee })
              }
              onNegotiatePlayer={(offerId, payload) =>
                void sendAction({ type: 'market:negotiatePlayer', offerId, ...payload })
              }
            />
          )}

          {activeTab === 'league' && myClub && (
            <div className="space-y-6">
              <LeagueDashboard
                room={room}
                myClubId={myClubId}
                onSendChat={(text) => void sendAction({ type: 'chat:send', text })}
                onGoToTab={(tab) => setActiveTab(tab === 'career' ? 'finances' : tab === 'logistics' ? 'league' : tab)}
              />
              <LogisticsFriendliesView
                room={room}
                club={myClub}
                onUpdateLogistics={(logistics) =>
                  void sendAction({ type: 'logistics:update', logistics })
                }
                onScheduleFriendly={(opponentId, venueType, tourLocation) =>
                  void sendAction({ type: 'friendly:schedule', opponentId, venueType, tourLocation })
                }
                onRespondFriendly={(friendlyId, accept) =>
                  void sendAction({ type: 'friendly:respond', friendlyId, accept })
                }
              />
            </div>
          )}

          {activeTab === 'finances' && (
            <FinancesView
              room={room}
              manager={myManager}
              club={myClub}
              onResign={() => void sendAction({ type: 'career:resign' })}
              onAcceptJobOffer={(offerId, bringLoyalStaff) =>
                void sendAction({ type: 'career:acceptJob', offerId, bringLoyalStaff })
              }
              onApplyClub={(clubId, bringLoyalStaff) =>
                void sendAction({ type: 'career:applyClub', clubId, bringLoyalStaff })
              }
            />
          )}

          {activeTab === 'training' && myClub && (
            <TrainingWellnessView
              room={room}
              club={myClub}
              onUpdateTraining={(patch) => void sendAction({ type: 'training:update', ...patch })}
            />
          )}

          {activeTab === 'media' && (
            <MediaSocialView
              room={room}
              managerId={managerId}
              myClubId={myClubId}
              onPostSocial={(text) => void sendAction({ type: 'social:post', text })}
              onLikePost={(postId) => void sendAction({ type: 'social:like', postId })}
              onReplyPost={(postId, text) => void sendAction({ type: 'social:reply', postId, text })}
            />
          )}

          {activeTab === 'live' && (
            <LiveMatchView
              room={room}
              myClubId={myClubId}
              onSetSpeed={(matchId, speed) => void sendAction({ type: 'match:setSpeed', matchId, speed })}
              onTogglePause={(matchId) => void sendAction({ type: 'match:togglePause', matchId })}
              onLiveMentality={(matchId, mentality) =>
                void sendAction({ type: 'match:liveMentality', matchId, mentality })
              }
              onSubstitute={(matchId, outPlayerId, inPlayerId) =>
                void sendAction({ type: 'match:substitute', matchId, outPlayerId, inPlayerId })
              }
              onAdvanceNextRound={() => void sendAction({ type: 'round:advanceNext' })}
            />
          )}

          {activeTab === 'editor' && (
            <EditorView
              room={room}
              onUpdateClub={(clubId, patch) => void sendAction({ type: 'editor:updateClub', clubId, patch })}
              onUpdatePlayer={(playerId, patch) =>
                void sendAction({ type: 'editor:updatePlayer', playerId, patch })
              }
              onMovePlayer={(playerId, targetClubId) =>
                void sendAction({ type: 'editor:movePlayer', playerId, targetClubId })
              }
              onCreatePlayer={(data) => void sendAction({ type: 'editor:createPlayer', ...data })}
              onImportPlayers={(players) =>
                void sendAction({ type: 'editor:importPlayers', players })
              }
              onUpdateLeague={(leagueId, patch) =>
                void sendAction({ type: 'editor:updateLeague', leagueId, patch })
              }
              onUpdateStaff={(clubId, staffMember) =>
                void sendAction({ type: 'editor:updateStaff', clubId, staffMember })
              }
              onToggleTransferWindowMode={() =>
                void sendAction({ type: 'editor:toggleTransferWindowMode' })
              }
              onReplaceRoom={(nextRoom) => {
                setRoom(nextRoom);
                if (roomCode) {
                  void pushRoomSnapshotToFirestore(roomCode, nextRoom, { syncAllPlayers: true });
                }
              }}
            />
          )}
        </main>
      </div>

      {/* Load Career Modal (LocalStorage + JSON Import) */}
      {loadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-slate-700 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">
                Carregar Carreira (LocalStorage / JSON)
              </h3>
              <button
                type="button"
                onClick={() => setLoadModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <input
                ref={fileImportRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportJsonCareer(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileImportRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
              >
                Importar Arquivo .JSON do Computador
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {localCareers.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Nenhum backup salvo ainda no LocalStorage deste navegador.
                </p>
              ) : (
                localCareers.map((lc) => (
                  <div
                    key={lc.key}
                    className="bg-[#0f172a] border border-slate-700 rounded-lg p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{lc.saveName}</div>
                      <div className="text-slate-400">
                        Temp. {lc.season} · {formatDateBR(lc.currentDate)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLoadLocalCareer(lc.key)}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                    >
                      Carregar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
