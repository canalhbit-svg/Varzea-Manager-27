import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ShieldCheck,
  TrendingUp,
  UserMinus,
  Award,
  Check,
  AlertTriangle,
  HeartHandshake,
  X,
} from 'lucide-react';
import type { Club, LeagueId, ManagerPresence, RoomState, StaffMember } from '../../shared/types';
import {
  EXPECTATION_LABELS,
  formatBRL,
  formatMonthlyApprox,
  formatWage,
} from '../lib/format';
import { ClubCrest } from './ClubCrest';

interface CareerBoardViewProps {
  room: RoomState;
  manager: ManagerPresence | null;
  club: Club | null;
  onResign: () => void;
  onAcceptJobOffer: (offerId: string, bringLoyalStaff?: boolean) => void;
  onApplyClub: (clubId: string, bringLoyalStaff?: boolean) => void;
}

export const CareerBoardView: React.FC<CareerBoardViewProps> = ({
  room,
  manager,
  club,
  onResign,
  onAcceptJobOffer,
  onApplyClub,
}) => {
  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(
    club?.leagueId ?? leagues[0]?.id ?? 'BRASILEIRAO_A'
  );
  const [confirmResign, setConfirmResign] = useState(false);
  const [pendingMove, setPendingMove] = useState<
    | { kind: 'OFFER'; offerId: string; targetClub: Club }
    | { kind: 'APPLY'; clubId: string; targetClub: Club }
    | null
  >(null);

  const squad = useMemo(
    () => (club ? Object.values(room.players).filter((p) => p.clubId === club.id) : []),
    [room.players, club]
  );
  const annualPayroll = squad.reduce((s, p) => s + p.wage, 0);
  const squadValue = squad.reduce((s, p) => s + p.marketValue, 0);

  const loyalStaffMembers = useMemo<StaffMember[]>(() => {
    if (!manager) return [];
    const loyalIds = new Set(manager.loyalStaffIds ?? []);
    if (loyalIds.size === 0 && (manager.loyalStaffSnapshot?.length ?? 0) === 0) return [];
    const fromCurrent = (club?.staff ?? []).filter((s) => loyalIds.has(s.id));
    if (fromCurrent.length > 0) return fromCurrent;
    const found: StaffMember[] = [];
    for (const c of Object.values(room.clubs)) {
      for (const s of c.staff ?? []) {
        if (loyalIds.has(s.id) && !found.some((x) => x.id === s.id)) {
          found.push(s);
        }
      }
    }
    for (const snap of manager.loyalStaffSnapshot ?? []) {
      if (!found.some((x) => x.id === snap.id)) found.push(snap);
    }
    return found;
  }, [manager, club, room.clubs]);

  const loyalMoveCost = useMemo(
    () => loyalStaffMembers.reduce((sum, st) => sum + Math.round(st.wage * 0.25), 0),
    [loyalStaffMembers]
  );

  const marketClubs = useMemo(
    () =>
      Object.values(room.clubs)
        .filter((c) => c.leagueId === selectedLeagueId)
        .sort((a, b) => b.budget - a.budget),
    [room.clubs, selectedLeagueId]
  );

  const confidenceColor =
    !club
      ? 'bg-slate-600'
      : club.boardConfidence >= 60
        ? 'bg-emerald-500'
        : club.boardConfidence >= 30
          ? 'bg-amber-500'
          : 'bg-rose-500';

  const confidenceText =
    !club
      ? ''
      : club.boardConfidence >= 60
        ? 'Diretoria satisfeita com seu trabalho'
        : club.boardConfidence >= 30
          ? 'Pressão moderada por resultados'
          : 'Risco iminente de demissão (abaixo de 15% após 4 jogos)';

  const triggerOfferAccept = (offerId: string, targetClub: Club) => {
    if (loyalStaffMembers.length > 0) {
      setPendingMove({ kind: 'OFFER', offerId, targetClub });
      return;
    }
    onAcceptJobOffer(offerId, false);
  };

  const triggerClubApply = (targetClub: Club) => {
    if (loyalStaffMembers.length > 0) {
      setPendingMove({ kind: 'APPLY', clubId: targetClub.id, targetClub });
      return;
    }
    onApplyClub(targetClub.id, false);
  };

  return (
    <div className="space-y-6">
      {/* Unemployed Warning / Job Offers */}
      {!club && (
        <div className="bg-amber-950/25 border border-amber-500/40 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Você está sem clube no momento
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Aceite uma das propostas da diretoria abaixo ou candidate-se a qualquer vaga disponível nas 6 ligas completas (116 clubes).
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Reputação de Técnico</div>
            <div className="font-mono-num text-2xl font-bold text-amber-400">
              {manager?.reputation ?? 55}/99
            </div>
          </div>
        </div>
      )}

      {/* Active Club Board & Automatic Club Model Summary */}
      {club && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ClubCrest
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  crestUrl={club.crestUrl}
                  name={club.name}
                />
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Diretoria — {club.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Objetivo: <strong className="text-slate-200">{EXPECTATION_LABELS[club.expectation]}</strong> · Equipe Fixa vinculada: {loyalStaffMembers.length}/3
                  </p>
                </div>
              </div>

              {!confirmResign ? (
                <button
                  type="button"
                  onClick={() => setConfirmResign(true)}
                  className="px-3.5 py-2 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/40 text-xs font-medium text-rose-200 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  Pedir Demissão
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResign();
                      setConfirmResign(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Confirmar Saída
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResign(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>

            {/* Confidence Bar */}
            <div className="bg-[#0B1117] border border-slate-800 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Confiança da Diretoria
                </span>
                <span className="font-mono-num font-bold text-white text-sm">
                  {club.boardConfidence}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${confidenceColor}`}
                  style={{ width: `${club.boardConfidence}%` }}
                />
              </div>
              <div className="text-xs text-slate-400">{confidenceText}</div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Você comanda futebol, escalação, treinos, base e comissão técnica. A folha anual é descontada automaticamente em 1/12 no fechamento de cada mês.
            </p>
          </div>

          <div className="xl:col-span-5 grid grid-cols-2 gap-4">
            <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1.5">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>Verba de Mercado</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="font-mono-num text-xl font-bold text-emerald-400">
                {formatBRL(club.budget)}
              </div>
              <div className="text-[11px] text-slate-500">Liberado pela diretoria</div>
            </div>

            <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1.5">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>Sua Reputação</span>
                <Award className="w-4 h-4 text-amber-400" />
              </div>
              <div className="font-mono-num text-xl font-bold text-white">
                {manager?.reputation ?? 55}/99
              </div>
              <div className="text-[11px] text-slate-500">Abre portas em gigantes</div>
            </div>

            <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Folha Anual Atletas</div>
              <div className="font-mono-num text-lg font-bold text-white">
                {formatWage(annualPayroll)}
              </div>
              <div className="text-[11px] text-slate-500">
                ~{formatMonthlyApprox(annualPayroll)} · Teto: {formatWage(club.wageBudget)}
              </div>
            </div>

            <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Valor do Elenco</div>
              <div className="font-mono-num text-lg font-bold text-white">
                {formatBRL(squadValue)}
              </div>
              <div className="text-[11px] text-slate-500">{club.stadiumName}</div>
            </div>
          </div>
        </div>
      )}

      {/* Job Offers & Career History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-emerald-400" />
              Propostas de Clubes ({manager?.jobOffers.length ?? 0})
            </h3>
          </div>

          {!manager || manager.jobOffers.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              {club
                ? 'Você está empregado atualmente. Caso peça demissão ou seja demitido, clubes interessados enviarão convites aqui.'
                : 'Nenhuma proposta direta pendente. Escolha qualquer vaga disponível no painel ao lado.'}
            </p>
          ) : (
            <div className="space-y-3">
              {manager.jobOffers.map((offer) => {
                const targetClub = room.clubs[offer.clubId];
                const lg = room.leagues[offer.leagueId];
                if (!targetClub) return null;
                return (
                  <div
                    key={offer.id}
                    className="bg-[#0B1117] border border-slate-800 rounded-lg p-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest
                        shortName={targetClub.shortName}
                        primaryColor={targetClub.primaryColor}
                        secondaryColor={targetClub.secondaryColor}
                        crestUrl={targetClub.crestUrl}
                        name={targetClub.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {targetClub.name} · {lg?.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          Meta: {EXPECTATION_LABELS[offer.expectation]} · Verba:{' '}
                          {formatBRL(targetClub.budget)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerOfferAccept(offer.id, targetClub)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Assinar
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-white">
            Histórico de Carreira
          </h3>
          {!manager || manager.careerHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              Nenhum registro de passagem anterior ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {manager.careerHistory.map((stint) => (
                <div
                  key={stint.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{stint.clubName}</div>
                    <div className="text-slate-400">
                      {stint.leagueName} · Temp. {stint.seasonStart}
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-slate-200">
                      {stint.games}J · {stint.wins}V {stint.draws}E {stint.losses}D
                    </div>
                    <div
                      className={
                        stint.status === 'ATIVO'
                          ? 'text-emerald-400'
                          : stint.status === 'DEMITIDO'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }
                    >
                      {stint.status === 'PEDIU_DEMISSAO' ? 'PEDIU DEMISSÃO' : stint.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Global Manager Market across all 6 complete leagues */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Mercado de Clubes — Candidatar-se a Nova Equipe
            </h3>
            <p className="text-xs text-slate-400">
              Navegue pelas 6 ligas completas (116 clubes) prontas para assumir um novo projeto esportivo.
            </p>
          </div>
          <select
            value={selectedLeagueId}
            onChange={(e) => setSelectedLeagueId(e.target.value as LeagueId)}
            className="bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
          >
            {leagues.map((lg) => (
              <option key={lg.id} value={lg.id}>
                {lg.name} ({lg.country})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {marketClubs.map((c) => {
            const isMine = c.id === club?.id;
            const takenByHuman = Boolean(c.managerId && c.managerId !== manager?.id);
            return (
              <div
                key={c.id}
                className="bg-[#0B1117] border border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    shortName={c.shortName}
                    primaryColor={c.primaryColor}
                    secondaryColor={c.secondaryColor}
                    crestUrl={c.crestUrl}
                    name={c.name}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-white truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {EXPECTATION_LABELS[c.expectation]} · {formatBRL(c.budget)}
                    </div>
                  </div>
                </div>
                {isMine ? (
                  <span className="text-xs font-semibold text-emerald-400 shrink-0">Atual</span>
                ) : takenByHuman ? (
                  <span className="text-xs text-amber-400 shrink-0">{c.managerName}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => triggerClubApply(c)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap"
                  >
                    Candidatar-se
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Loyal Staff Relocation Modal */}
      {pendingMove && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-amber-500/50 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <HeartHandshake className="w-5 h-5 text-amber-400 shrink-0" />
                <h3 className="font-display text-xl font-bold text-white">
                  Deseja levar sua Equipe Fixa para o novo clube?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingMove(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Você está assumindo o <strong className="text-white">{pendingMove.targetClub.name}</strong>. Seus{' '}
              <strong>{loyalStaffMembers.length}</strong> profissionais de confiança podem assumir os cargos correspondentes imediatamente mediante multa de rescisão/contratação paga pelo novo clube.
            </p>

            <div className="bg-[#0f172a] border border-slate-700 rounded-lg divide-y divide-slate-800">
              {loyalStaffMembers.map((st) => (
                <div key={st.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{st.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {st.role.replace(/_/g, ' ')} · Salário {formatWage(st.wage)}
                    </div>
                  </div>
                  <div className="font-mono-num text-amber-300 font-semibold">
                    Rescisão: {formatBRL(Math.round(st.wage * 0.25))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs bg-amber-950/25 border border-amber-500/30 rounded-lg px-3.5 py-2.5">
              <span className="text-slate-300">Custo total da comissão técnica fixa:</span>
              <span className="font-mono-num font-bold text-amber-400">
                {formatBRL(loyalMoveCost)}
              </span>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const move = pendingMove;
                  setPendingMove(null);
                  if (move.kind === 'OFFER') onAcceptJobOffer(move.offerId, false);
                  else onApplyClub(move.clubId, false);
                }}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                Ir Sozinho
              </button>
              <button
                type="button"
                onClick={() => {
                  const move = pendingMove;
                  setPendingMove(null);
                  if (move.kind === 'OFFER') onAcceptJobOffer(move.offerId, true);
                  else onApplyClub(move.clubId, true);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <HeartHandshake className="w-3.5 h-3.5" />
                Levar Equipe Fixa ({formatBRL(loyalMoveCost)})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
