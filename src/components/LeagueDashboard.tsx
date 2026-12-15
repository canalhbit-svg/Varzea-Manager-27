import React, { useMemo, useState } from 'react';
import {
  Send,
  Calendar,
  Award,
  Newspaper,
  Trophy,
  Globe,
  CalendarDays,
} from 'lucide-react';
import type {
  CalendarEventType,
  CupId,
  LeagueId,
  RoomState,
} from '../../shared/types';
import {
  getLeagueTiebreakerSummary,
  getLeagueZoneInfo,
  sortLeagueStandings,
} from '../../shared/standings';
import { formatDateBR } from '../lib/format';
import { ClubCrest } from './ClubCrest';

interface LeagueDashboardProps {
  room: RoomState;
  myClubId: string | null;
  onSendChat: (text: string) => void;
  onGoToTab: (
    tab: 'tactics' | 'training' | 'logistics' | 'market' | 'media' | 'career' | 'live'
  ) => void;
}

const EVENT_TYPE_BADGE: Record<CalendarEventType, { label: string; color: string }> = {
  LIGA: { label: 'Liga', color: 'text-emerald-400 border-emerald-500/40 bg-emerald-950/30' },
  ESTADUAL: { label: 'Estadual', color: 'text-lime-300 border-lime-500/40 bg-lime-950/30' },
  SUPERCOPA: { label: 'Supercopa', color: 'text-yellow-300 border-yellow-500/40 bg-yellow-950/30' },
  COPA_LIGA: { label: 'Copa da Liga', color: 'text-indigo-300 border-indigo-500/40 bg-indigo-950/30' },
  COPA_NACIONAL: { label: 'Copa Nacional', color: 'text-sky-400 border-sky-500/40 bg-sky-950/30' },
  COPA_CONTINENTAL: {
    label: 'Copa Continental',
    color: 'text-amber-300 border-amber-500/40 bg-amber-950/30',
  },
  DATA_FIFA: { label: 'Data FIFA', color: 'text-violet-300 border-violet-500/40 bg-violet-950/30' },
  JANELA_ABRE: {
    label: 'Janela Abre',
    color: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40',
  },
  JANELA_FECHA: { label: 'Janela Fecha', color: 'text-rose-300 border-rose-500/40 bg-rose-950/30' },
  FORNADA_JOVENS: {
    label: 'Fornada Sub-17',
    color: 'text-cyan-300 border-cyan-500/40 bg-cyan-950/30',
  },
};

export const LeagueDashboard: React.FC<LeagueDashboardProps> = ({
  room,
  myClubId,
  onSendChat,
  onGoToTab,
}) => {
  const myClub = myClubId ? room.clubs[myClubId] : null;
  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);
  const cups = useMemo(() => Object.values(room.cups ?? {}), [room.cups]);

  const [viewMode, setViewMode] = useState<'LEAGUE' | 'CUPS' | 'CALENDAR'>('LEAGUE');
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(
    myClub?.leagueId ?? leagues[0]?.id ?? 'BRASILEIRAO_A'
  );
  const [cupGroupFilter, setCupGroupFilter] = useState<
    'ALL' | 'BRASIL' | 'INTERNACIONAL' | 'CONTINENTAL' | 'SUPERCOPA'
  >('ALL');
  const [selectedCupId, setSelectedCupId] = useState<CupId>(
    cups[0]?.id ?? 'COPA_BRASIL'
  );
  const [calFilter, setCalFilter] = useState<'TODOS' | CalendarEventType>('TODOS');
  const [chatText, setChatText] = useState('');

  const viewedLeague = room.leagues[selectedLeagueId] ?? leagues[0];
  const viewedCup = (room.cups && room.cups[selectedCupId]) ?? cups[0];

  const standings = useMemo(() => {
    const leagueClubs = Object.values(room.clubs).filter(
      (c) => c.leagueId === viewedLeague?.id
    );
    return sortLeagueStandings(
      leagueClubs,
      room.fixtures,
      viewedLeague?.id ?? 'BRASILEIRAO_A'
    );
  }, [room.clubs, room.fixtures, viewedLeague?.id]);

  const leagueRound = viewedLeague?.currentRound ?? room.currentRound;
  const displayRound = leagueRound === 0 ? 1 : leagueRound;
  const roundFixtures = useMemo(
    () =>
      room.fixtures.filter(
        (f) => f.leagueId === viewedLeague?.id && f.round === displayRound
      ),
    [room.fixtures, viewedLeague?.id, displayRound]
  );

  const cupFixtures = useMemo(() => {
    if (!viewedCup) return [];
    return room.fixtures
      .filter((f) => f.cupId === viewedCup.id)
      .sort((a, b) => b.round - a.round);
  }, [room.fixtures, viewedCup]);

  const calendarEvents = useMemo(() => {
    const list = (room.calendarEvents ?? []).filter(
      (ev) => calFilter === 'TODOS' || ev.type === calFilter
    );
    return list;
  }, [room.calendarEvents, calFilter]);

  const myClubLeague = myClub ? room.leagues[myClub.leagueId] : null;
  const myScheduledFriendly = useMemo(() => {
    if (!myClub) return undefined;
    return room.friendlies.find(
      (f) =>
        f.status === 'AGENDADO' &&
        !f.played &&
        (f.homeClubId === myClub.id || f.awayClubId === myClub.id)
    );
  }, [room.friendlies, myClub]);

  const myNextFixture = useMemo(() => {
    if (!myClub || !myClubLeague) return undefined;
    const targetRound = myClubLeague.currentRound === 0 ? 1 : myClubLeague.currentRound;
    return room.fixtures.find(
      (f) =>
        f.leagueId === myClub.leagueId &&
        f.round === targetRound &&
        (f.homeClubId === myClub.id || f.awayClubId === myClub.id)
    );
  }, [room.fixtures, myClub, myClubLeague]);

  const topScorers = useMemo(() => {
    const leagueClubIds = new Set(standings.map((c) => c.id));
    return Object.values(room.players)
      .filter((p) => p.clubId && leagueClubIds.has(p.clubId) && p.seasonStats.goals > 0)
      .sort(
        (a, b) =>
          b.seasonStats.goals - a.seasonStats.goals ||
          b.seasonStats.assists - a.seasonStats.assists
      )
      .slice(0, 6);
  }, [room.players, standings]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText);
    setChatText('');
  };

  const isBrazilViewed =
    viewedLeague?.id === 'BRASILEIRAO_A' || viewedLeague?.id === 'BRASILEIRAO_B';
  const hasPlayoff16 =
    viewedLeague?.id === 'BUNDESLIGA' || viewedLeague?.id === 'LIGUE_1';
  const tiebreakerSummary = getLeagueTiebreakerSummary(viewedLeague?.id);

  return (
    <div className="space-y-6">
      {/* Top Competition & Calendar Switcher */}
      <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B1117] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('LEAGUE')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'LEAGUE'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Ligas &amp; Classificação
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CUPS')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'CUPS' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Copas &amp; Mata-Mata ({cups.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('CALENDAR')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'CALENDAR'
                ? 'bg-sky-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Calendário 365 Dias
          </button>
        </div>

        {viewMode === 'LEAGUE' && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={viewedLeague?.id}
              onChange={(e) => setSelectedLeagueId(e.target.value as LeagueId)}
              className="bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold text-white outline-none"
            >
              {leagues.map((lg) => (
                <option key={lg.id} value={lg.id}>
                  {lg.name} ({lg.country})
                </option>
              ))}
            </select>

            {viewedLeague && (
              <div className="text-xs text-slate-400 hidden md:flex items-center gap-2">
                <span>{viewedLeague.registration.summary}</span>
                <span className="text-slate-600">·</span>
                <span
                  className={
                    viewedLeague.transferWindowOpen ? 'text-emerald-400' : 'text-amber-400'
                  }
                >
                  {viewedLeague.windowLabel}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {viewMode === 'CUPS' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5 bg-[#131C26] border border-slate-800 rounded-lg p-1.5 w-fit">
            {[
              { id: 'ALL', label: `Todas (${cups.length})` },
              { id: 'BRASIL', label: 'Brasil & Estaduais' },
              { id: 'INTERNACIONAL', label: 'Copas da Europa' },
              { id: 'SUPERCOPA', label: 'Supercopas' },
              { id: 'CONTINENTAL', label: 'Continentais' },
            ].map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() =>
                  setCupGroupFilter(
                    grp.id as 'ALL' | 'BRASIL' | 'INTERNACIONAL' | 'CONTINENTAL' | 'SUPERCOPA'
                  )
                }
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  cupGroupFilter === grp.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {cups
              .filter((cup) => {
                if (cupGroupFilter === 'ALL') return true;
                const cat = cup.cupCategory ?? (cup.isContinental ? 'CONTINENTAL' : 'COPA_NACIONAL');
                if (cupGroupFilter === 'CONTINENTAL') return cat === 'CONTINENTAL';
                if (cupGroupFilter === 'SUPERCOPA') return cat === 'SUPERCOPA';
                if (cupGroupFilter === 'BRASIL') {
                  return (
                    cat === 'ESTADUAL' ||
                    cup.leagueId === 'BRASILEIRAO_A' ||
                    cup.id === 'LIBERTADORES' ||
                    cup.id === 'SUL_AMERICANA'
                  );
                }
                return !cup.isContinental && cup.leagueId !== 'BRASILEIRAO_A' && cat !== 'ESTADUAL';
              })
              .map((cup) => (
                <button
                  key={cup.id}
                  type="button"
                  onClick={() => setSelectedCupId(cup.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                    viewedCup?.id === cup.id
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : 'bg-[#131C26] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {cup.name}
                </button>
              ))}
          </div>

          {viewedCup && (
            <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {viewedCup.name} ({viewedCup.country})
                  </h2>
                  <p className="text-xs text-slate-400">
                    {viewedCup.cupCategory === 'ESTADUAL'
                      ? 'Campeonato Estadual / Regional disputado no início de ano com decisão em pênaltis em caso de empate.'
                      : viewedCup.cupCategory === 'SUPERCOPA'
                        ? 'Supercopa oficial reunindo os principais campeões e líderes do país.'
                        : viewedCup.cupCategory === 'COPA_LIGA'
                          ? 'Copa da Liga em eliminatória paralela à liga nacional.'
                          : viewedCup.isContinental
                            ? 'Torneio Continental eliminatório reunindo os melhores clubes.'
                            : 'Copa Nacional em mata-mata com decisão por pênaltis em caso de empate.'}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <span className="text-slate-400 block">Fase Atual</span>
                  <span className="font-mono-num font-bold text-amber-400">
                    {viewedCup.stage}
                  </span>
                </div>
              </div>

              {viewedCup.championClubId && room.clubs[viewedCup.championClubId] && (
                <div className="bg-amber-950/30 border border-amber-500/40 rounded-lg p-3.5 flex items-center gap-3">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="text-xs">
                    <span className="text-amber-300 font-semibold block">
                      Campeão da Temporada {room.season}
                    </span>
                    <span className="text-white font-bold text-sm">
                      {room.clubs[viewedCup.championClubId].name}
                    </span>
                  </div>
                </div>
              )}

              {cupFixtures.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  Chaveamento em espera até a data oficial de início da copa no calendário.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {cupFixtures.map((fix) => {
                    const home = room.clubs[fix.homeClubId];
                    const away = room.clubs[fix.awayClubId];
                    if (!home || !away) return null;
                    return (
                      <div
                        key={fix.id}
                        className="py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-[11px] font-mono-num text-amber-400 w-20 shrink-0">
                          {fix.stage ?? `F${fix.round}`}
                        </span>
                        <div className="flex items-center gap-2 flex-1 justify-end text-right min-w-0">
                          <span
                            className={`truncate ${
                              home.id === myClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                            }`}
                          >
                            {home.name}
                          </span>
                          <ClubCrest
                            shortName={home.shortName}
                            primaryColor={home.primaryColor}
                            secondaryColor={home.secondaryColor}
                            crestUrl={home.crestUrl}
                            name={home.name}
                            size="sm"
                          />
                        </div>
                        <div className="w-24 text-center font-mono-num font-semibold text-white shrink-0">
                          {fix.played ? (
                            <>
                              <div>
                                {fix.homeGoals} - {fix.awayGoals}
                              </div>
                              {fix.penHome !== undefined && fix.penAway !== undefined && (
                                <div className="text-[10px] text-amber-400">
                                  ({fix.penHome}-{fix.penAway} pen.)
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 text-xs">
                              {fix.scheduledDate ? formatDateBR(fix.scheduledDate).slice(0, 5) : 'vs'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <ClubCrest
                            shortName={away.shortName}
                            primaryColor={away.primaryColor}
                            secondaryColor={away.secondaryColor}
                            crestUrl={away.crestUrl}
                            name={away.name}
                            size="sm"
                          />
                          <span
                            className={`truncate ${
                              away.id === myClubId ? 'font-bold text-emerald-400' : 'text-slate-200'
                            }`}
                          >
                            {away.name}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {viewMode === 'CALENDAR' && (
        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Calendário Oficial da Temporada (365 Dias)
              </h2>
              <p className="text-xs text-slate-400">
                Data atual: <strong className="text-white">{formatDateBR(room.currentDate)}</strong> ·
                Rodadas aos fins de semana, copas no meio de semana, Datas FIFA, janelas e Fornada Sub-17.
              </p>
            </div>
            <select
              value={calFilter}
              onChange={(e) => setCalFilter(e.target.value as 'TODOS' | CalendarEventType)}
              className="bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
            >
              <option value="TODOS">Todos os Eventos ({room.calendarEvents?.length ?? 0})</option>
              <option value="LIGA">Rodadas das Ligas</option>
              <option value="ESTADUAL">Estaduais &amp; Nordestão</option>
              <option value="SUPERCOPA">Supercopas</option>
              <option value="COPA_LIGA">Carabao Cup (Copa da Liga)</option>
              <option value="COPA_NACIONAL">Copas Nacionais</option>
              <option value="COPA_CONTINENTAL">Copas Continentais</option>
              <option value="DATA_FIFA">Datas FIFA</option>
              <option value="JANELA_ABRE">Abertura de Janela</option>
              <option value="JANELA_FECHA">Fechamento de Janela</option>
              <option value="FORNADA_JOVENS">Fornada de Jovens</option>
            </select>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-800/70 pr-1">
            {calendarEvents.map((ev, idx) => {
              const badge = EVENT_TYPE_BADGE[ev.type];
              const isPast = ev.date < room.currentDate;
              const isToday = ev.date === room.currentDate;
              return (
                <div
                  key={`${ev.date}-${ev.type}-${idx}`}
                  className={`py-2.5 px-3 flex items-center justify-between gap-3 text-xs rounded-md ${
                    isToday
                      ? 'bg-emerald-950/40 border border-emerald-500/40'
                      : isPast
                        ? 'opacity-55'
                        : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-slate-300 font-semibold w-24 shrink-0">
                      {formatDateBR(ev.date)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${badge.color}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-white truncate">{ev.label}</span>
                  </div>
                  {isToday && (
                    <span className="text-[10px] font-bold text-emerald-400 shrink-0">HOJE</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'LEAGUE' && (
        <>
          {/* Top Row: Next Fixture + Round Games */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Next Match Spotlight */}
            <div className="xl:col-span-5 bg-[#131C26] border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                  {myClubLeague
                    ? myScheduledFriendly
                      ? `Amistoso · ${myScheduledFriendly.tourLocation || 'Pré-Temporada'}`
                      : myClubLeague.leaguePhase === 'PRE_TEMPORADA'
                        ? `${myClubLeague.name} · Pré-Temp. (Estreia ${formatDateBR(myClubLeague.seasonStartDate).slice(0, 5)})`
                        : `${myClubLeague.name} · R${myClubLeague.currentRound}/${myClubLeague.totalRounds}`
                    : 'Sem clube ativo'}
                </span>
                <span>
                  {room.phase === 'FIM_TEMPORADA'
                    ? 'Temporada Encerrada'
                    : room.phase === 'AO_VIVO'
                      ? 'Ao Vivo'
                      : room.phase === 'POS_RODADA'
                        ? 'Pós-Rodada'
                        : 'Preparação'}
                </span>
              </div>

              {myScheduledFriendly || myNextFixture ? (
                (() => {
                  const target = myScheduledFriendly ?? myNextFixture!;
                  const home = room.clubs[target.homeClubId];
                  const away = room.clubs[target.awayClubId];
                  const isPrePreview =
                    !myScheduledFriendly && myClubLeague?.leaguePhase === 'PRE_TEMPORADA';
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4 py-2">
                        <div className="flex flex-col items-center gap-2 flex-1 text-center">
                          <ClubCrest
                            shortName={home.shortName}
                            primaryColor={home.primaryColor}
                            secondaryColor={home.secondaryColor}
                            crestUrl={home.crestUrl}
                            name={home.name}
                            size="lg"
                          />
                          <div>
                            <div className="font-semibold text-sm text-white">{home.name}</div>
                            <div className="text-[11px] text-slate-400">{home.managerName}</div>
                          </div>
                        </div>

                        <div className="text-center shrink-0 px-2">
                          {target.played ? (
                            <div className="font-mono-num text-3xl font-bold text-white">
                              {target.homeGoals} - {target.awayGoals}
                            </div>
                          ) : (
                            <div className="font-display text-2xl font-bold text-slate-500">VS</div>
                          )}
                          <div className="text-[11px] text-slate-500 mt-1">
                            {isPrePreview
                              ? `Estreia 1ª Rodada · ${formatDateBR(myClubLeague!.seasonStartDate).slice(0, 5)}`
                              : myScheduledFriendly?.tourLocation || home.stadiumName}
                          </div>
                        </div>

                        <div className="flex flex-col items-center gap-2 flex-1 text-center">
                          <ClubCrest
                            shortName={away.shortName}
                            primaryColor={away.primaryColor}
                            secondaryColor={away.secondaryColor}
                            crestUrl={away.crestUrl}
                            name={away.name}
                            size="lg"
                          />
                          <div>
                            <div className="font-semibold text-sm text-white">{away.name}</div>
                            <div className="text-[11px] text-slate-400">{away.managerName}</div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => onGoToTab('tactics')}
                          className="py-2 px-2 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                        >
                          Tática
                        </button>
                        <button
                          type="button"
                          onClick={() => onGoToTab('logistics')}
                          className="py-2 px-2 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                        >
                          Viagem &amp; Amistoso
                        </button>
                        <button
                          type="button"
                          onClick={() => onGoToTab('market')}
                          className="py-2 px-2 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                        >
                          Mercado
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div className="py-6 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    Você está sem clube no momento. Confira propostas ou vagas abertas na aba Diretoria &amp; Carreira.
                  </p>
                  <button
                    type="button"
                    onClick={() => onGoToTab('career')}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                  >
                    Buscar Novo Clube
                  </button>
                </div>
              )}
            </div>

            {/* All Fixtures in Viewed League Round */}
            <div className="xl:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">
                  {viewedLeague?.leaguePhase === 'PRE_TEMPORADA'
                    ? `${viewedLeague.name} — Prévia da 1ª Rodada (${formatDateBR(viewedLeague.seasonStartDate).slice(0, 5)})`
                    : `Jogos da ${viewedLeague?.name} — Rodada ${leagueRound}`}
                </h2>
                {room.phase === 'AO_VIVO' && (
                  <button
                    type="button"
                    onClick={() => onGoToTab('live')}
                    className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                  >
                    Ir para Transmissão Ao Vivo →
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-800/80 max-h-[340px] overflow-y-auto pr-1">
                {roundFixtures.map((fix) => {
                  const home = room.clubs[fix.homeClubId];
                  const away = room.clubs[fix.awayClubId];
                  const live = room.liveMatches[fix.id];
                  const hg = live ? live.homeGoals : fix.homeGoals;
                  const ag = live ? live.awayGoals : fix.awayGoals;
                  const isHumanMatch = Boolean(home.managerId || away.managerId);

                  return (
                    <div
                      key={fix.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 flex-1 justify-end text-right min-w-0">
                        <span
                          className={`truncate ${home.id === myClubId ? 'font-bold text-emerald-400' : 'text-slate-200'}`}
                        >
                          {home.name}
                        </span>
                        <ClubCrest
                          shortName={home.shortName}
                          primaryColor={home.primaryColor}
                          secondaryColor={home.secondaryColor}
                          crestUrl={home.crestUrl}
                          name={home.name}
                          size="sm"
                        />
                      </div>

                      <div className="w-20 text-center font-mono-num font-semibold text-white shrink-0">
                        {fix.played || live ? `${hg} - ${ag}` : 'vs'}
                        {live && live.half !== 'FT' ? (
                          <div className="text-[10px] text-emerald-400">
                            {Math.floor(live.minute)}'
                          </div>
                        ) : !fix.played && fix.scheduledDate ? (
                          <div className="text-[10px] text-slate-500">
                            {formatDateBR(fix.scheduledDate).slice(0, 5)}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <ClubCrest
                          shortName={away.shortName}
                          primaryColor={away.primaryColor}
                          secondaryColor={away.secondaryColor}
                          crestUrl={away.crestUrl}
                          name={away.name}
                          size="sm"
                        />
                        <span
                          className={`truncate ${away.id === myClubId ? 'font-bold text-emerald-400' : 'text-slate-200'}`}
                        >
                          {away.name}
                        </span>
                        {isHumanMatch && (
                          <span className="text-[10px] text-amber-400 shrink-0">· Humano</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Main Row: Standings + Scorers/News/Chat */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Standings Table */}
            <div className="xl:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-white">
                    Classificação — {viewedLeague?.name}
                  </h2>
                  <span className="text-[11px] text-slate-400">Temp. {room.season}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                  {isBrazilViewed ? (
                    <>
                      <span className="text-emerald-400">G1-G4 Libertadores</span>
                      <span className="text-sky-400">G5-G6 Pré-Liberta</span>
                      <span className="text-amber-400">G7-G12 Sul-Americana</span>
                      <span className="text-rose-400">Z4 Rebaixamento</span>
                    </>
                  ) : (
                    <>
                      <span className="text-emerald-400">Top 4 Champions League</span>
                      <span className="text-sky-400">5º Europa League</span>
                      <span className="text-amber-400">6º Conference</span>
                      {hasPlayoff16 ? (
                        <>
                          <span className="text-orange-400">16º Play-off</span>
                          <span className="text-rose-400">17º-18º Rebaixamento</span>
                        </>
                      ) : (
                        <span className="text-rose-400">Z3 Rebaixamento</span>
                      )}
                    </>
                  )}
                  <span className="text-slate-500">· {tiebreakerSummary}</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 pl-5 pr-2 text-left font-medium w-8">#</th>
                      <th className="py-2.5 px-2 text-left font-medium">Clube</th>
                      <th className="py-2.5 px-2 text-right font-medium">P</th>
                      <th className="py-2.5 px-2 text-right font-medium">J</th>
                      <th className="py-2.5 px-2 text-right font-medium">V</th>
                      <th className="py-2.5 px-2 text-right font-medium">E</th>
                      <th className="py-2.5 px-2 text-right font-medium">D</th>
                      <th className="py-2.5 px-2 text-right font-medium">GP</th>
                      <th className="py-2.5 px-2 text-right font-medium">GC</th>
                      <th className="py-2.5 pl-2 pr-5 text-right font-medium">SG</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {standings.map((club, idx) => {
                      const gd = club.stats.gf - club.stats.ga;
                      const isMine = club.id === myClubId;
                      const pos = idx + 1;
                      const zone = getLeagueZoneInfo(
                        viewedLeague?.id,
                        pos,
                        standings.length
                      );
                      return (
                        <tr
                          key={club.id}
                          title={zone.label || undefined}
                          className={`h-11 transition-colors ${zone.rowAccentClass} ${
                            isMine ? 'bg-emerald-950/25' : 'hover:bg-slate-800/30'
                          }`}
                        >
                          <td
                            className={`pl-5 pr-2 font-mono-num text-xs font-bold ${zone.textClass}`}
                          >
                            {pos}
                          </td>
                          <td className="px-2">
                            <div className="flex items-center gap-2.5">
                              <ClubCrest
                                shortName={club.shortName}
                                primaryColor={club.primaryColor}
                                secondaryColor={club.secondaryColor}
                                crestUrl={club.crestUrl}
                                name={club.name}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <span
                                  className={`font-medium ${isMine ? 'text-emerald-400' : 'text-white'}`}
                                >
                                  {club.name}
                                </span>
                                {club.managerId && (
                                  <span className="ml-2 text-xs text-slate-400">
                                    ({club.managerName})
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-2 text-right font-mono-num font-bold text-white">
                            {club.stats.points}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-300">
                            {club.stats.played}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-300">
                            {club.stats.won}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-300">
                            {club.stats.drawn}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-300">
                            {club.stats.lost}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-400">
                            {club.stats.gf}
                          </td>
                          <td className="px-2 text-right font-mono-num text-slate-400">
                            {club.stats.ga}
                          </td>
                          <td className="pl-2 pr-5 text-right font-mono-num text-slate-300">
                            {gd > 0 ? `+${gd}` : gd}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Column: Top Scorers + News + Manager Chat */}
            <div className="xl:col-span-5 space-y-6">
              <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Artilharia — {viewedLeague?.name}
                  </h3>
                </div>
                {topScorers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    Nenhum gol marcado ainda neste campeonato.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/70">
                    {topScorers.map((p, idx) => {
                      const club = p.clubId ? room.clubs[p.clubId] : null;
                      return (
                        <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono-num text-slate-500 w-4">{idx + 1}</span>
                            <span className="font-medium text-white truncate">{p.name}</span>
                            <span className="text-slate-400 shrink-0">· {club?.shortName}</span>
                          </div>
                          <div className="font-mono-num text-slate-200 shrink-0">
                            <span className="font-bold text-emerald-400">{p.seasonStats.goals}</span>{' '}
                            gols · {p.seasonStats.assists} assist.
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Newspaper className="w-4 h-4 text-sky-400" />
                    <h3 className="font-display text-lg font-bold text-white">Boletim do Mundo</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGoToTab('media')}
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    Jornais &amp; Social →
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-2.5 pr-1">
                  {room.news.slice(0, 14).map((n) => (
                    <div
                      key={n.id}
                      className="text-xs text-slate-300 leading-relaxed border-b border-slate-800/60 pb-2 last:border-none"
                    >
                      <span className="text-slate-500 mr-1.5">{n.type} ·</span>
                      {n.text}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Resenha dos Técnicos</h3>
                <div className="h-36 overflow-y-auto bg-[#0B1117] border border-slate-800 rounded-lg p-3 space-y-2">
                  {room.chat.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Converse com seu amigo sobre contratações, carreira e provocações da rodada.
                    </p>
                  ) : (
                    room.chat.map((c) => (
                      <div key={c.id} className="text-xs leading-relaxed">
                        <span className="font-semibold text-white">{c.managerName}</span>{' '}
                        <span className="text-slate-500">({c.clubShort}):</span>{' '}
                        <span className="text-slate-300">{c.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Escrever mensagem no save..."
                    className="flex-1 bg-[#0B1117] border border-slate-700 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Enviar
                  </button>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
