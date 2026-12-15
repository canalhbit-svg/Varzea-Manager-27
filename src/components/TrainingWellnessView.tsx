import React, { useMemo } from 'react';
import { Activity, Dumbbell, HeartPulse, ShieldAlert } from 'lucide-react';
import type {
  Club,
  PlayerTrainingFocus,
  RoomState,
  TrainingFocus,
  TrainingIntensity,
} from '../../shared/types';
import {
  getOvrColor,
  getStaminaBarColor,
  PLAYER_TRAINING_LABELS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_LABELS,
} from '../lib/format';

interface TrainingWellnessViewProps {
  room: RoomState;
  club: Club;
  onUpdateTraining: (patch: {
    training?: TrainingFocus;
    trainingIntensity?: TrainingIntensity;
    playerId?: string;
    individualTraining?: PlayerTrainingFocus;
  }) => void;
}

export const TrainingWellnessView: React.FC<TrainingWellnessViewProps> = ({
  room,
  club,
  onUpdateTraining,
}) => {
  const squad = useMemo(() => {
    return Object.values(room.players)
      .filter((p) => p.clubId === club.id)
      .sort((a, b) => b.ovr - a.ovr);
  }, [room.players, club.id]);

  const metrics = useMemo(() => {
    if (squad.length === 0) {
      return { avgStamina: 0, avgSharp: 0, avgFatigue: 0, highRiskCount: 0, injuredCount: 0 };
    }
    const avgStamina = Math.round(squad.reduce((s, p) => s + p.stamina, 0) / squad.length);
    const avgSharp = Math.round(
      squad.reduce((s, p) => s + (p.sharpness ?? 75), 0) / squad.length
    );
    const avgFatigue = Math.round(
      squad.reduce((s, p) => s + (p.fatigue ?? 12), 0) / squad.length
    );
    const highRiskCount = squad.filter((p) => (p.fatigue ?? 0) >= 65).length;
    const injuredCount = squad.filter((p) => p.injuredMatches > 0).length;
    return { avgStamina, avgSharp, avgFatigue, highRiskCount, injuredCount };
  }, [squad]);

  return (
    <div className="space-y-6">
      {/* Wellness Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Condição Física Média</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {metrics.avgStamina}%
          </div>
          <div className="text-[11px] text-slate-500">Prontidão geral do grupo</div>
        </div>

        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ritmo de Jogo</span>
            <Dumbbell className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {metrics.avgSharp}%
          </div>
          <div className="text-[11px] text-slate-500">Ganho em treinos e amistosos</div>
        </div>

        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fadiga Acumulada</span>
            <HeartPulse className="w-4 h-4 text-amber-400" />
          </div>
          <div
            className={`font-mono-num text-2xl font-bold ${
              metrics.avgFatigue >= 60 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {metrics.avgFatigue}%
          </div>
          <div className="text-[11px] text-slate-500">Reduz com intensidade leve/descanso</div>
        </div>

        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Risco de Lesão</span>
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {metrics.highRiskCount} atletas
          </div>
          <div className="text-[11px] text-slate-500">
            {metrics.injuredCount} no departamento médico agora
          </div>
        </div>
      </div>

      {/* Team Training Plan & Intensity */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-2.5">
          <h2 className="font-display text-xl font-bold text-white">
            Planejamento Semanal de Treinos
          </h2>
          <p className="text-xs text-slate-400">
            Define o foco coletivo executado na virada de cada semana da temporada 26/27.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {(Object.keys(TRAINING_LABELS) as TrainingFocus[]).map((focus) => {
              const active = club.training === focus;
              return (
                <button
                  key={focus}
                  type="button"
                  onClick={() => onUpdateTraining({ training: focus })}
                  className={`px-3.5 py-2.5 rounded-lg border text-left text-xs font-medium transition-colors ${
                    active
                      ? 'bg-emerald-600/20 border-emerald-500 text-white'
                      : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {TRAINING_LABELS[focus]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="font-display text-xl font-bold text-white">
            Carga e Intensidade
          </h2>
          <p className="text-xs text-slate-400">
            Treinos intensos aceleram evolução e ritmo, mas elevam a fadiga e o risco muscular.
          </p>
          <div className="space-y-2 pt-1">
            {(Object.keys(TRAINING_INTENSITY_LABELS) as TrainingIntensity[]).map((level) => {
              const active = (club.trainingIntensity ?? 'MODERADA') === level;
              const desc =
                level === 'LEVE'
                  ? 'Prioriza recuperação muscular e redução de fadiga antes de jogos decisivos.'
                  : level === 'MODERADA'
                    ? 'Equilíbrio ideal entre desenvolvimento técnico e controle de carga.'
                    : 'Máxima evolução de atributos (+35%) e ritmo de jogo; atenção à fadiga >80%.';
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => onUpdateTraining({ trainingIntensity: level })}
                  className={`w-full p-3 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-emerald-600/20 border-emerald-500 text-white'
                      : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-semibold">{TRAINING_INTENSITY_LABELS[level]}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Individual Athlete Wellness & Training Table */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-white">
            Fisiologia, Bem-Estar e Treino Individual
          </h3>
          <span className="text-xs text-slate-400">
            Ajuste atletas cansados para Regenerativo Individual para prevenir lesões
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pl-5 pr-2 text-left font-medium">Pos</th>
                <th className="py-2.5 px-2 text-left font-medium">Atleta</th>
                <th className="py-2.5 px-2 text-right font-medium">OVR/POT</th>
                <th className="py-2.5 px-2 text-left font-medium">Condição</th>
                <th className="py-2.5 px-2 text-right font-medium">Ritmo</th>
                <th className="py-2.5 px-2 text-right font-medium">Fadiga</th>
                <th className="py-2.5 px-2 text-right font-medium">Moral</th>
                <th className="py-2.5 px-2 text-left font-medium">Estado Clínico</th>
                <th className="py-2.5 pl-2 pr-5 text-right font-medium">Treino Individual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {squad.map((p) => {
                const fatigue = p.fatigue ?? 12;
                const sharpness = p.sharpness ?? 75;
                const riskText =
                  p.injuredMatches > 0
                    ? `Lesionado (${p.injuredMatches} sem.)`
                    : fatigue >= 75
                      ? 'Risco Alto'
                      : fatigue >= 55
                        ? 'Carga Elevada'
                        : 'Apto';
                const riskClass =
                  p.injuredMatches > 0 || fatigue >= 75
                    ? 'text-rose-400'
                    : fatigue >= 55
                      ? 'text-amber-400'
                      : 'text-emerald-400';

                return (
                  <tr key={p.id} className="h-12 hover:bg-slate-800/30 transition-colors">
                    <td className="pl-5 pr-2 font-mono-num text-xs text-slate-400">
                      {p.position}
                    </td>
                    <td className="px-2">
                      <div className="font-medium text-white text-xs sm:text-sm">{p.name}</div>
                      <div className="text-[11px] text-slate-500">{p.age} anos</div>
                    </td>
                    <td className="px-2 text-right font-mono-num text-xs">
                      <span className={`font-bold ${getOvrColor(p.ovr)}`}>{p.ovr}</span>
                      <span className="text-slate-500">/{p.pot}</span>
                    </td>
                    <td className="px-2">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-slate-900 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${getStaminaBarColor(p.stamina)}`}
                            style={{ width: `${p.stamina}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-xs text-slate-300">{p.stamina}%</span>
                      </div>
                    </td>
                    <td className="px-2 text-right font-mono-num text-xs text-sky-400">
                      {sharpness}%
                    </td>
                    <td
                      className={`px-2 text-right font-mono-num text-xs font-semibold ${
                        fatigue >= 70
                          ? 'text-rose-400'
                          : fatigue >= 45
                            ? 'text-amber-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {fatigue}%
                    </td>
                    <td className="px-2 text-right font-mono-num text-xs text-slate-300">
                      {p.morale}%
                    </td>
                    <td className={`px-2 text-xs font-medium ${riskClass}`}>{riskText}</td>
                    <td className="pl-2 pr-5 text-right">
                      <select
                        value={p.individualTraining ?? 'PADRAO'}
                        onChange={(e) =>
                          onUpdateTraining({
                            playerId: p.id,
                            individualTraining: e.target.value as PlayerTrainingFocus,
                          })
                        }
                        className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                      >
                        {(Object.keys(PLAYER_TRAINING_LABELS) as PlayerTrainingFocus[]).map((k) => (
                          <option key={k} value={k}>
                            {PLAYER_TRAINING_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
