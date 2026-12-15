import React, { useMemo } from 'react';
import { Wallet, TrendingUp, Building2, ShieldAlert } from 'lucide-react';
import type { Club, ManagerPresence, RoomState } from '../../shared/types';
import {
  EXPECTATION_LABELS,
  formatBRL,
  formatMonthlyApprox,
  formatWage,
} from '../lib/format';
import { CareerBoardView } from './CareerBoardView';

interface FinancesViewProps {
  room: RoomState;
  manager: ManagerPresence | null;
  club: Club | null;
  onResign: () => void;
  onAcceptJobOffer: (offerId: string, bringLoyalStaff?: boolean) => void;
  onApplyClub: (clubId: string, bringLoyalStaff?: boolean) => void;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  room,
  manager,
  club,
  onResign,
  onAcceptJobOffer,
  onApplyClub,
}) => {
  const squad = useMemo(
    () => (club ? Object.values(room.players).filter((p) => p.clubId === club.id) : []),
    [room.players, club]
  );

  const playerAnnualWages = useMemo(
    () => squad.reduce((sum, p) => sum + p.wage, 0),
    [squad]
  );

  const staffAnnualWages = useMemo(
    () => (club?.staff ?? []).reduce((sum, s) => sum + s.wage, 0),
    [club?.staff]
  );

  const totalAnnualWages = playerAnnualWages + staffAnnualWages;
  const monthlyCashflowDeduction = Math.round(totalAnnualWages / 12);

  const wagePct =
    club && club.wageBudget > 0
      ? Math.min(100, Math.round((playerAnnualWages / club.wageBudget) * 100))
      : 0;

  const topEarners = useMemo(
    () => [...squad].sort((a, b) => b.wage - a.wage).slice(0, 6),
    [squad]
  );

  return (
    <div className="space-y-6">
      {club && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Orçamento de Transferências</span>
                <Wallet className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-emerald-400">
                {formatBRL(club.budget)}
              </div>
              <div className="text-[11px] text-slate-400">
                Caixa livre: {formatBRL(club.cash)}
              </div>
            </div>

            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Folha Salarial Anual (Elenco + Staff)</span>
                <TrendingUp className="w-4 h-4 text-sky-400" />
              </div>
              <div className="font-mono-num text-xl font-bold text-white">
                {formatWage(totalAnnualWages)}
              </div>
              <div className="text-[11px] text-sky-400 font-mono-num">
                Fechamento mensal (1/12): -{formatBRL(monthlyCashflowDeduction)}/mês
              </div>
              <div className="text-[10px] text-slate-400 font-mono-num">
                Teto de elenco: {formatWage(club.wageBudget)}
              </div>
            </div>

            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Estádio &amp; Bilheteria</span>
                <Building2 className="w-4 h-4 text-slate-300" />
              </div>
              <div className="font-mono-num text-xl font-bold text-white">
                {club.stadiumCapacity.toLocaleString('pt-BR')} lug.
              </div>
              <div className="text-[11px] text-slate-400 truncate">{club.stadiumName}</div>
            </div>

            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Moral da Diretoria</span>
                <ShieldAlert className="w-4 h-4 text-amber-400" />
              </div>
              <div
                className={`font-mono-num text-2xl font-bold ${
                  club.boardConfidence >= 65
                    ? 'text-emerald-400'
                    : club.boardConfidence >= 35
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {club.boardConfidence}%
              </div>
              <div className="text-[11px] text-slate-400">
                Meta: {EXPECTATION_LABELS[club.expectation]}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-[#1e293b] border border-slate-700/80 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Comprometimento do Teto Salarial Anual
                </span>
                <span className="font-mono-num text-sky-400 font-bold">{wagePct}%</span>
              </div>
              <div className="h-2.5 bg-[#0f172a] rounded-full overflow-hidden">
                <div
                  className={`h-full ${wagePct > 92 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${wagePct}%` }}
                />
              </div>
              <div className="text-xs text-slate-400 space-y-1">
                <div>
                  Folha Jogadores:{' '}
                  <strong className="text-white font-mono-num">
                    {formatWage(playerAnnualWages)}
                  </strong>{' '}
                  · Staff:{' '}
                  <strong className="text-sky-300 font-mono-num">
                    {formatWage(staffAnnualWages)}
                  </strong>
                </div>
                <div>
                  Margem salarial disponível:{' '}
                  <strong className="text-emerald-400 font-mono-num">
                    {formatWage(Math.max(0, club.wageBudget - playerAnnualWages))}
                  </strong>{' '}
                  (~{formatMonthlyApprox(Math.max(0, club.wageBudget - playerAnnualWages))})
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#1e293b] border border-slate-700/80 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-white">
                Maiores Salários Anuais do Elenco (R$/ano)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {topEarners.map((p) => (
                  <div
                    key={p.id}
                    className="bg-[#0f172a] border border-slate-700 rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.position} · Fim {p.contractEndYear ?? 2026 + p.contractYears}
                      </div>
                    </div>
                    <div className="text-right font-mono-num shrink-0 ml-2">
                      <div className="text-emerald-400 font-semibold">{formatWage(p.wage)}</div>
                      <div className="text-[10px] text-slate-500">
                        ~{formatMonthlyApprox(p.wage)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Board Confidence, Resign, Job Offers & Applications */}
      <CareerBoardView
        room={room}
        manager={manager}
        club={club}
        onResign={onResign}
        onAcceptJobOffer={onAcceptJobOffer}
        onApplyClub={onApplyClub}
      />
    </div>
  );
};
