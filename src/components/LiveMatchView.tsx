import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  ArrowRightLeft,
  Camera,
  Box,
  Map as MapIcon,
  Sun,
  Moon,
  Users,
} from 'lucide-react';
import type { LeagueId, LiveMatchState, Mentality, RoomState } from '../../shared/types';
import { MENTALITY_LABELS, playGoalChime, playWhistleSound } from '../lib/format';
import { ClubCrest } from './ClubCrest';
import {
  Pitch3DCanvas,
  type CameraPreset,
  type LightingMode,
} from './Pitch3DCanvas';
import { Pitch2DCanvas } from './Pitch2DCanvas';

interface LiveMatchViewProps {
  room: RoomState;
  myClubId: string | null;
  onSetSpeed: (matchId: string, speed: 1 | 2 | 4) => void;
  onTogglePause: (matchId: string) => void;
  onLiveMentality: (matchId: string, mentality: Mentality) => void;
  onSubstitute: (matchId: string, outPlayerId: string, inPlayerId: string) => void;
  onAdvanceNextRound: () => void;
}

export const LiveMatchView: React.FC<LiveMatchViewProps> = ({
  room,
  myClubId,
  onSetSpeed,
  onTogglePause,
  onLiveMentality,
  onSubstitute,
  onAdvanceNextRound,
}) => {
  const matches = useMemo(() => Object.values(room.liveMatches), [room.liveMatches]);
  const myClub = myClubId ? room.clubs[myClubId] : null;
  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);
  const [leagueFilter, setLeagueFilter] = useState<'PRIORITY' | 'COPAS' | LeagueId>('PRIORITY');

  const visibleMatches = useMemo(() => {
    if (leagueFilter === 'PRIORITY') {
      const humanOrMyLeague = matches.filter((m) => {
        const hc = room.clubs[m.homeClubId];
        const ac = room.clubs[m.awayClubId];
        return (
          hc?.managerId ||
          ac?.managerId ||
          (myClub && m.leagueId === myClub.leagueId)
        );
      });
      return humanOrMyLeague.length > 0 ? humanOrMyLeague : matches.slice(0, 8);
    }
    if (leagueFilter === 'COPAS') {
      return matches.filter((m) => m.isCup);
    }
    return matches.filter((m) => m.leagueId === leagueFilter);
  }, [matches, leagueFilter, room.clubs, myClub]);

  // Prioritize head-to-head human vs human match, or user's match
  const myDefaultMatch = useMemo(() => {
    const myMatch = matches.find(
      (m) => m.homeClubId === myClubId || m.awayClubId === myClubId
    );
    if (myMatch) return myMatch;
    const h2h = matches.find(
      (m) => room.clubs[m.homeClubId]?.managerId && room.clubs[m.awayClubId]?.managerId
    );
    return h2h ?? visibleMatches[0] ?? matches[0] ?? null;
  }, [matches, visibleMatches, myClubId, room.clubs]);

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    myDefaultMatch?.matchId ?? null
  );
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('TV');
  const [lightingMode, setLightingMode] = useState<LightingMode>('NIGHT');
  const [isReplaying, setIsReplaying] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [subOutId, setSubOutId] = useState('');
  const [subInId, setSubInId] = useState('');

  const activeMatch: LiveMatchState | null =
    (selectedMatchId ? room.liveMatches[selectedMatchId] : null) ?? myDefaultMatch;

  const prevScoreRef = useRef<string>('');
  const prevHalfRef = useRef<string>('');
  useEffect(() => {
    if (!activeMatch) return;
    const scoreKey = `${activeMatch.matchId}:${activeMatch.homeGoals}-${activeMatch.awayGoals}`;
    if (prevScoreRef.current && prevScoreRef.current !== scoreKey) {
      if (prevScoreRef.current.startsWith(activeMatch.matchId)) {
        playGoalChime(soundEnabled);
      }
    }
    prevScoreRef.current = scoreKey;

    const halfKey = `${activeMatch.matchId}:${activeMatch.half}`;
    if (prevHalfRef.current && prevHalfRef.current !== halfKey) {
      playWhistleSound(soundEnabled);
    }
    prevHalfRef.current = halfKey;
  }, [activeMatch, soundEnabled]);

  if (!activeMatch) {
    return (
      <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-10 text-center space-y-2">
        <h2 className="font-display text-2xl font-bold text-white">
          Nenhuma partida ao vivo no momento
        </h2>
        <p className="text-sm text-slate-400">
          Avance os dias no botão <strong>Continuar</strong> no topo da tela até o dia de jogo para iniciar a transmissão 3D sincronizada.
        </p>
      </div>
    );
  }

  const homeClub = room.clubs[activeMatch.homeClubId];
  const awayClub = room.clubs[activeMatch.awayClubId];
  const activeLeague = room.leagues[activeMatch.leagueId];
  const isHeadToHead = Boolean(homeClub?.managerId && awayClub?.managerId);
  const amPlayingThisMatch =
    myClubId === activeMatch.homeClubId || myClubId === activeMatch.awayClubId;
  const myMentality =
    myClubId === activeMatch.homeClubId
      ? activeMatch.homeMentality
      : activeMatch.awayMentality;

  const onPitchPlayers = activeMatch.players.filter(
    (p) => p.clubId === myClubId && !p.hasRed
  );
  const onPitchIds = new Set(activeMatch.players.map((p) => p.id));
  const benchCandidates = myClub
    ? Object.values(room.players).filter(
        (p) =>
          p.clubId === myClub.id &&
          !onPitchIds.has(p.id) &&
          p.suspendedMatches === 0 &&
          p.injuredMatches === 0
      )
    : [];

  const homePoss = activeMatch.stats.homePossession;
  const awayPoss = 100 - homePoss;

  return (
    <div className="space-y-4">
      {/* Simultaneous Matches Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={leagueFilter}
          onChange={(e) => setLeagueFilter(e.target.value as 'PRIORITY' | 'COPAS' | LeagueId)}
          className="bg-[#1e293b] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white outline-none"
        >
          <option value="PRIORITY">Em Foco (Humanos + Sua Liga)</option>
          <option value="COPAS">Copas &amp; Continentais</option>
          {leagues.map((lg) => (
            <option key={lg.id} value={lg.id}>
              {lg.name}
            </option>
          ))}
        </select>

        {visibleMatches.map((m) => {
          const hc = room.clubs[m.homeClubId];
          const ac = room.clubs[m.awayClubId];
          const isSelected = m.matchId === activeMatch.matchId;
          const isMy = m.homeClubId === myClubId || m.awayClubId === myClubId;
          const isH2H = Boolean(hc?.managerId && ac?.managerId);
          return (
            <button
              key={m.matchId}
              type="button"
              onClick={() => setSelectedMatchId(m.matchId)}
              className={`px-3 py-2 rounded-lg border text-xs font-mono-num flex items-center gap-2 transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-emerald-950/60 border-emerald-500 text-white'
                  : 'bg-[#1e293b] border-slate-700/80 text-slate-300 hover:border-slate-500'
              }`}
            >
              {isH2H && <Users className="w-3 h-3 text-sky-400" />}
              <span className={isMy ? 'text-emerald-400 font-bold' : ''}>
                {hc.shortName} {m.homeGoals}-{m.awayGoals} {ac.shortName}
              </span>
              <span className="text-slate-400">
                {m.half === 'FT' ? 'FIM' : m.half === 'HT' ? 'INT' : `${Math.floor(m.minute)}'`}
              </span>
            </button>
          );
        })}

        {room.phase === 'POS_RODADA' && (
          <button
            type="button"
            onClick={onAdvanceNextRound}
            className="ml-auto px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
          >
            {room.currentRound === 0
              ? 'Avançar Semana (Pré-Temporada) →'
              : `Avançar para Semana ${room.currentRound + 1} →`}
          </button>
        )}
      </div>

      {/* TV Broadcast Top Scoreboard + Live Possession Bar */}
      <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {activeMatch.isFriendly ? (
                <span className="text-sky-400 font-medium">
                  Amistoso{activeMatch.tourLocation ? ` · ${activeMatch.tourLocation}` : ' · Pré-Temporada 26/27'}
                </span>
              ) : activeMatch.isCup ? (
                <span className="text-amber-400 font-semibold">
                  {activeMatch.cupName} · {activeMatch.cupStage}
                </span>
              ) : (
                activeLeague && (
                  <span className="text-slate-400">
                    {activeLeague.name} · Rodada {activeMatch.round}
                  </span>
                )
              )}
              {isHeadToHead && (
                <span className="text-sky-400 font-semibold">
                  · Confronto Direto Online ({homeClub.managerName} vs {awayClub.managerName})
                </span>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                <ClubCrest
                  shortName={homeClub.shortName}
                  primaryColor={homeClub.primaryColor}
                  secondaryColor={homeClub.secondaryColor}
                  crestUrl={homeClub.crestUrl}
                  name={homeClub.name}
                />
                <div>
                  <span className="font-display text-xl font-bold text-white block leading-tight">
                    {homeClub.name}
                  </span>
                  {homeClub.managerId && (
                    <span className="text-[11px] text-emerald-400">{homeClub.managerName}</span>
                  )}
                </div>
              </div>

              <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-4 py-1.5 text-center min-w-[120px]">
                <div className="font-mono-num text-2xl font-bold text-white leading-tight">
                  {activeMatch.homeGoals} - {activeMatch.awayGoals}
                </div>
                <div className="font-mono-num text-[11px] text-emerald-400">
                  {activeMatch.half === 'FT'
                    ? 'Encerrado'
                    : activeMatch.half === 'HT'
                      ? 'Intervalo'
                      : `${Math.floor(activeMatch.minute)}' · ${activeMatch.half}ºT`}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <span className="font-display text-xl font-bold text-white block leading-tight">
                    {awayClub.name}
                  </span>
                  {awayClub.managerId && (
                    <span className="text-[11px] text-sky-400">{awayClub.managerName}</span>
                  )}
                </div>
                <ClubCrest
                  shortName={awayClub.shortName}
                  primaryColor={awayClub.primaryColor}
                  secondaryColor={awayClub.secondaryColor}
                  crestUrl={awayClub.crestUrl}
                  name={awayClub.name}
                />
              </div>
            </div>
          </div>

          {/* Playback, Lighting, 3D/2D & Camera Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 bg-[#0f172a] border border-slate-700 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('3D')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                  viewMode === '3D' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2D')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                  viewMode === '2D' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                2D
              </button>
            </div>

            {viewMode === '3D' && (
              <>
                <div className="flex items-center p-0.5 bg-[#0f172a] border border-slate-700 rounded-lg">
                  {(['TV', 'TOP', 'GOAL'] as CameraPreset[]).map((cam) => (
                    <button
                      key={cam}
                      type="button"
                      onClick={() => setCameraPreset(cam)}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                        cameraPreset === cam
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Camera className="w-3 h-3" />
                      {cam === 'TV' ? 'Câmera TV' : cam === 'TOP' ? 'Visão Tática' : 'Atrás do Gol'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setLightingMode((m) => (m === 'NIGHT' ? 'DAY' : 'NIGHT'))}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-slate-700 text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap"
                >
                  {lightingMode === 'NIGHT' ? (
                    <>
                      <Moon className="w-3.5 h-3.5 text-sky-400" />
                      Noturno
                    </>
                  ) : (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      Diurno
                    </>
                  )}
                </button>
              </>
            )}

            <div className="flex items-center p-0.5 bg-[#0f172a] border border-slate-700 rounded-lg">
              {([1, 2, 4] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onSetSpeed(activeMatch.matchId, sp)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono-num font-semibold ${
                    activeMatch.speed === sp
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>

            {activeMatch.half !== 'FT' && (
              <button
                type="button"
                onClick={() => onTogglePause(activeMatch.matchId)}
                className="px-3 py-1.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                {activeMatch.half === 'HT' ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                    Iniciar 2º Tempo
                  </>
                ) : activeMatch.paused ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                    Retomar
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-amber-400" />
                    Pausar
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Silenciar apito/gols' : 'Ativar som'}
              className="p-2 rounded-lg bg-[#0f172a] border border-slate-700 text-slate-300 hover:text-white"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* TV Possession & Shots Progress Strip */}
        <div className="pt-2 border-t border-slate-700/60 flex items-center gap-4 text-[11px]">
          <span className="font-mono-num text-emerald-400 font-semibold whitespace-nowrap">
            Posse {homePoss}% · {activeMatch.stats.homeShots} fin.
          </span>
          <div className="flex-1 h-2 bg-[#0f172a] rounded-full overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${homePoss}%` }}
            />
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${awayPoss}%` }}
            />
          </div>
          <span className="font-mono-num text-sky-400 font-semibold whitespace-nowrap">
            {activeMatch.stats.awayShots} fin. · Posse {awayPoss}%
          </span>
        </div>
      </div>

      {/* Main Match Viewport + Tactical Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-[#091017] border border-slate-700/80 rounded-xl overflow-hidden aspect-[16/10] relative">
          {viewMode === '3D' ? (
            <Pitch3DCanvas
              match={activeMatch}
              homeClub={homeClub}
              awayClub={awayClub}
              cameraPreset={cameraPreset}
              lightingMode={lightingMode}
              onReplayStateChange={setIsReplaying}
            />
          ) : (
            <Pitch2DCanvas
              match={activeMatch}
              homeClub={homeClub}
              awayClub={awayClub}
            />
          )}

          {isReplaying && viewMode === '3D' && (
            <div className="absolute top-3 right-3 px-3 py-1.5 rounded-md bg-rose-600 text-white text-xs font-mono-num font-bold tracking-wider">
              REPLAY DO GOL · 0.5x
            </div>
          )}
        </div>

        <div className="xl:col-span-4 space-y-4">
          {amPlayingThisMatch && activeMatch.half !== 'FT' && (
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-white">
                Comando à Beira do Campo
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MENTALITY_LABELS) as Mentality[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onLiveMentality(activeMatch.matchId, m)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                      myMentality === m
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#0f172a] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {MENTALITY_LABELS[m]}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Substituição Rápida</span>
                  <span className="font-mono-num">
                    {myClubId === activeMatch.homeClubId
                      ? activeMatch.homeSubsUsed
                      : activeMatch.awaySubsUsed}
                    /5 usadas
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={subOutId}
                    onChange={(e) => setSubOutId(e.target.value)}
                    className="bg-[#0f172a] border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="">Sai (Em campo)...</option>
                    {onPitchPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({Math.round(p.stamina)}%)
                      </option>
                    ))}
                  </select>
                  <select
                    value={subInId}
                    onChange={(e) => setSubInId(e.target.value)}
                    className="bg-[#0f172a] border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white"
                  >
                    <option value="">Entra (Banco)...</option>
                    {benchCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position} · {p.ovr})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!subOutId || !subInId}
                  onClick={() => {
                    onSubstitute(activeMatch.matchId, subOutId, subInId);
                    setSubOutId('');
                    setSubInId('');
                  }}
                  className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-white flex items-center justify-center gap-1.5"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Confirmar Substituição
                </button>
              </div>
            </div>
          )}

          <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-semibold text-white">Estatísticas da Partida</div>
            {[
              ['Posse de Bola', `${activeMatch.stats.homePossession}%`, `${100 - activeMatch.stats.homePossession}%`],
              ['Finalizações', activeMatch.stats.homeShots, activeMatch.stats.awayShots],
              ['No Gol', activeMatch.stats.homeShotsOnTarget, activeMatch.stats.awayShotsOnTarget],
              ['Gols Esperados (xG)', activeMatch.stats.homeXG.toFixed(2), activeMatch.stats.awayXG.toFixed(2)],
              ['Escanteios', activeMatch.stats.homeCorners, activeMatch.stats.awayCorners],
              ['Faltas', activeMatch.stats.homeFouls, activeMatch.stats.awayFouls],
            ].map(([label, hVal, aVal]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between text-xs border-b border-slate-700/60 pb-1.5 last:border-none"
              >
                <span className="font-mono-num font-semibold text-white w-14">{hVal}</span>
                <span className="text-slate-400 text-center flex-1">{label}</span>
                <span className="font-mono-num font-semibold text-white w-14 text-right">{aVal}</span>
              </div>
            ))}
          </div>

          <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-semibold text-white">Narração Minuto a Minuto</div>
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {activeMatch.events.map((ev) => (
                <div
                  key={ev.id}
                  className={`text-xs leading-relaxed border-b border-slate-700/60 pb-1.5 last:border-none ${
                    ev.type === 'GOL'
                      ? 'text-emerald-300 font-semibold'
                      : ev.type === 'VERMELHO'
                        ? 'text-rose-400 font-medium'
                        : ev.type === 'AMARELO'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                  }`}
                >
                  <span className="font-mono-num text-slate-400 mr-1.5">{ev.minute}'</span>
                  {ev.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
