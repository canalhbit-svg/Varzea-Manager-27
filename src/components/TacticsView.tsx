import React, { useMemo, useState } from 'react';
import { RefreshCw, ArrowLeftRight, DollarSign, FileSignature, ClipboardCheck } from 'lucide-react';
import type {
  AttackFocus,
  Club,
  DefensiveLine,
  Formation,
  Mentality,
  PassingStyle,
  Player,
  PlayerRole,
  Pressing,
  RoomState,
  TacticalInstructions,
  TacticalTempo,
  TacticalWidth,
  TacklingStyle,
  TrainingFocus,
} from '../../shared/types';
import { computeRegistrationStats, FORMATION_SLOTS } from '../../shared/types';
import {
  ATTACK_FOCUS_LABELS,
  formatBRL,
  formatMonthlyApprox,
  formatWage,
  getOvrColor,
  getStaminaBarColor,
  LINE_LABELS,
  MENTALITY_LABELS,
  PASSING_LABELS,
  PLAYER_ROLE_LABELS,
  PRESSING_LABELS,
  TACKLING_LABELS,
  TEMPO_LABELS,
  TRAINING_LABELS,
  WIDTH_LABELS,
} from '../lib/format';

interface TacticsViewProps {
  room: RoomState;
  club: Club;
  onUpdateTactics: (patch: {
    formation?: Formation;
    mentality?: Mentality;
    passing?: PassingStyle;
    pressing?: Pressing;
    training?: TrainingFocus;
    tactics?: Partial<TacticalInstructions>;
    lineupIds?: string[];
    benchIds?: string[];
    captainId?: string;
    penaltyTakerId?: string;
  }) => void;
  onToggleRegistration: (playerId: string) => void;
  onToggleTransferList: (playerId: string, listed: boolean, askingPrice: number) => void;
  onRenewContract: (playerId: string, wage: number, years: number) => void;
}

export const TacticsView: React.FC<TacticsViewProps> = ({
  room,
  club,
  onUpdateTactics,
  onToggleRegistration,
  onToggleTransferList,
  onRenewContract,
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<Player | null>(null);
  const [renewWage, setRenewWage] = useState(0);
  const [renewYears, setRenewYears] = useState(3);
  const [regWarning, setRegWarning] = useState<string | null>(null);
  const [tacticSubTab, setTacticSubTab] = useState<'BASE' | 'POSSE' | 'DEFESA' | 'FUNCOES'>('BASE');

  const league = room.leagues[club.leagueId];

  const squad = useMemo(() => {
    return Object.values(room.players)
      .filter((p) => p.clubId === club.id)
      .sort((a, b) => b.ovr - a.ovr);
  }, [room.players, club.id]);

  const regStats = useMemo(() => {
    if (!league) return null;
    return computeRegistrationStats(league.registration, squad, club.registeredPlayerIds);
  }, [league, squad, club.registeredPlayerIds]);

  const isPlayerEligible = (p: Player): boolean => {
    if (!league) return true;
    const isExempt = league.registration.u21Exempt && p.age <= 21;
    return isExempt || club.registeredPlayerIds.includes(p.id);
  };

  const slots = FORMATION_SLOTS[club.formation];
  const starters = club.lineupIds.map((id) => room.players[id]).filter(Boolean);
  const bench = club.benchIds.map((id) => room.players[id]).filter(Boolean);
  const reserves = squad.filter(
    (p) =>
      (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL' &&
      !club.lineupIds.includes(p.id) &&
      !club.benchIds.includes(p.id)
  );

  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);

  const swapPlayersById = (idA: string, idB: string) => {
    setRegWarning(null);
    if (!idA || !idB || idA === idB) {
      setSelectedPlayerId(null);
      return;
    }

    const pA = room.players[idA];
    const pB = room.players[idB];
    if (!pA || !pB) return;

    const newLineup = [...club.lineupIds];
    const newBench = [...club.benchIds];

    const aLineup = newLineup.indexOf(idA);
    const bLineup = newLineup.indexOf(idB);
    const aBench = newBench.indexOf(idA);
    const bBench = newBench.indexOf(idB);

    if (aLineup !== -1 && !isPlayerEligible(pB)) {
      setRegWarning(`${pB.name} não está inscrito na ${league?.name}. Inscreva o atleta na tabela abaixo antes de escalá-lo.`);
      setSelectedPlayerId(null);
      return;
    }
    if (bLineup !== -1 && !isPlayerEligible(pA)) {
      setRegWarning(`${pA.name} não está inscrito na ${league?.name}. Inscreva o atleta na tabela abaixo antes de escalá-lo.`);
      setSelectedPlayerId(null);
      return;
    }

    if (aLineup !== -1 && bLineup !== -1) {
      [newLineup[aLineup], newLineup[bLineup]] = [newLineup[bLineup], newLineup[aLineup]];
    } else if (aLineup !== -1 && bBench !== -1) {
      [newLineup[aLineup], newBench[bBench]] = [newBench[bBench], newLineup[aLineup]];
    } else if (bLineup !== -1 && aBench !== -1) {
      [newLineup[bLineup], newBench[aBench]] = [newBench[aBench], newLineup[bLineup]];
    } else if (aLineup !== -1 && bLineup === -1 && bBench === -1) {
      newLineup[aLineup] = idB;
    } else if (bLineup !== -1 && aLineup === -1 && aBench === -1) {
      newLineup[bLineup] = idA;
    } else if (aBench !== -1 && bBench === -1 && bLineup === -1) {
      newBench[aBench] = idB;
    } else if (bBench !== -1 && aBench === -1 && aLineup === -1) {
      newBench[bBench] = idA;
    }

    onUpdateTactics({ lineupIds: newLineup, benchIds: newBench });
    setSelectedPlayerId(null);
  };

  const handlePlayerClick = (playerId: string) => {
    setRegWarning(null);
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
      return;
    }
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
      return;
    }
    swapPlayersById(selectedPlayerId, playerId);
  };

  const handleAutoPick = () => {
    setRegWarning(null);
    const available = squad
      .filter((p) => p.suspendedMatches === 0 && p.injuredMatches === 0 && isPlayerEligible(p))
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
    const nextBench = squad
      .filter((p) => !chosen.includes(p.id) && isPlayerEligible(p))
      .slice(0, 7)
      .map((p) => p.id);
    onUpdateTactics({ lineupIds: chosen, benchIds: nextBench });
    setSelectedPlayerId(null);
  };

  return (
    <div className="space-y-6">
      {/* League Registration Rules Bar */}
      {league && regStats && (
        <div className="bg-[#131C26] border border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <ClipboardCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Inscrição — <strong className="text-white">{league.name}</strong> ({league.registration.summary})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
            <span className={regStats.withinMaxRegistered ? 'text-emerald-400' : 'text-rose-400'}>
              Inscritos: {regStats.registeredCount}/{league.registration.maxRegistered}
            </span>
            <span className="text-slate-600">·</span>
            <span className={regStats.withinMaxForeigners ? 'text-slate-200' : 'text-rose-400'}>
              Estrangeiros ({league.registration.domesticNationality}): {regStats.foreignerCount}/{league.registration.maxForeigners}
            </span>
            {league.registration.u21Exempt && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-sky-400">Sub-21 isentos: {regStats.exemptCount}</span>
              </>
            )}
          </div>
        </div>
      )}

      {regWarning && (
        <div className="bg-amber-950/30 border border-amber-500/40 rounded-lg px-4 py-2.5 text-xs text-amber-200">
          {regWarning}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Tactical Pitch */}
        <div className="xl:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Prancheta Tática ({club.formation})
              </h2>
              <p className="text-xs text-slate-400">
                {selectedPlayerId
                  ? `Selecione outro jogador para trocar de posição com ${room.players[selectedPlayerId]?.name}`
                  : 'Arraste ou clique em dois jogadores (campo, banco ou reservas) para trocar.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleAutoPick}
              className="px-3 py-1.5 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Auto-Escalar Inscritos
            </button>
          </div>

          <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-emerald-900/60 bg-gradient-to-b from-[#0E3A24] via-[#11452B] to-[#0E3A24] select-none">
            <svg
              viewBox="0 0 100 62"
              className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
              preserveAspectRatio="none"
            >
              <rect x="2" y="2" width="96" height="58" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <line x1="50" y1="2" x2="50" y2="60" stroke="#FFFFFF" strokeWidth="0.4" />
              <circle cx="50" cy="31" r="8" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <rect x="2" y="14" width="14" height="34" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
              <rect x="84" y="14" width="14" height="34" fill="none" stroke="#FFFFFF" strokeWidth="0.4" />
            </svg>

            {slots.map((slot, idx) => {
              const p = starters[idx];
              if (!p) return null;
              const isSelected = selectedPlayerId === p.id;
              const outOfPos = p.position !== slot.pos;

              return (
                <button
                  key={`${slot.pos}-${idx}`}
                  type="button"
                  draggable
                  onDragStart={() => setDraggedPlayerId(p.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedPlayerId) swapPlayersById(draggedPlayerId, p.id);
                    setDraggedPlayerId(null);
                  }}
                  onClick={() => handlePlayerClick(p.id)}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 group transition-transform cursor-grab active:cursor-grabbing ${
                    isSelected ? 'scale-110 z-20' : 'hover:scale-105 z-10'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-mono-num text-xs font-bold border-2 shadow-md ${
                      isSelected
                        ? 'ring-2 ring-amber-400 border-amber-300'
                        : outOfPos
                          ? 'border-amber-400/80'
                          : 'border-white/80'
                    }`}
                    style={{
                      backgroundColor: club.primaryColor,
                      color:
                        club.primaryColor.toLowerCase() === '#f8fafc' ||
                        club.primaryColor.toLowerCase() === '#ffffff'
                          ? '#0F172A'
                          : '#FFFFFF',
                    }}
                  >
                    {p.ovr}
                  </div>
                  <div className="bg-[#0B1117]/90 px-1.5 py-0.5 rounded text-[10px] font-medium text-white whitespace-nowrap max-w-[90px] truncate">
                    {p.name.split(' ').slice(-1)[0]}
                  </div>
                  <div className="w-8 h-1 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${getStaminaBarColor(p.stamina)}`}
                      style={{ width: `${p.stamina}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-400">Banco de Reservas (até 7)</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {bench.map((p) => {
                const isSelected = selectedPlayerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    draggable
                    onDragStart={() => setDraggedPlayerId(p.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedPlayerId) swapPlayersById(draggedPlayerId, p.id);
                      setDraggedPlayerId(null);
                    }}
                    onClick={() => handlePlayerClick(p.id)}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'bg-amber-950/40 border-amber-400'
                        : 'bg-[#0B1117] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-mono-num">{p.position}</span>
                      <span className={`font-mono-num font-bold ${getOvrColor(p.ovr)}`}>
                        {p.ovr}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-white truncate mt-0.5">
                      {p.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tactical Controls (FM Style) */}
        <div className="xl:col-span-5 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-white">Modelo Tático</h2>
            <div className="flex items-center p-0.5 bg-[#0B1117] border border-slate-800 rounded-lg text-[11px]">
              {(
                [
                  ['BASE', 'Base'],
                  ['POSSE', 'Com Bola'],
                  ['DEFESA', 'Sem Bola'],
                  ['FUNCOES', 'Funções'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTacticSubTab(key)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    tacticSubTab === key
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {tacticSubTab === 'BASE' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">Formação</span>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(FORMATION_SLOTS) as Formation[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onUpdateTactics({ formation: f })}
                      className={`py-2 px-3 rounded-lg text-xs font-mono-num font-semibold border transition-colors ${
                        club.formation === f
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">Mentalidade</span>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(MENTALITY_LABELS) as Mentality[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onUpdateTactics({ mentality: m })}
                      className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                        club.mentality === m
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {MENTALITY_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Ritmo de Jogo</span>
                  <select
                    value={club.tactics?.tempo ?? 'PADRAO'}
                    onChange={(e) =>
                      onUpdateTactics({ tactics: { tempo: e.target.value as TacticalTempo } })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(TEMPO_LABELS) as TacticalTempo[]).map((k) => (
                      <option key={k} value={k}>
                        {TEMPO_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Linha Defensiva</span>
                  <select
                    value={club.tactics?.defensiveLine ?? 'MEDIA'}
                    onChange={(e) =>
                      onUpdateTactics({
                        tactics: { defensiveLine: e.target.value as DefensiveLine },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(LINE_LABELS) as DefensiveLine[]).map((k) => (
                      <option key={k} value={k}>
                        {LINE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Treino da Semana (ver detalhes em Treinos &amp; Saúde)
                </span>
                <select
                  value={club.training}
                  onChange={(e) => onUpdateTactics({ training: e.target.value as TrainingFocus })}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                >
                  {(Object.keys(TRAINING_LABELS) as TrainingFocus[]).map((k) => (
                    <option key={k} value={k}>
                      {TRAINING_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {tacticSubTab === 'POSSE' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Estilo de Passe</span>
                  <select
                    value={club.passing}
                    onChange={(e) => onUpdateTactics({ passing: e.target.value as PassingStyle })}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(PASSING_LABELS) as PassingStyle[]).map((k) => (
                      <option key={k} value={k}>
                        {PASSING_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Ritmo / Tempo</span>
                  <select
                    value={club.tactics?.tempo ?? 'PADRAO'}
                    onChange={(e) =>
                      onUpdateTactics({ tactics: { tempo: e.target.value as TacticalTempo } })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(TEMPO_LABELS) as TacticalTempo[]).map((k) => (
                      <option key={k} value={k}>
                        {TEMPO_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Amplitude Ofensiva</span>
                  <select
                    value={club.tactics?.width ?? 'EQUILIBRADA'}
                    onChange={(e) =>
                      onUpdateTactics({ tactics: { width: e.target.value as TacticalWidth } })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(WIDTH_LABELS) as TacticalWidth[]).map((k) => (
                      <option key={k} value={k}>
                        {WIDTH_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Foco de Ataque</span>
                  <select
                    value={club.tactics?.attackFocus ?? 'EQUILIBRADO'}
                    onChange={(e) =>
                      onUpdateTactics({ tactics: { attackFocus: e.target.value as AttackFocus } })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(ATTACK_FOCUS_LABELS) as AttackFocus[]).map((k) => (
                      <option key={k} value={k}>
                        {ATTACK_FOCUS_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateTactics({
                    tactics: { counterAttack: !(club.tactics?.counterAttack ?? true) },
                  })
                }
                className={`w-full p-3 rounded-lg border text-left transition-colors ${
                  club.tactics?.counterAttack
                    ? 'bg-emerald-600/20 border-emerald-500 text-white'
                    : 'bg-[#0B1117] border-slate-800 text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">
                  Transição Ofensiva: Contra-Ataque Rápido{' '}
                  {club.tactics?.counterAttack ? '(Ativo)' : '(Desligado)'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Acelera passes verticais logo após recuperar a posse.
                </div>
              </button>
            </div>
          )}

          {tacticSubTab === 'DEFESA' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Intensidade de Pressão</span>
                  <select
                    value={club.pressing}
                    onChange={(e) => onUpdateTactics({ pressing: e.target.value as Pressing })}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(PRESSING_LABELS) as Pressing[]).map((k) => (
                      <option key={k} value={k}>
                        {PRESSING_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Altura da Linha Defensiva</span>
                  <select
                    value={club.tactics?.defensiveLine ?? 'MEDIA'}
                    onChange={(e) =>
                      onUpdateTactics({
                        tactics: { defensiveLine: e.target.value as DefensiveLine },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  >
                    {(Object.keys(LINE_LABELS) as DefensiveLine[]).map((k) => (
                      <option key={k} value={k}>
                        {LINE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Agressividade no Desarme</span>
                <select
                  value={club.tactics?.tackling ?? 'PADRAO'}
                  onChange={(e) =>
                    onUpdateTactics({ tactics: { tackling: e.target.value as TacklingStyle } })
                  }
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                >
                  {(Object.keys(TACKLING_LABELS) as TacklingStyle[]).map((k) => (
                    <option key={k} value={k}>
                      {TACKLING_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() =>
                  onUpdateTactics({
                    tactics: { counterPress: !(club.tactics?.counterPress ?? false) },
                  })
                }
                className={`w-full p-3 rounded-lg border text-left transition-colors ${
                  club.tactics?.counterPress
                    ? 'bg-emerald-600/20 border-emerald-500 text-white'
                    : 'bg-[#0B1117] border-slate-800 text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">
                  Pressionar Após Perda (Gegenpressing){' '}
                  {club.tactics?.counterPress ? '(Ativo)' : '(Desligado)'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Aumenta o raio de roubada de bola imediata, com maior desgaste físico.
                </div>
              </button>
            </div>
          )}

          {tacticSubTab === 'FUNCOES' && (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              <div className="text-[11px] text-slate-400">
                Defina a função tática de cada um dos 11 titulares em campo:
              </div>
              {starters.map((p, idx) => {
                const slot = slots[idx];
                const currentRole =
                  club.tactics?.playerRoles?.[p.id] ??
                  (p.position === 'GOL'
                    ? 'GOLEIRO'
                    : p.position === 'ZAG'
                      ? 'ZAGUEIRO'
                      : p.position === 'LAT'
                        ? 'ALA_OFENSIVO'
                        : p.position === 'VOL'
                          ? 'PRIMEIRO_VOLANTE'
                          : p.position === 'MEI'
                            ? 'ARMADOR'
                            : 'ATACANTE_FIXO');
                return (
                  <div
                    key={p.id}
                    className="bg-[#0B1117] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-500">
                        Vaga {slot?.pos ?? p.position} · OVR {p.ovr}
                      </div>
                    </div>
                    <select
                      value={currentRole}
                      onChange={(e) =>
                        onUpdateTactics({
                          tactics: {
                            playerRoles: { [p.id]: e.target.value as PlayerRole },
                          },
                        })
                      }
                      className="bg-[#131C26] border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white outline-none max-w-[175px]"
                    >
                      {(Object.keys(PLAYER_ROLE_LABELS) as PlayerRole[]).map((role) => (
                        <option key={role} value={role}>
                          {PLAYER_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {reserves.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-xs font-medium text-slate-400">Não Relacionados</div>
              <div className="flex flex-wrap gap-2">
                {reserves.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    draggable
                    onDragStart={() => setDraggedPlayerId(p.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedPlayerId) swapPlayersById(draggedPlayerId, p.id);
                      setDraggedPlayerId(null);
                    }}
                    onClick={() => handlePlayerClick(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-grab active:cursor-grabbing ${
                      selectedPlayerId === p.id
                        ? 'bg-amber-950/40 border-amber-400 text-white'
                        : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {p.position} · {p.name} ({p.ovr})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full Squad Table with Registration */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-white">
            Elenco Completo ({squad.length} jogadores)
          </h3>
          <span className="text-xs text-slate-400">
            {(() => {
              const annualTotal = squad.reduce((s, p) => s + p.wage, 0);
              return `Folha Anual: ${formatWage(annualTotal)} (~${formatMonthlyApprox(annualTotal)})`;
            })()}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pl-5 pr-2 text-left font-medium">Pos</th>
                <th className="py-2.5 px-2 text-left font-medium">Jogador</th>
                <th className="py-2.5 px-2 text-left font-medium">Inscrição</th>
                <th className="py-2.5 px-2 text-right font-medium">Idade</th>
                <th className="py-2.5 px-2 text-right font-medium">OVR</th>
                <th className="py-2.5 px-2 text-right font-medium">POT</th>
                <th className="py-2.5 px-2 text-right font-medium">Físico</th>
                <th className="py-2.5 px-2 text-right font-medium">Gols</th>
                <th className="py-2.5 px-2 text-right font-medium">Valor</th>
                <th className="py-2.5 px-2 text-right font-medium">Salário</th>
                <th className="py-2.5 pl-2 pr-5 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {squad.map((p) => {
                const isStarter = club.lineupIds.includes(p.id);
                const isReg = club.registeredPlayerIds.includes(p.id);
                const isU21Exempt = Boolean(league?.registration.u21Exempt && p.age <= 21);
                const isForeign = Boolean(
                  league &&
                    p.nationality.toLowerCase() !==
                      league.registration.domesticNationality.toLowerCase()
                );

                return (
                  <tr key={p.id} className="h-11 hover:bg-slate-800/30 transition-colors">
                    <td className="pl-5 pr-2 font-mono-num text-xs text-slate-400">
                      {p.position}
                    </td>
                    <td className="px-2">
                      <button
                        type="button"
                        onClick={() => handlePlayerClick(p.id)}
                        className="text-left group flex items-center gap-2"
                      >
                        <span className="font-medium text-white group-hover:text-emerald-400 transition-colors">
                          {p.name}
                        </span>
                        <span className="text-xs text-slate-500">
                          {isForeign ? `· ${p.nationality}` : ''}
                          {isStarter ? ' · Titular' : ''}
                          {p.transferListed ? ' · À venda' : ''}
                        </span>
                      </button>
                    </td>
                    <td className="px-2">
                      {isU21Exempt ? (
                        <span className="text-xs text-sky-400 font-medium">Isento Sub-21</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleRegistration(p.id)}
                          className={`text-xs font-medium ${
                            isReg
                              ? 'text-emerald-400 hover:text-emerald-300'
                              : 'text-rose-400 hover:text-rose-300'
                          }`}
                        >
                          {isReg ? 'Inscrito' : 'Não inscrito'}
                        </button>
                      )}
                    </td>
                    <td className="px-2 text-right font-mono-num text-slate-300">{p.age}</td>
                    <td className={`px-2 text-right font-mono-num font-bold ${getOvrColor(p.ovr)}`}>
                      {p.ovr}
                    </td>
                    <td className="px-2 text-right font-mono-num text-slate-400">{p.pot}</td>
                    <td className="px-2 text-right font-mono-num text-slate-300">{p.stamina}%</td>
                    <td className="px-2 text-right font-mono-num text-slate-300">
                      {p.seasonStats.goals}
                    </td>
                    <td className="px-2 text-right font-mono-num text-slate-300">
                      {formatBRL(p.marketValue)}
                    </td>
                    <td className="px-2 text-right font-mono-num text-slate-400">
                      {formatWage(p.wage)}
                    </td>
                    <td className="pl-2 pr-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePlayerClick(p.id)}
                          title="Trocar na escalação"
                          className="p-1.5 rounded bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-slate-300"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleTransferList(p.id, !p.transferListed, p.askingPrice)
                          }
                          title={p.transferListed ? 'Retirar da lista de venda' : 'Listar para transferência'}
                          className={`p-1.5 rounded border text-xs ${
                            p.transferListed
                              ? 'bg-amber-950/50 border-amber-500/60 text-amber-300'
                              : 'bg-[#0B1117] hover:bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenewTarget(p);
                            setRenewWage(Math.max(120_000, Math.round((p.wage * 1.1) / 50000) * 50000));
                            setRenewYears(3);
                          }}
                          title="Renovar contrato"
                          className="p-1.5 rounded bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-slate-300"
                        >
                          <FileSignature className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Contract Renewal Modal */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#131C26] border border-slate-700 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-white">
              Renovar Contrato — {renewTarget.name}
            </h3>
            <p className="text-xs text-slate-400">
              Salário atual: {formatWage(renewTarget.wage)} · Contrato restante: {renewTarget.contractYears} ano(s)
            </p>
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-300">
                  Novo Salário Anual (R$/ano) · ~{formatMonthlyApprox(renewWage)}
                </span>
                <input
                  type="number"
                  step={50000}
                  value={renewWage}
                  onChange={(e) => setRenewWage(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono-num text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-300">Duração (Anos)</span>
                <select
                  value={renewYears}
                  onChange={(e) => setRenewYears(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
                >
                  {[1, 2, 3, 4, 5].map((y) => (
                    <option key={y} value={y}>
                      {y} {y === 1 ? 'ano' : 'anos'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-medium text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onRenewContract(renewTarget.id, renewWage, renewYears);
                  setRenewTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                Confirmar Renovação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
