import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ShieldCheck,
  Star,
  UserPlus,
  HeartHandshake,
  Sparkles,
} from 'lucide-react';
import type {
  Club,
  ManagerPresence,
  RoomState,
  StaffMember,
  StaffRole,
} from '../../shared/types';
import {
  formatMonthlyApprox,
  formatWage,
  getAttrBadgeColor,
} from '../lib/format';

interface StaffViewProps {
  room: RoomState;
  club: Club;
  manager: ManagerPresence | null;
  onHireStaff: (staffId: string) => void;
  onToggleLoyalStaff: (staffId: string) => void;
}

const STAFF_ROLE_LABEL: Record<StaffRole, string> = {
  AUXILIAR_TECNICO: 'Auxiliar Técnico',
  PREPARADOR_FISICO: 'Preparador Físico',
  TREINADOR_GOLEIROS: 'Treinador de Goleiros',
  OLHEIRO_CHEFE: 'Olheiro Chefe',
  CHEFE_MEDICO: 'Chefe do Depto. Médico',
};

const STAFF_ROLE_IMPACT: Record<StaffRole, string> = {
  AUXILIAR_TECNICO: 'Comanda treinos táticos e fornece relatórios do elenco.',
  PREPARADOR_FISICO: 'Acelera recuperação física e melhora resistência nos treinos.',
  TREINADOR_GOLEIROS: 'Eleva a performance dos goleiros e reduz gols sofridos.',
  OLHEIRO_CHEFE: 'Acelera observação de atletas e amplia precisão do potencial.',
  CHEFE_MEDICO: 'Reduz risco de lesão e encurta tempo de recuperação no DM.',
};

export const StaffView: React.FC<StaffViewProps> = ({
  room,
  club,
  manager,
  onHireStaff,
  onToggleLoyalStaff,
}) => {
  const [roleFilter, setRoleFilter] = useState<'TODOS' | StaffRole>('TODOS');

  const clubStaff = useMemo(() => club.staff ?? [], [club.staff]);
  const loyalIds = useMemo(
    () => new Set(manager?.loyalStaffIds ?? []),
    [manager?.loyalStaffIds]
  );

  const freeAgents = useMemo(() => {
    const list = room.freeAgentStaff ?? [];
    return list
      .filter((s) => roleFilter === 'TODOS' || s.role === roleFilter)
      .sort((a, b) => b.reputation - a.reputation);
  }, [room.freeAgentStaff, roleFilter]);

  const totalStaffAnnualWage = useMemo(
    () => clubStaff.reduce((sum, s) => sum + s.wage, 0),
    [clubStaff]
  );

  // Assistant Manager tactical & squad advice
  const assistantAdvice = useMemo(() => {
    const aux = clubStaff.find((s) => s.role === 'AUXILIAR_TECNICO');
    const squad = Object.values(room.players).filter((p) => p.clubId === club.id);
    const proSquad = squad.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL');
    const baseSquad = squad.filter((p) => p.squadTier === 'BASE');
    const tired = proSquad.filter((p) => p.stamina < 65);
    const injured = squad.filter((p) => p.injuredMatches > 0);
    const bestBase = [...baseSquad].sort((a, b) => b.pot - a.pot)[0];

    const notes: string[] = [];
    if (tired.length >= 3) {
      notes.push(
        `${tired.length} jogadores do profissional estão abaixo de 65% de condição física. Considere treino leve ou rodízio.`
      );
    } else {
      notes.push('Grupo principal com boa resposta física para manter ritmo competitivo.');
    }
    if (injured.length > 0) {
      notes.push(`${injured.length} atleta(s) sob cuidados do Chefe Médico no momento.`);
    }
    if (bestBase) {
      notes.push(
        `Destaque na Base Sub-20/23: ${bestBase.name} (${bestBase.position}, OVR ${bestBase.ovr} / POT ${bestBase.pot}) pronto para observar ou promover.`
      );
    }
    return {
      auxName: aux?.name ?? 'Auxiliar Interino',
      auxTactical: aux?.attributes.tacticalCoaching ?? 12,
      notes,
    };
  }, [clubStaff, room.players, club.id]);

  const renderStaffAttrs = (st: StaffMember) => {
    const entries: Array<[string, number]> = [
      ['Tático', st.attributes.tacticalCoaching],
      ['Físico', st.attributes.fitnessCoaching],
      ['Av. Potencial', st.attributes.judgingPotential],
      ['Av. Capacidade', st.attributes.judgingAbility],
      ['Motivação', st.attributes.motivation],
    ];
    return (
      <div className="grid grid-cols-5 gap-1.5 pt-2">
        {entries.map(([label, val]) => (
          <div
            key={label}
            className="bg-[#0f172a] border border-slate-700/70 rounded-md px-1.5 py-1 text-center"
          >
            <div className="text-[10px] text-slate-400 truncate">{label}</div>
            <div className={`font-mono-num text-xs font-bold ${getAttrBadgeColor(val)}`}>
              {val}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400" />
            Comissão Técnica — {club.name}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Cada cargo influencia treinos, recuperação médica, observação e goleiros. Marque até{' '}
            <strong className="text-amber-300">3 profissionais</strong> como{' '}
            <strong className="text-white">Minha Equipe Fixa</strong> para levá-los quando trocar de clube.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3.5 py-2">
            <span className="text-slate-400 block">Equipe Fixa Leal</span>
            <span className="font-mono-num font-bold text-amber-400">
              {manager?.loyalStaffIds?.length ?? 0}/3 marcados
            </span>
          </div>
          <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3.5 py-2">
            <span className="text-slate-400 block">Folha Anual do Staff</span>
            <span className="font-mono-num font-bold text-white">
              {formatWage(totalStaffAnnualWage)}
            </span>
            <span className="text-[10px] text-slate-400 block">
              ~{formatMonthlyApprox(totalStaffAnnualWage)}
            </span>
          </div>
        </div>
      </div>

      {/* Assistant Manager Advice Banner */}
      <div className="bg-[#131C26] border border-sky-500/30 rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
            <Sparkles className="w-4 h-4" />
            Conselho Técnico · {assistantAdvice.auxName} (Treino Tático {assistantAdvice.auxTactical}/20)
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {assistantAdvice.notes.map((note, idx) => (
            <div
              key={idx}
              className="bg-[#0B1117] border border-slate-800 rounded-lg p-3 text-xs text-slate-300 leading-relaxed"
            >
              {note}
            </div>
          ))}
        </div>
      </div>

      {/* Current Club Coaching Staff */}
      <div className="space-y-3">
        <h3 className="font-display text-lg font-bold text-white">
          Profissionais Atuais no Clube ({clubStaff.length}/5)
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {clubStaff.map((st) => {
            const isLoyal =
              loyalIds.has(st.id) || (manager && st.loyalToManagerId === manager.id);
            return (
              <div
                key={st.id}
                className={`bg-[#1e293b] border rounded-xl p-4 space-y-2.5 ${
                  isLoyal ? 'border-amber-500/60' : 'border-slate-700/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wide">
                        {STAFF_ROLE_LABEL[st.role]}
                      </span>
                      {isLoyal && (
                        <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          Equipe Fixa
                        </span>
                      )}
                    </div>
                    <h4 className="font-display text-lg font-bold text-white truncate">
                      {st.name}
                    </h4>
                    <div className="text-xs text-slate-400">
                      {st.age} anos · {st.nationality} · Rep. {st.reputation}/99
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-xs font-bold text-white">
                      {formatWage(st.wage)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono-num">
                      ~{formatMonthlyApprox(st.wage)}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400">{STAFF_ROLE_IMPACT[st.role]}</p>

                {renderStaffAttrs(st)}

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-700/60">
                  <span className="text-[11px] text-slate-400">
                    {isLoyal
                      ? 'Acompanhará você se aceitar proposta de outro clube'
                      : 'Disponível para vínculo de confiança'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleLoyalStaff(st.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                      isLoyal
                        ? 'bg-amber-600/20 border-amber-500 text-amber-200 hover:bg-amber-600/30'
                        : 'bg-[#0f172a] border-slate-700 text-slate-200 hover:border-amber-500/60'
                    }`}
                  >
                    <HeartHandshake className="w-3.5 h-3.5" />
                    {isLoyal ? 'Remover da Equipe Fixa' : 'Marcar na Equipe Fixa'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Free Agent Staff Market */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              Mercado de Comissão Técnica ({freeAgents.length} disponíveis)
            </h3>
            <p className="text-xs text-slate-400">
              Contratar um novo profissional substitui o atual ocupante da mesma função no clube.
            </p>
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'TODOS' | StaffRole)}
            className="bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
          >
            <option value="TODOS">Todos os Cargos</option>
            {(Object.keys(STAFF_ROLE_LABEL) as StaffRole[]).map((r) => (
              <option key={r} value={r}>
                {STAFF_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {freeAgents.slice(0, 20).map((st) => (
            <div
              key={st.id}
              className="bg-[#0B1117] border border-slate-800 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-sky-400 uppercase">
                    {STAFF_ROLE_LABEL[st.role]}
                  </div>
                  <div className="font-semibold text-sm text-white truncate">{st.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {st.age} anos · {st.nationality} · Rep. {st.reputation}/99
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-xs font-bold text-emerald-400">
                    {formatWage(st.wage)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    ~{formatMonthlyApprox(st.wage)}
                  </div>
                </div>
              </div>

              {renderStaffAttrs(st)}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => onHireStaff(st.id)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Contratar para {STAFF_ROLE_LABEL[st.role]}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
