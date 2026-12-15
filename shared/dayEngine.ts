import type {
  CupCategory,
  CupStage,
  Fixture,
  LeagueId,
  Player,
  RoomState,
  TransferOffer,
} from './types.ts';
import {
  buildInitialCupsAndFixtures,
  buildSeasonCalendarEvents,
  recalculateDynamicMarketValue,
  runAnnualYouthIntake,
} from './databaseGenerator.ts';
import {
  autoPickLineup,
  computeTransferWindowStatus,
  generateDoubleRoundRobin,
  getLeagueScheduleDates,
} from '../server/seedData.ts';
import { createLiveMatch } from '../server/matchEngine.ts';
import {
  generateJobOffersForManager,
  negotiatePlayerContract,
  respondToClubOffer,
} from '../server/transferEngine.ts';
import { publishWeeklyPressDigest } from '../server/mediaEngine.ts';

export function applyLogisticsBeforeMatch(room: RoomState, clubId: string): void {
  const club = room.clubs[clubId];
  if (!club) return;
  const log = club.nextMatchLogistics;
  if (!log) return;

  let cost = 0;
  let fatigueDelta = 0;
  let moraleDelta = 0;
  let sharpDelta = 0;

  if (log.transportMode === 'ONIBUS_LEITO') {
    cost += 35_000;
    fatigueDelta += 7;
    moraleDelta -= 1;
  } else if (log.transportMode === 'VOO_COMERCIAL') {
    cost += 160_000;
    fatigueDelta += 2;
  } else {
    cost += 420_000;
    fatigueDelta -= 4;
    moraleDelta += 2;
  }

  if (log.hotelTier === 'STANDARD') {
    cost += 40_000;
    fatigueDelta += 2;
  } else if (log.hotelTier === 'EXECUTIVO') {
    cost += 120_000;
  } else {
    cost += 280_000;
    fatigueDelta -= 3;
    moraleDelta += 2;
  }

  if (log.schedulePlan === 'BATE_VOLTA') {
    fatigueDelta += 5;
  } else if (log.schedulePlan === 'TREINO_LOCAL') {
    sharpDelta += 3;
    fatigueDelta += 2;
  } else if (log.schedulePlan === 'CONCENTRACAO_FECHADA') {
    moraleDelta += 2;
    sharpDelta += 2;
  }

  if (club.managerId) {
    club.cash = Math.max(0, club.cash - cost);
  }

  const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
  for (const p of clubPlayers) {
    p.fatigue = Math.max(0, Math.min(100, (p.fatigue ?? 12) + fatigueDelta));
    p.morale = Math.max(20, Math.min(99, p.morale + moraleDelta));
    p.sharpness = Math.max(40, Math.min(99, (p.sharpness ?? 75) + sharpDelta));
  }
}

export function stepScoutingAndDailyRecovery(
  room: RoomState,
  days = 1,
  opts?: { humanOnly?: boolean }
): string[] {
  const touchedClubIds: string[] = [];
  const humanOnly = Boolean(opts?.humanOnly);

  for (const club of Object.values(room.clubs)) {
    const isHuman = Boolean(club.managerId);
    if (humanOnly && !isHuman && (club.scoutingTasks?.length ?? 0) === 0) {
      continue;
    }

    club.scoutingTasks = club.scoutingTasks ?? [];
    if (club.scoutingTasks.length > 0) {
      const stillPending = [];
      for (const task of club.scoutingTasks) {
        task.daysRemaining -= days;
        if (task.daysRemaining <= 0) {
          if (!club.scoutedPlayerIds.includes(task.playerId)) {
            club.scoutedPlayerIds.push(task.playerId);
          }
          const sp = room.players[task.playerId];
          if (sp && club.managerId) {
            room.news.unshift({
              id: `news-scout-${sp.id}-${Date.now()}`,
              timestamp: Date.now(),
              type: 'TRANSFERENCIA',
              text: `RELATÓRIO DO OLHEIRO (${club.shortName}): ${sp.name} (${sp.position}, OVR ${sp.ovr}) teve todos os atributos 1-20 revelados!`,
            });
          }
        } else {
          stillPending.push(task);
        }
      }
      club.scoutingTasks = stillPending;
    }

    if (humanOnly && !isHuman) continue;

    const intensity = club.trainingIntensity ?? 'MODERADA';
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    if (clubPlayers.length > 0) touchedClubIds.push(club.id);

    for (const p of clubPlayers) {
      const staminaGain =
        club.training === 'DESCANSO'
          ? 5 * days
          : intensity === 'LEVE'
            ? 4 * days
            : intensity === 'MODERADA'
              ? 3 * days
              : 1 * days;
      const fatigueDrop =
        club.training === 'DESCANSO'
          ? 5 * days
          : intensity === 'LEVE'
            ? 4 * days
            : intensity === 'MODERADA'
              ? 2 * days
              : 0;
      p.stamina = Math.min(100, p.stamina + staminaGain);
      p.fatigue = Math.max(0, (p.fatigue ?? 12) - fatigueDrop);
    }
  }
  room.news = room.news.slice(0, 40);
  return touchedClubIds;
}

export function computeDaysUntilNextMatchday(room: RoomState): number {
  const curMs = Date.parse(`${room.currentDate}T12:00:00Z`);
  let bestDays = Infinity;

  const humanClubIds = new Set(
    room.managers.map((m) => m.clubId).filter((id): id is string => Boolean(id))
  );

  // Check next unplayed fixture for human clubs first
  for (const f of room.fixtures) {
    if (f.played || !f.scheduledDate) continue;
    if (humanClubIds.size > 0 && !humanClubIds.has(f.homeClubId) && !humanClubIds.has(f.awayClubId)) {
      continue;
    }
    const fMs = Date.parse(`${f.scheduledDate}T12:00:00Z`);
    const diff = Math.round((fMs - curMs) / 86_400_000);
    if (diff >= 1 && diff < bestDays) bestDays = diff;
  }

  if (Number.isFinite(bestDays)) return bestDays;

  // Otherwise check nearest active or upcoming league fixture/start date
  for (const lg of Object.values(room.leagues)) {
    if (lg.leaguePhase === 'ENCERRADA') continue;
    if (lg.leaguePhase === 'PRE_TEMPORADA') {
      const diff = Math.round((Date.parse(`${lg.seasonStartDate}T12:00:00Z`) - curMs) / 86_400_000);
      if (diff >= 1 && diff < bestDays) bestDays = diff;
      continue;
    }
    const nextFix = room.fixtures.find(
      (f) => !f.cupId && f.leagueId === lg.id && f.round === lg.currentRound && !f.played && f.scheduledDate
    );
    if (nextFix?.scheduledDate) {
      const diff = Math.round((Date.parse(`${nextFix.scheduledDate}T12:00:00Z`) - curMs) / 86_400_000);
      if (diff >= 1 && diff < bestDays) bestDays = diff;
    }
  }

  return Number.isFinite(bestDays) ? bestDays : 7;
}

function activateStartedLeagues(room: RoomState): void {
  const humanLeagueIds = new Set(
    room.managers
      .map((m) => (m.clubId ? room.clubs[m.clubId]?.leagueId : null))
      .filter(Boolean)
  );
  for (const league of Object.values(room.leagues)) {
    if (league.leaguePhase === 'PRE_TEMPORADA' && room.currentDate >= league.seasonStartDate) {
      league.leaguePhase = 'EM_ANDAMENTO';
      league.currentRound = 1;
      if (humanLeagueIds.has(league.id)) {
        room.news.unshift({
          id: `news-kick-${league.id}-${Date.now()}`,
          timestamp: Date.now(),
          type: 'LIGA',
          text: `INÍCIO DA TEMPORADA ${league.seasonLabel}: Começa a ${league.name}! Rodada 1 liberada.`,
        });
      }
    }
  }
  room.news = room.news.slice(0, 40);
}

/**
 * Compares simultaneous transfer bids from multiple human managers when advancing the day.
 * Highest combined fee + wage + contract package wins; losing bids are rejected with news alerts.
 */
export function resolveCompetitiveMarketBids(room: RoomState): void {
  const pending = room.offers.filter(
    (o) =>
      o.status === 'AGUARDANDO_CLUBE' ||
      o.status === 'NEGOCIANDO_JOGADOR'
  );
  if (pending.length === 0) return;

  const byPlayer = new Map<string, TransferOffer[]>();
  for (const off of pending) {
    const targetClub = off.toClubId ? room.clubs[off.toClubId] : null;
    // Human-to-human offers wait for direct club response unless competing against another bid on a free agent/AI player
    if (targetClub?.managerId) continue;
    const list = byPlayer.get(off.playerId) ?? [];
    list.push(off);
    byPlayer.set(off.playerId, list);
  }

  for (const [playerId, bids] of byPlayer.entries()) {
    const player = room.players[playerId];
    if (!player) continue;

    // Score each offer: fee + total annual wage package + signing bonus + club prestige
    const scoreOffer = (o: TransferOffer) => {
      const club = room.clubs[o.fromClubId];
      const wagePkg = o.offeredWage * o.contractYears;
      const repBonus = club ? club.boardConfidence * 25_000 : 0;
      return o.fee * 1.15 + wagePkg + (o.signingBonus || 0) + repBonus;
    };

    const sorted = [...bids].sort((a, b) => scoreOffer(b) - scoreOffer(a));
    const winner = sorted[0];
    const losers = sorted.slice(1);

    if (losers.length > 0) {
      const winClub = room.clubs[winner.fromClubId];
      for (const loser of losers) {
        const loseClub = room.clubs[loser.fromClubId];
        loser.status = 'RECUSADA';
        loser.message = `Superado na disputa por ${winClub?.name ?? 'outro clube'} (proposta salarial/financeira maior).`;
        room.news.unshift({
          id: `news-bidwar-${player.id}-${loser.id}-${Date.now()}`,
          timestamp: Date.now(),
          type: 'TRANSFERENCIA',
          text: `DISPUTA DE MERCADO: ${winClub?.shortName ?? 'Rival'} venceu ${loseClub?.shortName ?? 'concorrente'} na oferta por ${player.name}!`,
        });
      }
    }

    // Auto-resolve winning bid if it's still waiting on AI club or agent
    if (winner.status === 'AGUARDANDO_CLUBE' && winner.toClubId) {
      respondToClubOffer(room, winner.toClubId, winner.id, 'ACEITAR');
    }
    if (winner.status === 'NEGOCIANDO_JOGADOR') {
      negotiatePlayerContract(room, winner.fromClubId, winner.id, {
        offeredWage: winner.offeredWage,
        contractYears: winner.contractYears,
        signingBonus: winner.signingBonus,
        role: winner.role,
      });
    }
  }
}

export function startCupRoundMatches(
  room: RoomState,
  cupCategory: CupCategory,
  targetStage?: CupStage
): boolean {
  room.liveMatches = {};
  const touchedClubs = new Set<string>();
  const cups = Object.values(room.cups ?? {}).filter((c) => {
    const cat: CupCategory = c.cupCategory ?? (c.isContinental ? 'CONTINENTAL' : 'COPA_NACIONAL');
    if (cat !== cupCategory || c.stage === 'ENCERRADA') return false;
    if (targetStage && c.stage !== targetStage) return false;
    return true;
  });

  for (const cup of cups) {
    const cupFixtures = room.fixtures.filter(
      (f) => f.cupId === cup.id && f.round === cup.stageRound && !f.played
    );
    for (const fix of cupFixtures) {
      const home = room.clubs[fix.homeClubId];
      const away = room.clubs[fix.awayClubId];
      if (home && away) {
        if (!touchedClubs.has(home.id)) {
          applyLogisticsBeforeMatch(room, home.id);
          touchedClubs.add(home.id);
        }
        if (!touchedClubs.has(away.id)) {
          applyLogisticsBeforeMatch(room, away.id);
          touchedClubs.add(away.id);
        }
        room.liveMatches[fix.id] = createLiveMatch(room, fix.id, home, away, {
          isCup: true,
          cupName: cup.name,
          cupStage: cup.stage,
          competitionId: cup.id,
          weekRound: cup.stageRound,
        });
      }
    }
  }

  if (Object.keys(room.liveMatches).length === 0) return false;
  room.phase = 'AO_VIVO';
  for (const m of room.managers) m.ready = false;
  return true;
}

export function applyMonthlyFinancialClosing(room: RoomState): void {
  for (const club of Object.values(room.clubs)) {
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    const playerAnnualPayroll = clubPlayers.reduce((sum, p) => sum + p.wage, 0);
    const staffAnnualPayroll = (club.staff ?? []).reduce((sum, s) => sum + s.wage, 0);
    const monthlyPayroll = Math.round((playerAnnualPayroll + staffAnnualPayroll) / 12);

    // Commercial & TV revenue roughly offsets baseline club operations
    const monthlyTvRevenue = Math.round((club.wageBudget / 12) * 0.92 + club.stadiumCapacity * 38);
    club.cash = Math.max(0, club.cash + monthlyTvRevenue - monthlyPayroll);

    if (club.managerId) {
      const netFlow = monthlyTvRevenue - monthlyPayroll;
      room.news.unshift({
        id: `news-fin-${club.id}-${room.currentDate}`,
        timestamp: Date.now(),
        type: 'LIGA',
        text: `FECHAMENTO MENSAL (${club.shortName}): Folha (1/12 anual) de R$ ${(monthlyPayroll / 1_000_000).toFixed(2).replace('.', ',')}M · Saldo líquido ${netFlow >= 0 ? '+' : '-'}R$ ${(Math.abs(netFlow) / 1_000_000).toFixed(2).replace('.', ',')}M.`,
      });
    }

    for (const p of clubPlayers) {
      p.marketValue = recalculateDynamicMarketValue(p, club.leagueId);
    }
  }
  room.news = room.news.slice(0, 40);
}

export function startRoundMatches(
  room: RoomState,
  opts?: { onlyDueByDate?: boolean }
): void {
  const onlyDue = Boolean(opts?.onlyDueByDate);

  // If user clicked "Ir p/ Jogo" during pre-season or midweek gap, fast-forward cleanly to next matchday
  if (!onlyDue) {
    let safety = 0;
    while (safety < 60) {
      activateStartedLeagues(room);
      const hasDueLeague = Object.values(room.leagues).some((lg) => {
        if (lg.leaguePhase !== 'EM_ANDAMENTO') return false;
        return room.fixtures.some(
          (f) =>
            !f.cupId &&
            f.leagueId === lg.id &&
            f.round === lg.currentRound &&
            !f.played &&
            (!f.scheduledDate || f.scheduledDate <= room.currentDate)
        );
      });
      const hasFriendly = room.friendlies.some(
        (f) => f.status === 'AGENDADO' && !f.played && f.weekRound <= room.currentRound
      );
      if (hasDueLeague || hasFriendly) break;
      advanceOneDay(room);
      if (room.phase === 'AO_VIVO') return;
      safety += 1;
    }
  }

  activateStartedLeagues(room);
  room.liveMatches = {};
  const touchedClubs = new Set<string>();

  if (!room.isFifaBreak) {
    for (const league of Object.values(room.leagues)) {
      if (league.leaguePhase !== 'EM_ANDAMENTO') continue;
      if (league.currentRound < 1 || league.currentRound > league.totalRounds) continue;
      const roundFixtures = room.fixtures.filter(
        (f) =>
          !f.cupId &&
          f.leagueId === league.id &&
          f.round === league.currentRound &&
          !f.played &&
          (!onlyDue || !f.scheduledDate || f.scheduledDate <= room.currentDate)
      );
      for (const fix of roundFixtures) {
        const home = room.clubs[fix.homeClubId];
        const away = room.clubs[fix.awayClubId];
        if (home && away) {
          if (!touchedClubs.has(home.id)) {
            applyLogisticsBeforeMatch(room, home.id);
            touchedClubs.add(home.id);
          }
          if (!touchedClubs.has(away.id)) {
            applyLogisticsBeforeMatch(room, away.id);
            touchedClubs.add(away.id);
          }
          room.liveMatches[fix.id] = createLiveMatch(room, fix.id, home, away);
        }
      }
    }
  }

  for (const friendly of room.friendlies) {
    if (friendly.status !== 'AGENDADO' || friendly.played) continue;
    if (friendly.weekRound > room.currentRound) continue;
    const home = room.clubs[friendly.homeClubId];
    const away = room.clubs[friendly.awayClubId];
    if (home && away) {
      if (!touchedClubs.has(home.id)) {
        applyLogisticsBeforeMatch(room, home.id);
        touchedClubs.add(home.id);
      }
      if (!touchedClubs.has(away.id)) {
        applyLogisticsBeforeMatch(room, away.id);
        touchedClubs.add(away.id);
      }
      room.liveMatches[friendly.id] = createLiveMatch(room, friendly.id, home, away, {
        isFriendly: true,
        tourLocation: friendly.tourLocation,
        weekRound: friendly.weekRound,
      });
    }
  }

  if (Object.keys(room.liveMatches).length === 0) {
    applyWeeklyTrainingAndProgress(room, false);
    return;
  }

  room.phase = 'AO_VIVO';
  for (const m of room.managers) {
    m.ready = false;
  }
}

export function applyWeeklyTrainingAndProgress(room: RoomState, advanceDay: boolean): void {
  const allLeaguesDone = Object.values(room.leagues).every(
    (lg) => lg.leaguePhase === 'ENCERRADA' || lg.currentRound >= lg.totalRounds
  );
  if (allLeaguesDone) {
    room.phase = 'FIM_TEMPORADA';
    return;
  }

  const liveMatchList = Object.values(room.liveMatches);
  const wasCupOnlyRound = liveMatchList.length > 0 && liveMatchList.every((m) => Boolean(m.isCup));
  if (wasCupOnlyRound) {
    room.phase = 'PREPARACAO';
    room.liveMatches = {};
    if (advanceDay) {
      const dt = new Date(`${room.currentDate}T12:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + 1);
      room.currentDate = dt.toISOString().slice(0, 10);
    }
    room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
    for (const m of room.managers) m.ready = false;
    return;
  }

  room.currentRound += 1;
  room.phase = 'PREPARACAO';
  room.liveMatches = {};

  if (advanceDay) {
    const prevMonth = room.currentDate.slice(0, 7);
    const dt = new Date(`${room.currentDate}T12:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 1);
    room.currentDate = dt.toISOString().slice(0, 10);
    if (room.currentDate.slice(0, 7) !== prevMonth) {
      applyMonthlyFinancialClosing(room);
    }
    stepScoutingAndDailyRecovery(room, 2);
  }

  const humanLeagueIds = new Set(
    room.managers
      .map((m) => (m.clubId ? room.clubs[m.clubId]?.leagueId : null))
      .filter(Boolean)
  );

  activateStartedLeagues(room);

  for (const league of Object.values(room.leagues)) {
    if (league.leaguePhase === 'EM_ANDAMENTO') {
      const hasUnplayedCurrent = room.fixtures.some(
        (f) => !f.cupId && f.leagueId === league.id && f.round === league.currentRound && !f.played
      );
      if (!hasUnplayedCurrent) {
        if (league.currentRound < league.totalRounds) {
          league.currentRound += 1;
        } else {
          league.leaguePhase = 'ENCERRADA';
        }
      }
    }

    const prevOpen = league.transferWindowOpen;
    const nextWin = computeTransferWindowStatus(
      league.windowRegion,
      room.currentDate,
      room.transferWindowAlwaysOpen
    );
    league.transferWindowOpen = nextWin.open;
    league.windowLabel = nextWin.label;

    if (prevOpen !== nextWin.open && humanLeagueIds.has(league.id)) {
      room.news.unshift({
        id: `news-win-${league.id}-${Date.now()}`,
        timestamp: Date.now(),
        type: 'TRANSFERENCIA',
        text: `${league.name}: ${nextWin.open ? 'Janela Aberta' : 'Janela Fechada'} (${nextWin.label}).`,
      });
    }
  }

  room.daysUntilMatchday = computeDaysUntilNextMatchday(room);

  for (const club of Object.values(room.clubs)) {
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    const intensity = club.trainingIntensity ?? 'MODERADA';
    const auxStaff = club.staff?.find((s) => s.role === 'AUXILIAR_TECNICO');
    const physStaff = club.staff?.find((s) => s.role === 'PREPARADOR_FISICO');
    const medStaff = club.staff?.find((s) => s.role === 'CHEFE_MEDICO');
    const physBonus = physStaff ? (physStaff.attributes.fitnessCoaching - 10) * 0.45 : 0;
    const medInjuryMult = medStaff ? Math.max(0.45, 1 - (medStaff.attributes.fitnessCoaching - 10) * 0.05) : 1;
    const coachGrowthMult = auxStaff ? 1 + (auxStaff.attributes.tacticalCoaching - 10) * 0.035 : 1;

    const intensityFatigue = intensity === 'INTENSA' ? 11 : intensity === 'MODERADA' ? 4 : -6;
    const intensityGrowth =
      (intensity === 'INTENSA' ? 1.35 : intensity === 'MODERADA' ? 1.0 : 0.65) * coachGrowthMult;
    const teamRecovery =
      (club.training === 'DESCANSO' ? 28 : club.training === 'FISICO' ? 12 : 17) + Math.round(physBonus);

    for (const p of clubPlayers) {
      if (p.suspendedMatches > 0) p.suspendedMatches -= 1;
      if (p.injuredMatches > 0) p.injuredMatches -= 1;

      const ind = p.individualTraining ?? 'PADRAO';
      const indRecovery = ind === 'REGENERATIVO' ? 12 : 0;
      const baseFatigueDrop = club.training === 'DESCANSO' ? -18 : -9;

      p.stamina = Math.max(40, Math.min(100, p.stamina + teamRecovery + indRecovery - (intensity === 'INTENSA' ? 6 : 0)));
      p.fatigue = Math.max(0, Math.min(100, (p.fatigue ?? 12) + baseFatigueDrop + intensityFatigue - (ind === 'REGENERATIVO' ? 8 : 0) - Math.round(physBonus * 0.6)));
      p.sharpness = Math.max(
        45,
        Math.min(
          99,
          (p.sharpness ?? 75) +
            (club.training === 'DESCANSO' ? -3 : intensity === 'INTENSA' ? 4 : 2)
        )
      );

      if (club.managerId && p.fatigue > 80 && intensity === 'INTENSA' && p.injuredMatches === 0 && Math.random() < 0.08 * medInjuryMult) {
        p.injuredMatches = 1;
        room.news.unshift({
          id: `news-inj-${p.id}-${Date.now()}`,
          timestamp: Date.now(),
          type: 'LIGA',
          text: `DEPARTAMENTO MÉDICO (${club.shortName}): ${p.name} sentiu sobrecarga muscular no treino intenso e desfalca por 1 semana.`,
        });
      }

      const hiddenCeiling = Math.min(p.pot, Math.round((p.hiddenPotential ?? p.pot * 2) / 2));
      const growthChance =
        (p.age <= 22 ? 0.36 : p.age <= 27 ? 0.16 : 0.04) * intensityGrowth;
      if (Math.random() < growthChance && p.ovr < hiddenCeiling) {
        const focus = ind !== 'PADRAO' && ind !== 'REGENERATIVO' ? ind : club.training;
        if (focus === 'FINALIZACAO') {
          p.attributes.shooting = Math.min(99, p.attributes.shooting + 1);
          if (p.fmAttributes) p.fmAttributes.finishing = Math.min(20, p.fmAttributes.finishing + 1);
        } else if (focus === 'DEFESA') {
          p.attributes.defending = Math.min(99, p.attributes.defending + 1);
          if (p.fmAttributes) p.fmAttributes.tackling = Math.min(20, p.fmAttributes.tackling + 1);
        } else if (focus === 'FISICO') {
          p.attributes.physical = Math.min(99, p.attributes.physical + 1);
          p.attributes.pace = Math.min(99, p.attributes.pace + 1);
          if (p.fmAttributes) {
            p.fmAttributes.pace = Math.min(20, p.fmAttributes.pace + 1);
            p.fmAttributes.stamina = Math.min(20, p.fmAttributes.stamina + 1);
          }
        } else if (focus === 'POSSE' || focus === 'TECNICA' || focus === 'TATICO' || focus === 'BOLAS_PARADAS') {
          p.attributes.passing = Math.min(99, p.attributes.passing + 1);
          p.attributes.dribbling = Math.min(99, p.attributes.dribbling + 1);
          if (p.fmAttributes) {
            p.fmAttributes.passing = Math.min(20, p.fmAttributes.passing + 1);
            p.fmAttributes.vision = Math.min(20, p.fmAttributes.vision + 1);
          }
        }
        p.ovr = Math.min(p.pot, p.ovr + 1);
      } else if (p.age >= 33 && Math.random() < 0.12) {
        p.attributes.pace = Math.max(40, p.attributes.pace - 1);
        if (p.fmAttributes) {
          p.fmAttributes.pace = Math.max(1, p.fmAttributes.pace - 1);
          p.fmAttributes.stamina = Math.max(1, p.fmAttributes.stamina - 1);
        }
        p.ovr = Math.max(60, p.ovr - 1);
      }
    }

    if (!club.managerId) {
      const regSet = new Set(club.registeredPlayerIds);
      const league = room.leagues[club.leagueId];
      const eligible = clubPlayers.filter(
        (p) => regSet.has(p.id) || (league?.registration.u21Exempt && p.age <= 21)
      );
      const picked = autoPickLineup(eligible.length >= 11 ? eligible : clubPlayers, club.formation);
      club.lineupIds = picked.lineupIds;
      club.benchIds = picked.benchIds;
    }
  }

  publishWeeklyPressDigest(room);

  for (const m of room.managers) {
    m.ready = false;
    if (m.clubId === null) {
      m.jobOffers = generateJobOffersForManager(room, m);
    }
  }
}

export function advanceOneDay(room: RoomState): { playersTouchedAll: boolean; touchedClubIds: string[] } {
  if (room.phase !== 'PREPARACAO') return { playersTouchedAll: false, touchedClubIds: [] };

  const prevMonth = room.currentDate.slice(0, 7);
  const dt = new Date(`${room.currentDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  room.currentDate = dt.toISOString().slice(0, 10);

  let playersTouchedAll = false;
  if (room.currentDate.slice(0, 7) !== prevMonth) {
    applyMonthlyFinancialClosing(room);
    playersTouchedAll = true;
  }

  const pendingOffersBefore = room.offers.filter(
    (o) => o.status === 'AGUARDANDO_CLUBE' || o.status === 'NEGOCIANDO_JOGADOR'
  ).length;
  resolveCompetitiveMarketBids(room);
  const pendingOffersAfter = room.offers.filter(
    (o) => o.status === 'AGUARDANDO_CLUBE' || o.status === 'NEGOCIANDO_JOGADOR'
  ).length;
  if (pendingOffersBefore !== pendingOffersAfter) {
    playersTouchedAll = true;
  }

  const touchedClubIds = stepScoutingAndDailyRecovery(room, 1, {
    humanOnly: !playersTouchedAll,
  });

  activateStartedLeagues(room);

  for (const league of Object.values(room.leagues)) {
    const win = computeTransferWindowStatus(
      league.windowRegion,
      room.currentDate,
      room.transferWindowAlwaysOpen
    );
    league.transferWindowOpen = win.open;
    league.windowLabel = win.label;
  }

  const todayEvents = (room.calendarEvents ?? []).filter((e) => e.date === room.currentDate);
  const fifaEv = todayEvents.find((e) => e.type === 'DATA_FIFA');
  room.isFifaBreak = Boolean(fifaEv);
  room.fifaBreakLabel = fifaEv?.label;

  if (todayEvents.some((e) => e.type === 'FORNADA_JOVENS')) {
    runAnnualYouthIntake(room);
    playersTouchedAll = true;
  }

  const cupEventMap: Partial<Record<string, CupCategory>> = {
    SUPERCOPA: 'SUPERCOPA',
    ESTADUAL: 'ESTADUAL',
    COPA_LIGA: 'COPA_LIGA',
    COPA_NACIONAL: 'COPA_NACIONAL',
    COPA_CONTINENTAL: 'CONTINENTAL',
  };
  const cupEv = todayEvents.find((e) => Boolean(cupEventMap[e.type]));
  if (cupEv) {
    const cat = cupEventMap[cupEv.type]!;
    const startedCup = startCupRoundMatches(room, cat, cupEv.cupStage);
    if (startedCup) {
      room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
      for (const m of room.managers) m.ready = false;
      return { playersTouchedAll: true, touchedClubIds };
    }
  }

  const hasDueScheduledFixture =
    !room.isFifaBreak &&
    Object.values(room.leagues).some((lg) => {
      if (lg.leaguePhase !== 'EM_ANDAMENTO') return false;
      return room.fixtures.some(
        (f) =>
          !f.cupId &&
          f.leagueId === lg.id &&
          f.round === lg.currentRound &&
          !f.played &&
          Boolean(f.scheduledDate && f.scheduledDate <= room.currentDate)
      );
    });

  const hasDueFriendly = room.friendlies.some(
    (f) => f.status === 'AGENDADO' && !f.played && f.weekRound <= room.currentRound
  );

  if (hasDueScheduledFixture || hasDueFriendly) {
    startRoundMatches(room, { onlyDueByDate: !hasDueFriendly });
    room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
    return { playersTouchedAll: true, touchedClubIds };
  }

  room.daysUntilMatchday = computeDaysUntilNextMatchday(room);
  for (const m of room.managers) {
    m.ready = false;
  }
  return { playersTouchedAll, touchedClubIds };
}

export function startNewSeason(room: RoomState): void {
  const preset = room.seasonStartPreset ?? 'EUROPA_JUL';
  const prevSeasonLabel = `${2025 + room.season}/${String((2026 + room.season) % 100).padStart(2, '0')}`;
  room.season += 1;
  room.currentRound = 0;
  room.phase = 'PREPARACAO';
  room.liveMatches = {};
  room.isFifaBreak = false;
  room.fifaBreakLabel = undefined;
  const seasonYear = 2025 + room.season;
  room.currentDate = preset === 'BRASIL_JAN' ? `${seasonYear}-12-31` : `${seasonYear}-07-06`;

  for (const p of Object.values(room.players)) {
    if (p.seasonStats.apps > 0 || p.seasonStats.goals > 0) {
      const clubName = p.clubId && room.clubs[p.clubId] ? room.clubs[p.clubId].name : 'Sem Clube';
      p.careerHistory = p.careerHistory ?? [];
      p.careerHistory.push({
        season: prevSeasonLabel,
        clubName,
        apps: p.seasonStats.apps,
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        transferFee: 0,
      });
    }
    p.age = Math.min(41, p.age + 1);
    if (p.contractYears > 1) p.contractYears -= 1;
    p.contractEndYear = seasonYear + p.contractYears;
    p.stamina = 94;
    p.sharpness = 75;
    p.fatigue = 10;
    p.suspendedMatches = 0;
    p.injuredMatches = 0;
    p.seasonStats = { apps: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ratingSum: 0 };
    const lid = p.clubId && room.clubs[p.clubId] ? room.clubs[p.clubId].leagueId : undefined;
    p.marketValue = recalculateDynamicMarketValue(p, lid);
  }

  const fixtures: Fixture[] = [];
  for (const league of Object.values(room.leagues)) {
    league.currentRound = 0;
    league.leaguePhase = 'PRE_TEMPORADA';
    const sched = getLeagueScheduleDates(league.id, seasonYear, preset);
    league.seasonLabel = sched.seasonLabel;
    league.windowOpenDate = sched.windowOpenDate;
    league.preSeasonStartDate = sched.preSeasonStartDate;
    league.seasonStartDate = sched.seasonStartDate;
    league.seasonEndDate = sched.seasonEndDate;

    const win = computeTransferWindowStatus(
      league.windowRegion,
      room.currentDate,
      room.transferWindowAlwaysOpen
    );
    league.transferWindowOpen = win.open;
    league.windowLabel = win.label;

    const leagueClubIds = Object.values(room.clubs)
      .filter((c) => c.leagueId === league.id)
      .map((c) => c.id);
    fixtures.push(
      ...generateDoubleRoundRobin(
        league.id as LeagueId,
        leagueClubIds,
        sched.seasonStartDate,
        sched.seasonEndDate
      )
    );
  }

  const { cups, cupFixtures } = buildInitialCupsAndFixtures(room.clubs);
  room.cups = cups;
  room.fixtures = [...fixtures, ...cupFixtures];
  room.calendarEvents = buildSeasonCalendarEvents(seasonYear, preset);
  room.friendlies = [];
  room.daysUntilMatchday = computeDaysUntilNextMatchday(room);

  for (const club of Object.values(room.clubs)) {
    club.stats = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
    club.boardConfidence = Math.max(65, club.boardConfidence);
    club.budget = Math.round(club.budget * 1.15 + 15_000_000);
  }

  room.news.unshift({
    id: `news-season-${Date.now()}`,
    timestamp: Date.now(),
    type: 'LIGA',
    text: `NOVA TEMPORADA ${seasonYear}/${(seasonYear + 1) % 100}: Copas, Datas FIFA e Fornada de Jovens agendadas no calendário de 365 dias!`,
  });
}

function hashId(raw: string): number {
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getPlayerBucketId(
  player: Player | undefined,
  clubs: RoomState['clubs']
): string {
  if (!player) return 'FREE_AGENTS_0';
  if (!player.clubId || !clubs[player.clubId]) {
    return `FREE_AGENTS_${hashId(player.id) % 24}`;
  }
  const club = clubs[player.clubId];
  return `${club.leagueId}_${hashId(club.id) % 6}`;
}

export function partitionPlayersByBucket(
  players: Record<string, Player>,
  clubs: RoomState['clubs']
): Record<string, Record<string, Player>> {
  const buckets: Record<string, Record<string, Player>> = {};
  for (const p of Object.values(players)) {
    const bucket = getPlayerBucketId(p, clubs);
    if (!buckets[bucket]) buckets[bucket] = {};
    buckets[bucket][p.id] = p;
  }
  return buckets;
}
