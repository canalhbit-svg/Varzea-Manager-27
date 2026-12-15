import React, { useMemo, useState } from 'react';
import { Plane, Hotel, CalendarCheck, CalendarPlus, Check, X } from 'lucide-react';
import type {
  Club,
  HotelTier,
  LeagueId,
  MatchLogistics,
  RoomState,
  SchedulePlan,
  TransportMode,
} from '../../shared/types';
import {
  formatBRL,
  HOTEL_LABELS,
  SCHEDULE_PLAN_LABELS,
  TRANSPORT_LABELS,
} from '../lib/format';
import { ClubCrest } from './ClubCrest';

interface LogisticsFriendliesViewProps {
  room: RoomState;
  club: Club;
  onUpdateLogistics: (logistics: MatchLogistics) => void;
  onScheduleFriendly: (
    opponentId: string,
    venueType: 'CASA' | 'FORA' | 'EXCURSAO',
    tourLocation?: string
  ) => void;
  onRespondFriendly: (friendlyId: string, accept: boolean) => void;
}

const TOUR_PRESETS = [
  'Orlando Cup (EUA)',
  'Copa Tóquio (Japão)',
  'Torneio de Lisboa (Portugal)',
  'Pré-Temporada em Londres',
  'Copa de Doha (Catar)',
];

export const LogisticsFriendliesView: React.FC<LogisticsFriendliesViewProps> = ({
  room,
  club,
  onUpdateLogistics,
  onScheduleFriendly,
  onRespondFriendly,
}) => {
  const [logistics, setLogistics] = useState<MatchLogistics>(club.nextMatchLogistics);
  const [savedNotice, setSavedNotice] = useState(false);

  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);
  const [oppLeagueId, setOppLeagueId] = useState<LeagueId>(club.leagueId);
  const opponentClubs = useMemo(
    () =>
      Object.values(room.clubs).filter(
        (c) => c.leagueId === oppLeagueId && c.id !== club.id
      ),
    [room.clubs, oppLeagueId, club.id]
  );
  const [opponentId, setOpponentId] = useState<string>(opponentClubs[0]?.id ?? '');
  const [venueType, setVenueType] = useState<'CASA' | 'FORA' | 'EXCURSAO'>('CASA');
  const [tourLocation, setTourLocation] = useState<string>(TOUR_PRESETS[0]);

  const effectiveOpponentId =
    opponentClubs.some((c) => c.id === opponentId) ? opponentId : opponentClubs[0]?.id ?? '';

  const estimatedCost = useMemo(() => {
    const t =
      logistics.transportMode === 'ONIBUS_LEITO'
        ? 35_000
        : logistics.transportMode === 'VOO_COMERCIAL'
          ? 160_000
          : 420_000;
    const h =
      logistics.hotelTier === 'STANDARD'
        ? 40_000
        : logistics.hotelTier === 'EXECUTIVO'
          ? 120_000
          : 280_000;
    return t + h;
  }, [logistics]);

  const myFriendlies = useMemo(
    () =>
      room.friendlies.filter(
        (f) => f.homeClubId === club.id || f.awayClubId === club.id
      ),
    [room.friendlies, club.id]
  );

  const pendingInvites = myFriendlies.filter(
    (f) => f.status === 'PENDENTE_AMIGO' && f.requestedByClubId !== club.id
  );

  const handleSaveLogistics = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateLogistics(logistics);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Match Travel & Delegation Logistics */}
        <form
          onSubmit={handleSaveLogistics}
          className="xl:col-span-6 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Plane className="w-4 h-4 text-emerald-400" />
                Logística &amp; Programação de Viagem
              </h2>
              <p className="text-xs text-slate-400">
                Escolha o deslocamento, hospedagem e roteiro da delegação para a próxima partida.
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Custo Estimado</div>
              <div className="font-mono-num text-sm font-bold text-amber-400">
                {formatBRL(estimatedCost)}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300">Meio de Transporte</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(Object.keys(TRANSPORT_LABELS) as TransportMode[]).map((mode) => {
                const active = logistics.transportMode === mode;
                const hint =
                  mode === 'ONIBUS_LEITO'
                    ? 'R$ 35 mil · +Fadiga'
                    : mode === 'VOO_COMERCIAL'
                      ? 'R$ 160 mil · Neutro'
                      : 'R$ 420 mil · -Fadiga +Moral';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLogistics((prev) => ({ ...prev, transportMode: mode }))}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-emerald-600/20 border-emerald-500 text-white'
                        : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-semibold">{TRANSPORT_LABELS[mode]}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Hotel className="w-3.5 h-3.5 text-slate-400" />
              Hotel &amp; Estrutura de Descanso
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(Object.keys(HOTEL_LABELS) as HotelTier[]).map((tier) => {
                const active = logistics.hotelTier === tier;
                const hint =
                  tier === 'STANDARD'
                    ? 'R$ 40 mil · Básico'
                    : tier === 'EXECUTIVO'
                      ? 'R$ 120 mil · Equilibrado'
                      : 'R$ 280 mil · Recuperação';
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setLogistics((prev) => ({ ...prev, hotelTier: tier }))}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-emerald-600/20 border-emerald-500 text-white'
                        : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-semibold">{HOTEL_LABELS[tier]}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-slate-400" />
              Programação da Delegação
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(SCHEDULE_PLAN_LABELS) as SchedulePlan[]).map((plan) => {
                const active = logistics.schedulePlan === plan;
                return (
                  <button
                    key={plan}
                    type="button"
                    onClick={() => setLogistics((prev) => ({ ...prev, schedulePlan: plan }))}
                    className={`px-3 py-2.5 rounded-lg border text-left text-xs font-medium transition-colors ${
                      active
                        ? 'bg-emerald-600/20 border-emerald-500 text-white'
                        : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {SCHEDULE_PLAN_LABELS[plan]}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Nota Oficial do Roteiro (divulgada à torcida)
            </span>
            <input
              type="text"
              value={logistics.departureNote}
              onChange={(e) =>
                setLogistics((prev) => ({ ...prev, departureNote: e.target.value }))
              }
              maxLength={140}
              placeholder="Ex: Delegação embarca sexta à tarde após treino fechado..."
              className="w-full bg-[#0B1117] border border-slate-700 focus:border-emerald-500 rounded-lg px-3.5 py-2 text-xs text-white outline-none"
            />
          </label>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-emerald-400">
              {savedNotice ? 'Programação salva e publicada no perfil do clube!' : ''}
            </span>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
            >
              Confirmar Programação
            </button>
          </div>
        </form>

        {/* Friendly & Tour Scheduler */}
        <div className="xl:col-span-6 space-y-6">
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <CalendarPlus className="w-4 h-4 text-sky-400" />
                Marcar Amistoso ou Excursão
              </h2>
              <p className="text-xs text-slate-400">
                Ideal na pré-temporada para dar ritmo de jogo (+9%) e arrecadar cota de excursão internacional.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Liga do Adversário</span>
                <select
                  value={oppLeagueId}
                  onChange={(e) => setOppLeagueId(e.target.value as LeagueId)}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                >
                  {leagues.map((lg) => (
                    <option key={lg.id} value={lg.id}>
                      {lg.name} ({lg.country})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Clube Adversário</span>
                <select
                  value={effectiveOpponentId}
                  onChange={(e) => setOpponentId(e.target.value)}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                >
                  {opponentClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.managerId ? `(Amigo: ${c.managerName})` : '(IA)'}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['CASA', 'Em Casa'],
                  ['FORA', 'Fora de Casa'],
                  ['EXCURSAO', 'Excursão / Tour'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setVenueType(val)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                    venueType === val
                      ? 'bg-sky-600/20 border-sky-500 text-white'
                      : 'bg-[#0B1117] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {venueType === 'EXCURSAO' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Destino / Torneio da Excursão (Cota de R$ 4,5M)
                </span>
                <select
                  value={tourLocation}
                  onChange={(e) => setTourLocation(e.target.value)}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white outline-none"
                >
                  {TOUR_PRESETS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              disabled={!effectiveOpponentId}
              onClick={() =>
                onScheduleFriendly(
                  effectiveOpponentId,
                  venueType,
                  venueType === 'EXCURSAO' ? tourLocation : undefined
                )
              }
              className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
            >
              Agendar Amistoso para Esta Semana
            </button>
          </div>

          {/* Pending Friend Invites */}
          {pendingInvites.length > 0 && (
            <div className="bg-[#131C26] border border-amber-500/40 rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-amber-300">
                Convites de Amistoso Recebidos ({pendingInvites.length})
              </div>
              <div className="space-y-2.5">
                {pendingInvites.map((inv) => {
                  const oppId = inv.homeClubId === club.id ? inv.awayClubId : inv.homeClubId;
                  const opp = room.clubs[oppId];
                  return (
                    <div
                      key={inv.id}
                      className="bg-[#0B1117] border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 text-xs">
                        {opp && (
                          <ClubCrest
                            shortName={opp.shortName}
                            primaryColor={opp.primaryColor}
                            secondaryColor={opp.secondaryColor}
                            crestUrl={opp.crestUrl}
                            name={opp.name}
                            size="sm"
                          />
                        )}
                        <div>
                          <div className="font-semibold text-white">
                            {opp?.name} convidou para amistoso
                          </div>
                          <div className="text-slate-400">
                            {inv.tourLocation ? `Excursão: ${inv.tourLocation}` : inv.venueType}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRespondFriendly(inv.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aceitar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondFriendly(inv.id, false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/60 text-xs text-slate-300 flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          Recusar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Friendly Calendar History */}
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              Agenda de Amistosos &amp; Excursões ({myFriendlies.length})
            </h3>
            {myFriendlies.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum amistoso agendado ainda. Marque um jogo ao lado e clique em Pronto para Rodada para simulá-lo ao vivo!
              </p>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {myFriendlies.map((f) => {
                  const home = room.clubs[f.homeClubId];
                  const away = room.clubs[f.awayClubId];
                  return (
                    <div
                      key={f.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {home?.shortName} x {away?.shortName}
                          {f.tourLocation ? ` · ${f.tourLocation}` : ''}
                        </div>
                        <div className="text-slate-400">
                          Semana {f.weekRound} ·{' '}
                          {f.status === 'AGENDADO'
                            ? 'Confirmado (próxima simulação)'
                            : f.status === 'PENDENTE_AMIGO'
                              ? 'Aguardando amigo'
                              : f.status === 'RECUSADO'
                                ? 'Recusado'
                                : 'Encerrado'}
                        </div>
                      </div>
                      <div className="font-mono-num font-bold text-white shrink-0">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : f.status === 'AGENDADO' ? 'Agendado' : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
