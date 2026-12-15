import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  ArrowRight,
  Users,
  Sliders,
  Plus,
  Trash2,
  FolderOpen,
  LogIn,
  LogOut,
  Upload,
  Cloud,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LeagueId, RoomState, SaveSummary, SeasonStartPreset } from '../../shared/types';
import { EXPECTATION_LABELS, formatBRL, formatDateBR } from '../lib/format';
import { ClubCrest } from './ClubCrest';

export interface LocalCareerEntry {
  key: string;
  roomCode: string;
  saveName: string;
  season: number;
  currentRound: number;
  currentDate: string;
  savedAt: number;
}

interface LobbyScreenProps {
  firebaseUser: User | null;
  authReady: boolean;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  room: RoomState | null;
  saves: SaveSummary[];
  localCareers: LocalCareerEntry[];
  managerId: string;
  managerName: string;
  onChangeManagerName: (name: string) => void;
  onCreateSave: (saveName: string, seasonStartPreset: SeasonStartPreset) => Promise<void>;
  onDeleteSave: (roomCode: string) => Promise<void>;
  onJoinRoom: (code: string) => void;
  onImportJsonCareer: (file: File) => Promise<void>;
  onLoadLocalCareer: (key: string) => Promise<void>;
  onSelectClub: (clubId: string) => void;
  onStartLeague: () => void;
  onOpenEditorFromLobby?: () => void;
  onOpenPreGameEditor?: () => void;
  hasCustomDb?: boolean;
  onClearCustomDb?: () => void;
  creating: boolean;
  errorMsg: string | null;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  firebaseUser,
  authReady,
  onSignInGoogle,
  onSignOutGoogle,
  room,
  saves,
  localCareers,
  managerId,
  managerName,
  onChangeManagerName,
  onCreateSave,
  onDeleteSave,
  onJoinRoom,
  onImportJsonCareer,
  onLoadLocalCareer,
  onSelectClub,
  onStartLeague,
  onOpenEditorFromLobby,
  onOpenPreGameEditor,
  hasCustomDb,
  onClearCustomDb,
  creating,
  errorMsg,
}) => {
  const [saveName, setSaveName] = useState('Liga Online 2026/27');
  const [seasonStartPreset, setSeasonStartPreset] = useState<SeasonStartPreset>('EUROPA_JUL');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>('BRASILEIRAO_A');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const leagues = useMemo(
    () => (room ? Object.values(room.leagues) : []),
    [room]
  );
  const activeLeague = room
    ? room.leagues[selectedLeagueId] ?? leagues[0]
    : undefined;
  const clubsInLeague = useMemo(
    () =>
      room && activeLeague
        ? Object.values(room.clubs).filter((c) => c.leagueId === activeLeague.id)
        : [],
    [room, activeLeague]
  );

  const handleCopyInvite = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!room) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-slate-100 flex flex-col">
        <header className="border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4 max-w-6xl w-full mx-auto">
          <div className="flex items-center gap-3">
            <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Várzea Manager 27
            </span>
            <span className="text-xs text-emerald-400 font-medium hidden sm:inline">
              Multiplayer Online · Firebase Firestore
            </span>
          </div>

          <div className="flex items-center gap-3">
            {onOpenPreGameEditor && (
              <button
                type="button"
                onClick={onOpenPreGameEditor}
                className="px-3.5 py-1.5 rounded-lg bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-400 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                Editor de Database
              </button>
            )}
            {authReady && firebaseUser ? (
              <>
                <span className="text-slate-300 flex items-center gap-1.5 text-xs">
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                  {firebaseUser.displayName || firebaseUser.email}
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
              </>
            ) : null}
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-8">
          <div className="space-y-2.5">
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Gerencie clubes reais em tempo real com seu amigo.
            </h1>
            <p className="text-slate-400 text-base max-w-3xl leading-relaxed">
              Crie uma liga online com código de 6 caracteres, sincronize elenco, tabela, mercado competitivo e dispute confrontos diretos em 3D de computadores diferentes via Firebase Firestore.
            </p>
          </div>

          {errorMsg && (
            <div className="border border-rose-500/40 bg-rose-950/30 text-rose-200 px-4 py-3 rounded-lg text-sm">
              {errorMsg}
            </div>
          )}

          {!authReady ? (
            <div className="bg-[#1e293b] border border-slate-700 rounded-xl p-8 text-center text-sm text-slate-300">
              Conectando ao Firebase Authentication...
            </div>
          ) : !firebaseUser ? (
            <div className="bg-[#1e293b] border border-slate-700 rounded-xl p-8 max-w-xl space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">
                Conecte sua conta para jogar Online
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                O login com Google autentica sua sessão no Firebase Firestore para salvar suas ligas na nuvem, evitar conflitos de turno e liberar partidas 3D sincronizadas entre dois computadores.
              </p>
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                className="px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white flex items-center gap-2 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                Entrar com Google (Firebase Online)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Create New Online League + Cloud & Local Saves */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-white">
                      Criar Nova Liga Online
                    </h2>
                    <span className="text-xs text-emerald-400 font-medium">
                      116 Clubes · 6 Ligas Completas
                    </span>
                  </div>

                  {hasCustomDb && (
                    <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-emerald-300 font-medium">
                        Database Personalizada Ativa — será sincronizada para você e seu amigo ao criar a sala!
                      </span>
                      {onClearCustomDb && (
                        <button
                          type="button"
                          onClick={onClearCustomDb}
                          className="text-slate-300 hover:text-white underline"
                        >
                          Voltar para Padrão
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">Seu Nome de Técnico</span>
                      <input
                        type="text"
                        value={managerName}
                        onChange={(e) => onChangeManagerName(e.target.value)}
                        placeholder="Ex: Abel, Filipe, Renato..."
                        className="w-full bg-[#0f172a] border border-slate-700 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">Nome da Liga / Save</span>
                      <input
                        type="text"
                        value={saveName}
                        onChange={(e) => setSaveName(e.target.value)}
                        placeholder="Ex: Resenha Cup 26/27"
                        className="w-full bg-[#0f172a] border border-slate-700 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-medium text-slate-300 block">
                      Data de Início da Temporada (Calendário Real 2026/27)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSeasonStartPreset('BRASIL_JAN')}
                        className={`text-left p-3 rounded-lg border transition-colors ${
                          seasonStartPreset === 'BRASIL_JAN'
                            ? 'bg-emerald-950/50 border-emerald-500 text-white'
                            : 'bg-[#0f172a] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="text-xs font-semibold text-white">
                          Pré-Temporada Brasil (31/12/2026)
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                          Brasileirão inicia em janeiro (28/01/2027) e vai até dezembro (06/12/2027).
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSeasonStartPreset('EUROPA_JUL')}
                        className={`text-left p-3 rounded-lg border transition-colors ${
                          seasonStartPreset === 'EUROPA_JUL'
                            ? 'bg-emerald-950/50 border-emerald-500 text-white'
                            : 'bg-[#0f172a] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="text-xs font-semibold text-white">
                          Pré-Temporada Europa (06/07/2026)
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                          LaLiga 15/08 · Premier &amp; Ligue 1 21/08 · Serie A 22/08 · Bundesliga 28/08 → Maio/27.
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={creating || !managerName.trim()}
                      onClick={() => void onCreateSave(saveName, seasonStartPreset)}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm py-3 px-5 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      {creating
                        ? 'Publicando Liga no Firebase...'
                        : hasCustomDb
                          ? 'Criar Sala Online com Database Editada'
                          : 'Criar Nova Liga Online (Gerar Código)'}
                    </button>
                    {onOpenPreGameEditor && (
                      <button
                        type="button"
                        onClick={onOpenPreGameEditor}
                        className="bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-sky-400 font-semibold text-xs py-3 px-4 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Sliders className="w-4 h-4" />
                        Editor &amp; Escudos
                      </button>
                    )}
                  </div>
                </div>

                {/* Cloud Saves */}
                <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-emerald-400" />
                      Suas Ligas na Nuvem ({saves.length})
                    </h2>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void onImportJsonCareer(file);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-sky-400 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Importar Carreira (.json)
                      </button>
                    </div>
                  </div>

                  {saves.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      Nenhuma liga online salva na sua conta ainda. Crie uma liga acima ou entre usando o código do seu amigo.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {saves.map((s) => (
                        <div
                          key={s.roomCode}
                          className="bg-[#0f172a] border border-slate-700 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-white flex items-center gap-2">
                              <span>{s.saveName}</span>
                              <span className="font-mono-num text-xs text-sky-400">
                                · Código {s.roomCode}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Temp. {s.season} ·{' '}
                              {s.currentRound === 0 ? 'Pré-Temporada 26/27' : `Rodada ${s.currentRound}`}
                              {s.managers.length > 0
                                ? ` · ${s.managers
                                    .map((m) => `${m.name}${m.clubName ? ` (${m.clubName})` : ''}`)
                                    .join(', ')}`
                                : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={!managerName.trim()}
                              onClick={() => onJoinRoom(s.roomCode)}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap"
                            >
                              Entrar
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteSave(s.roomCode)}
                              title="Excluir Liga"
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 text-slate-400 hover:text-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {localCareers.length > 0 && (
                    <div className="pt-3 border-t border-slate-700/80 space-y-2">
                      <div className="text-xs font-semibold text-slate-300">
                        Backups no LocalStorage deste navegador ({localCareers.length})
                      </div>
                      <div className="space-y-2">
                        {localCareers.map((lc) => (
                          <div
                            key={lc.key}
                            className="bg-[#0f172a] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-semibold text-white">{lc.saveName}</span>
                              <span className="text-slate-400 ml-2">
                                Temp. {lc.season} · {formatDateBR(lc.currentDate)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void onLoadLocalCareer(lc.key)}
                              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold whitespace-nowrap"
                            >
                              Restaurar Online
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Join Friend League by 6-char Code */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-bold text-white">
                      Entrar em Liga
                    </h2>
                    <p className="text-xs text-slate-400">
                      Cole o Código de Sala de 6 caracteres enviado pelo seu amigo para escolher seu clube e jogar na mesma liga sincronizada.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">Seu Nome de Técnico</span>
                      <input
                        type="text"
                        value={managerName}
                        onChange={(e) => onChangeManagerName(e.target.value)}
                        placeholder="Seu apelido na liga"
                        className="w-full bg-[#0f172a] border border-slate-700 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">Código da Sala (6 caracteres)</span>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="EX: K9P4M2"
                        maxLength={6}
                        className="w-full bg-[#0f172a] border border-slate-700 focus:border-sky-500 rounded-lg px-3.5 py-2.5 text-sm font-mono-num tracking-widest uppercase text-white outline-none transition-colors"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={joinCode.trim().length !== 6 || !managerName.trim()}
                      onClick={() => onJoinRoom(joinCode.trim().toUpperCase())}
                      className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-sm py-3 px-5 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      Entrar em Liga
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="border border-slate-700/80 bg-[#1e293b]/50 rounded-xl p-5 space-y-2 text-xs text-slate-400 leading-relaxed">
                  <div className="font-semibold text-slate-200 text-sm">Como funciona o Multiplayer</div>
                  <p>• <strong className="text-white">Turnos Sincronizados:</strong> O calendário só avança quando todos clicarem em <em>Continuar</em> (ex: 1/2 → 2/2).</p>
                  <p>• <strong className="text-white">Disputa no Mercado:</strong> Ofertas simultâneas pelo mesmo atleta são comparadas no avanço do dia (salário + luvas + valor).</p>
                  <p>• <strong className="text-white">Confronto Direto 3D:</strong> Jogador 1 vs Jogador 2 assistem e comandam táticas e substituições em tempo real na mesma partida.</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  const myManager = room.managers.find((m) => m.id === managerId);
  const myClubId = myManager?.clubId;

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4 max-w-7xl w-full mx-auto">
        <div className="flex items-center gap-4">
          <span className="font-display text-2xl font-bold text-white whitespace-nowrap">
            Várzea Manager 27 · {room.saveName}
          </span>
          <span className="px-2.5 py-1 rounded bg-[#1e293b] border border-sky-500/40 text-xs font-mono-num font-bold text-sky-400 tracking-wider">
            Código: {room.roomCode}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {onOpenEditorFromLobby && (
            <button
              type="button"
              onClick={onOpenEditorFromLobby}
              className="px-3.5 py-2 text-xs font-medium bg-[#1e293b] hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg flex items-center gap-2 whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              Editor
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyInvite}
            className="px-3.5 py-2 text-xs font-medium bg-[#1e293b] hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg flex items-center gap-2 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Código Copiado' : `Copiar Código (${room.roomCode})`}
          </button>
          <button
            type="button"
            disabled={!myClubId}
            onClick={onStartLeague}
            className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            Entrar na Temporada
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-6">
        {errorMsg && (
          <div className="border border-rose-500/40 bg-rose-950/30 text-rose-200 px-4 py-3 rounded-lg text-sm">
            {errorMsg}
          </div>
        )}

        <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Users className="w-4 h-4 text-emerald-400" />
            <span>Treinadores na Sala ({room.managers.length})</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {room.managers.map((m) => {
              const club = m.clubId ? room.clubs[m.clubId] : null;
              return (
                <div key={m.id} className="flex items-center gap-2 text-slate-300">
                  <span
                    className={`w-2 h-2 rounded-full ${m.online ? 'bg-emerald-500' : 'bg-slate-600'}`}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-white">{m.name}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-sky-400">
                    {club ? club.name : 'Escolhendo clube'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-white">
              Escolha seu Clube Disponível
            </h2>
            {activeLeague && (
              <span className="text-xs text-slate-400">
                Pré-Temp. {activeLeague.seasonLabel} (Estreia{' '}
                {formatDateBR(activeLeague.seasonStartDate).slice(0, 5)}) ·{' '}
                {activeLeague.registration.summary} · {activeLeague.windowLabel}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {leagues.map((lg) => {
              const active = lg.id === activeLeague?.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => setSelectedLeagueId(lg.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-[#1e293b] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {lg.name}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {clubsInLeague.map((club) => {
              const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
              const avgOvr =
                clubPlayers.length > 0
                  ? Math.round(
                      clubPlayers.reduce((s, p) => s + p.ovr, 0) / clubPlayers.length
                    )
                  : 75;
              const stars = [...clubPlayers]
                .sort((a, b) => b.ovr - a.ovr)
                .slice(0, 3)
                .map((p) => `${p.name} (${p.ovr})`)
                .join(' · ');

              const takenByOther = Boolean(club.managerId && club.managerId !== managerId);
              const isMine = club.managerId === managerId;

              return (
                <button
                  key={club.id}
                  type="button"
                  disabled={takenByOther}
                  onClick={() => onSelectClub(club.id)}
                  className={`text-left p-4 rounded-xl border transition-colors flex flex-col gap-3 ${
                    isMine
                      ? 'bg-emerald-950/40 border-emerald-500'
                      : takenByOther
                        ? 'bg-[#0f172a] border-slate-800 opacity-60 cursor-not-allowed'
                        : 'bg-[#1e293b] border-slate-700 hover:border-sky-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest
                        shortName={club.shortName}
                        primaryColor={club.primaryColor}
                        secondaryColor={club.secondaryColor}
                        crestUrl={club.crestUrl}
                        name={club.name}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-base text-white truncate">
                          {club.name}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {club.stadiumName} · {EXPECTATION_LABELS[club.expectation]}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-lg font-bold text-emerald-400">
                        {avgOvr}
                      </div>
                      <div className="text-[11px] text-slate-400">OVR</div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400 truncate">{stars}</div>

                  <div className="pt-2 border-t border-slate-700/80 flex items-center justify-between text-xs">
                    <span className="font-mono-num text-slate-300">
                      Verba: {formatBRL(club.budget)}
                    </span>
                    <span className={isMine ? 'text-emerald-400 font-semibold' : takenByOther ? 'text-amber-400' : 'text-sky-400'}>
                      {isMine
                        ? 'Seu Clube'
                        : takenByOther
                          ? `Técnico: ${club.managerName}`
                          : 'Disponível'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
