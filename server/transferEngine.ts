import type {
  BoardExpectation,
  Club,
  Formation,
  FriendlyMatch,
  JobOffer,
  LeagueId,
  LeagueInfo,
  ManagerPresence,
  MatchLogistics,
  Mentality,
  PassingStyle,
  Player,
  Position,
  PreferredFoot,
  Pressing,
  RoomState,
  SquadRole,
  SquadTier,
  StaffMember,
  TacticalInstructions,
  TrainingFocus,
  TrainingIntensity,
  TransferOffer,
} from '../shared/types.ts';
import {
  computeRegistrationStats,
  deriveFmAttributes,
  deriveSecondaryPosition,
} from '../shared/types.ts';
import {
  deriveReleaseClause,
  pickAgentName,
} from '../shared/databaseGenerator.ts';
import { autoPickLineup, buildDefaultTactics } from './seedData.ts';
import {
  publishClubHireReaction,
  publishLogisticsFanReaction,
  publishTransferMediaAndSocial,
} from './mediaEngine.ts';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatBRL(val: number): string {
  if (val >= 1_000_000) {
    return `R$ ${(val / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (val >= 1_000) {
    return `R$ ${Math.round(val / 1_000)} mil`;
  }
  return `R$ ${val}`;
}

export function scoutPlayer(
  room: RoomState,
  clubId: string,
  playerId: string
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  const player = room.players[playerId];
  if (!club || !player) return { ok: false, error: 'Clube ou jogador inválido.' };
  if (club.scoutedPlayerIds.includes(playerId)) return { ok: true };

  club.scoutingTasks = club.scoutingTasks ?? [];
  if (club.scoutingTasks.some((t) => t.playerId === playerId)) {
    return { ok: false, error: `Olheiro já está observando ${player.name}. Avance os dias em "Continuar".` };
  }

  const scoutCost = 150_000;
  if (club.cash < scoutCost) {
    return { ok: false, error: 'Caixa insuficiente para enviar olheiro (R$ 150 mil).' };
  }
  club.cash -= scoutCost;
  const targetClub = player.clubId ? room.clubs[player.clubId] : null;
  const sameLeague = targetClub && targetClub.leagueId === club.leagueId;
  const chiefScout = club.staff?.find((s) => s.role === 'OLHEIRO_CHEFE');
  const scoutSkill = chiefScout
    ? Math.round((chiefScout.attributes.judgingAbility + chiefScout.attributes.judgingPotential) / 2)
    : 11;
  const totalDays = scoutSkill >= 17 ? 1 : scoutSkill >= 13 ? 2 : 3;

  if (sameLeague || player.clubId === null) {
    club.scoutedPlayerIds.push(playerId);
  } else {
    club.scoutingTasks.push({
      playerId,
      daysRemaining: totalDays,
      totalDays,
      startedAt: Date.now(),
    });
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'TRANSFERENCIA',
      text: `OLHEIRO (${club.shortName}): Observação iniciada em ${player.name}. Relatório completo em ${totalDays} dia(s).`,
    });
    room.news = room.news.slice(0, 40);
  }
  return { ok: true };
}

export function togglePlayerSquadTier(
  room: RoomState,
  clubId: string,
  playerId: string,
  targetTier: SquadTier
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  const player = room.players[playerId];
  if (!club || !player || player.clubId !== clubId) {
    return { ok: false, error: 'Jogador não pertence ao clube.' };
  }
  if ((player.squadTier ?? 'PRINCIPAL') === targetTier) {
    return { ok: true };
  }

  if (targetTier === 'BASE') {
    if (player.age > 23) {
      return { ok: false, error: `${player.name} tem ${player.age} anos e excede o limite Sub-23 da Base.` };
    }
    const seniorCount = Object.values(room.players).filter(
      (p) => p.clubId === clubId && (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL' && p.id !== playerId
    ).length;
    if (seniorCount < 16) {
      return { ok: false, error: 'Mantenha ao menos 16 atletas na Equipe Principal antes de descer alguém.' };
    }
    player.squadTier = 'BASE';
    club.lineupIds = club.lineupIds.filter((id) => id !== playerId);
    club.benchIds = club.benchIds.filter((id) => id !== playerId);
    if (club.lineupIds.length < 11) {
      const clubPlayers = Object.values(room.players).filter((p) => p.clubId === clubId);
      const picked = autoPickLineup(clubPlayers, club.formation);
      club.lineupIds = picked.lineupIds;
      club.benchIds = picked.benchIds;
    }
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'BASE',
      text: `BASE (${club.shortName}): ${player.name} desceu para treinar e ganhar minutos no Sub-20/23.`,
    });
  } else {
    player.squadTier = 'PRINCIPAL';
    tryAutoRegister(room, club, player.id);
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'BASE',
      text: `PROMOÇÃO DA BASE (${club.shortName}): ${player.name} (${player.age} anos, ${player.position}) foi promovido ao Elenco Principal!`,
    });
  }
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

export function togglePlayerRegistration(
  room: RoomState,
  clubId: string,
  playerId: string
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  const player = room.players[playerId];
  if (!club || !player || player.clubId !== clubId) {
    return { ok: false, error: 'Jogador não pertence ao clube.' };
  }
  const league = room.leagues[club.leagueId];
  if (!league) return { ok: false, error: 'Liga não encontrada.' };

  const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
  const currentlyReg = club.registeredPlayerIds.includes(playerId);

  if (currentlyReg) {
    club.registeredPlayerIds = club.registeredPlayerIds.filter((id) => id !== playerId);
    const isExempt = league.registration.u21Exempt && player.age <= 21;
    if (!isExempt) {
      club.lineupIds = club.lineupIds.filter((id) => id !== playerId);
      club.benchIds = club.benchIds.filter((id) => id !== playerId);
    }
    return { ok: true };
  }

  const candidateIds = [...club.registeredPlayerIds, playerId];
  const stats = computeRegistrationStats(league.registration, clubPlayers, candidateIds);

  if (!stats.withinMaxRegistered) {
    return {
      ok: false,
      error: `Limite de inscritos atingido (${league.registration.maxRegistered} jogadores na ${league.name}). Desinscreva outro atleta antes.`,
    };
  }
  if (!stats.withinMinHomegrown) {
    return {
      ok: false,
      error: `Regra da ${league.name}: reserve vagas para no mínimo ${league.registration.minHomegrown} jogadores formados no país (Homegrown).`,
    };
  }
  if (!stats.withinMaxForeigners) {
    return {
      ok: false,
      error: `Limite de estrangeiros atingido (máx. ${league.registration.maxForeigners} fora de ${league.registration.domesticNationality}).`,
    };
  }

  club.registeredPlayerIds = candidateIds;
  return { ok: true };
}

export function validateLineupRegistration(
  room: RoomState,
  club: Club,
  lineupIds: string[]
): { ok: boolean; error?: string } {
  const league = room.leagues[club.leagueId];
  if (!league) return { ok: true };

  const regSet = new Set(club.registeredPlayerIds);
  let matchForeigners = 0;
  const maxMatchForeigners = league.registration.maxMatchForeigners;

  for (const pid of lineupIds) {
    const p = room.players[pid];
    if (!p || p.clubId !== club.id) continue;
    const isExempt = league.registration.u21Exempt && p.age <= 21;
    if (!isExempt && !regSet.has(pid)) {
      return {
        ok: false,
        error: `${p.name} não está inscrito na ${league.name}. Inscreva o atleta antes de escalar.`,
      };
    }
    const isDom =
      p.isHomegrown === true ||
      p.nationality.toLowerCase() === league.registration.domesticNationality.toLowerCase();
    if (!isDom) matchForeigners += 1;
  }

  if (maxMatchForeigners && matchForeigners > maxMatchForeigners) {
    return {
      ok: false,
      error: `Regra da ${league.name}: máximo de ${maxMatchForeigners} estrangeiros relacionados na escalação (atual: ${matchForeigners}).`,
    };
  }
  return { ok: true };
}

export function submitTransferOffer(
  room: RoomState,
  params: {
    playerId: string;
    fromClubId: string;
    fee: number;
    swapPlayerId?: string;
    sellOnPct: number;
    offeredWage: number;
    contractYears: number;
    signingBonus: number;
    role: SquadRole;
  }
): { ok: boolean; offer?: TransferOffer; error?: string } {
  const buyer = room.clubs[params.fromClubId];
  const player = room.players[params.playerId];
  if (!buyer || !player) return { ok: false, error: 'Jogador ou clube não encontrado.' };
  if (player.clubId === buyer.id) return { ok: false, error: 'Este jogador já pertence ao seu clube.' };

  const buyerLeague = room.leagues[buyer.leagueId];
  const windowOpen = buyerLeague ? buyerLeague.transferWindowOpen : true;
  const windowLabel = buyerLeague ? buyerLeague.windowLabel : 'Janela Aberta';

  if (player.clubId !== null && !windowOpen) {
    return {
      ok: false,
      error: `${windowLabel}. Apenas jogadores livres no mercado podem ser contratados agora (ou ative o Modo Livre no Editor).`,
    };
  }

  const totalUpfront = params.fee + params.signingBonus;
  if (totalUpfront > buyer.budget) {
    return { ok: false, error: 'Orçamento de contratações insuficiente para oferta + luvas.' };
  }

  const swapPlayer = params.swapPlayerId ? room.players[params.swapPlayerId] : undefined;
  if (swapPlayer && swapPlayer.clubId !== buyer.id) {
    return { ok: false, error: 'Jogador de troca inválido.' };
  }

  // LaLiga strict salary cap enforcement (annual payroll check)
  if (buyerLeague?.registration.strictSalaryCap) {
    const currentPlayerPayroll = Object.values(room.players)
      .filter((p) => p.clubId === buyer.id)
      .reduce((s, p) => s + p.wage, 0);
    const currentStaffPayroll = (buyer.staff ?? []).reduce((s, st) => s + st.wage, 0);
    const projectedPayroll =
      currentPlayerPayroll + currentStaffPayroll - (swapPlayer?.wage ?? 0) + params.offeredWage;
    if (projectedPayroll > buyer.wageBudget) {
      return {
        ok: false,
        error: `Teto Salarial Rígido (${buyerLeague.name}): folha projetada (${formatBRL(projectedPayroll)}/ano) excede o limite (${formatBRL(buyer.wageBudget)}/ano).`,
      };
    }
  }

  const rivalOffer = room.offers.find(
    (o) =>
      o.playerId === player.id &&
      o.fromClubId !== buyer.id &&
      (o.status === 'AGUARDANDO_CLUBE' ||
        o.status === 'CONTRAPROPOSTA_CLUBE' ||
        o.status === 'NEGOCIANDO_JOGADOR')
  );
  if (rivalOffer) {
    const rivalClub = room.clubs[rivalOffer.fromClubId];
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'TRANSFERENCIA',
      text: `Disputa de mercado! ${buyer.name} entrou na briga com o ${rivalClub?.name ?? 'rival'} por ${player.name}.`,
    });
  }

  const seller = player.clubId ? room.clubs[player.clubId] : null;

  if (!buyer.scoutedPlayerIds.includes(player.id)) {
    buyer.scoutedPlayerIds.push(player.id);
  }

  const offer: TransferOffer = {
    id: uid('off'),
    playerId: player.id,
    fromClubId: buyer.id,
    toClubId: player.clubId,
    fee: params.fee,
    swapPlayerId: swapPlayer?.id,
    sellOnPct: params.sellOnPct,
    offeredWage: params.offeredWage,
    contractYears: params.contractYears,
    signingBonus: params.signingBonus,
    role: params.role,
    status: 'AGUARDANDO_CLUBE',
    message: '',
    createdAt: Date.now(),
  };

  if (!seller) {
    offer.fee = 0;
    offer.status = 'NEGOCIANDO_JOGADOR';
    offer.message = `${player.name} está livre no mercado e aceitou abrir conversas salariais.`;
    room.offers.unshift(offer);
    return { ok: true, offer };
  }

  // Release clause buyout trigger
  if (player.releaseClause && params.fee >= player.releaseClause) {
    offer.status = 'NEGOCIANDO_JOGADOR';
    offer.message = `Multa rescisória (${formatBRL(player.releaseClause)}) ativada! O ${seller.name} foi obrigado a liberar a conversa direta com ${player.name}.`;
    room.offers.unshift(offer);
    return { ok: true, offer };
  }

  if (seller.managerId) {
    offer.status = 'AGUARDANDO_CLUBE';
    offer.message = `Proposta enviada ao técnico ${seller.managerName} (${seller.shortName}). Aguardando resposta.`;
    room.offers.unshift(offer);
    return { ok: true, offer };
  }

  const swapVal = swapPlayer ? swapPlayer.marketValue * 0.85 : 0;
  const effectiveOffer =
    params.fee +
    swapVal +
    (params.sellOnPct > 0 ? player.marketValue * (params.sellOnPct / 200) : 0);
  const targetPrice = player.askingPrice || Math.round(player.marketValue * 1.15);

  if (effectiveOffer >= targetPrice * 0.94) {
    offer.status = 'NEGOCIANDO_JOGADOR';
    offer.message = `${seller.name} aceitou a proposta de transferência! Negocie agora o salário anual com ${player.name}.`;
  } else if (effectiveOffer >= targetPrice * 0.72) {
    const counter = Math.round((targetPrice * 0.98 - swapVal) / 100_000) * 100_000;
    offer.status = 'CONTRAPROPOSTA_CLUBE';
    offer.counterFee = Math.max(params.fee + 500_000, counter);
    offer.message = `${seller.name} recusou o valor inicial, mas fez contraproposta de ${formatBRL(offer.counterFee)}.`;
  } else {
    offer.status = 'RECUSADA';
    offer.message = `${seller.name} considerou a oferta muito abaixo do valor de mercado de ${player.name}.`;
  }

  room.offers.unshift(offer);
  return { ok: true, offer };
}

export function respondToClubOffer(
  room: RoomState,
  clubId: string,
  offerId: string,
  decision: 'ACEITAR' | 'RECUSAR' | 'CONTRAPROPOSTA',
  counterFee?: number
): { ok: boolean; error?: string } {
  const offer = room.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, error: 'Proposta não encontrada.' };

  const player = room.players[offer.playerId];
  const buyer = room.clubs[offer.fromClubId];
  const seller = offer.toClubId ? room.clubs[offer.toClubId] : null;

  if (offer.toClubId === clubId && offer.status === 'AGUARDANDO_CLUBE') {
    if (decision === 'ACEITAR') {
      offer.status = 'NEGOCIANDO_JOGADOR';
      offer.message = `${seller?.name} aceitou liberar ${player.name}! Aguardando acordo salarial com o jogador.`;
      return { ok: true };
    }
    if (decision === 'RECUSAR') {
      offer.status = 'RECUSADA';
      offer.message = `${seller?.name} recusou a proposta por ${player.name}.`;
      return { ok: true };
    }
    if (decision === 'CONTRAPROPOSTA' && counterFee && counterFee > 0) {
      offer.status = 'CONTRAPROPOSTA_CLUBE';
      offer.counterFee = counterFee;
      offer.message = `${seller?.name} pediu ${formatBRL(counterFee)} por ${player.name}.`;
      return { ok: true };
    }
  }

  if (offer.fromClubId === clubId && offer.status === 'CONTRAPROPOSTA_CLUBE') {
    if (decision === 'ACEITAR' && offer.counterFee !== undefined) {
      if (offer.counterFee + offer.signingBonus > buyer.budget) {
        return { ok: false, error: 'Orçamento insuficiente para aceitar a contraproposta.' };
      }
      offer.fee = offer.counterFee;
      offer.status = 'NEGOCIANDO_JOGADOR';
      offer.message = `Acordo fechado entre clubes por ${formatBRL(offer.fee)}! Negocie o contrato com ${player.name}.`;
      return { ok: true };
    }
    if (decision === 'RECUSAR') {
      offer.status = 'CANCELADA';
      offer.message = `${buyer.name} encerrou as negociações por ${player.name}.`;
      return { ok: true };
    }
  }

  return { ok: false, error: 'Ação não permitida no estágio atual da proposta.' };
}

export function negotiatePlayerContract(
  room: RoomState,
  clubId: string,
  offerId: string,
  params: {
    offeredWage: number;
    contractYears: number;
    signingBonus: number;
    role: SquadRole;
  }
): { ok: boolean; status?: string; error?: string } {
  const offer = room.offers.find((o) => o.id === offerId && o.fromClubId === clubId);
  if (!offer || offer.status !== 'NEGOCIANDO_JOGADOR') {
    return { ok: false, error: 'Negociação salarial indisponível.' };
  }

  const buyer = room.clubs[clubId];
  const player = room.players[offer.playerId];
  if (!buyer || !player) return { ok: false, error: 'Dados inválidos.' };

  if (offer.fee + params.signingBonus > buyer.budget) {
    return { ok: false, error: 'Orçamento insuficiente para taxa + luvas.' };
  }

  const buyerLeague = room.leagues[buyer.leagueId];
  if (buyerLeague?.registration.strictSalaryCap) {
    const currentPayroll =
      Object.values(room.players)
        .filter((p) => p.clubId === buyer.id)
        .reduce((s, p) => s + p.wage, 0) +
      (buyer.staff ?? []).reduce((s, st) => s + st.wage, 0);
    const swapOut = offer.swapPlayerId ? (room.players[offer.swapPlayerId]?.wage ?? 0) : 0;
    if (currentPayroll - swapOut + params.offeredWage > buyer.wageBudget) {
      return {
        ok: false,
        error: `Teto salarial de ${buyerLeague.name} excedido (${formatBRL(buyer.wageBudget)}/ano).`,
      };
    }
  }

  offer.offeredWage = params.offeredWage;
  offer.contractYears = params.contractYears;
  offer.signingBonus = params.signingBonus;
  offer.role = params.role;

  const roleExpectation = player.ovr >= 83 ? 'TITULAR' : player.age <= 21 ? 'PROMESSA' : 'ROTACAO';
  const rolePenalty = roleExpectation === 'TITULAR' && params.role !== 'TITULAR' ? 1.25 : 1.0;
  const desiredWage = Math.round((player.wage * 1.05 * rolePenalty) / 50_000) * 50_000;
  const effectiveWage =
    params.offeredWage + Math.round(params.signingBonus / Math.max(1, params.contractYears));

  if (effectiveWage >= desiredWage * 0.94) {
    completeTransfer(room, offer);
    return { ok: true, status: 'CONCLUIDA' };
  } else if (effectiveWage >= desiredWage * 0.72) {
    offer.counterWage = desiredWage;
    offer.message = `${player.name} e ${player.agentName ?? 'seu empresário'} pedem salário de ${formatBRL(desiredWage)}/ano${rolePenalty > 1 ? ' (ou status de Titular Absoluto)' : ''}.`;
    return { ok: true, status: 'NEGOCIANDO_JOGADOR' };
  } else {
    offer.status = 'RECUSADA';
    offer.message = `${player.name} rejeitou os termos salariais por considerá-los muito baixos.`;
    return { ok: true, status: 'RECUSADA' };
  }
}

function tryAutoRegister(room: RoomState, club: Club, playerId: string): boolean {
  const league = room.leagues[club.leagueId];
  if (!league) {
    if (!club.registeredPlayerIds.includes(playerId)) club.registeredPlayerIds.push(playerId);
    return true;
  }
  const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
  const candidate = [...new Set([...club.registeredPlayerIds, playerId])];
  const stats = computeRegistrationStats(league.registration, clubPlayers, candidate);
  if (stats.withinMaxRegistered && stats.withinMaxForeigners && stats.withinMinHomegrown) {
    club.registeredPlayerIds = candidate;
    return true;
  }
  return false;
}

function completeTransfer(room: RoomState, offer: TransferOffer): void {
  const buyer = room.clubs[offer.fromClubId];
  const seller = offer.toClubId ? room.clubs[offer.toClubId] : null;
  const player = room.players[offer.playerId];
  const swapPlayer = offer.swapPlayerId ? room.players[offer.swapPlayerId] : undefined;

  const totalSpent = offer.fee + offer.signingBonus;
  buyer.budget -= totalSpent;
  buyer.cash -= totalSpent;

  if (seller) {
    seller.budget += offer.fee;
    seller.cash += offer.fee;
    seller.lineupIds = seller.lineupIds.filter((id) => id !== player.id);
    seller.benchIds = seller.benchIds.filter((id) => id !== player.id);
    seller.registeredPlayerIds = seller.registeredPlayerIds.filter((id) => id !== player.id);

    if (swapPlayer) {
      buyer.lineupIds = buyer.lineupIds.filter((id) => id !== swapPlayer.id);
      buyer.benchIds = buyer.benchIds.filter((id) => id !== swapPlayer.id);
      buyer.registeredPlayerIds = buyer.registeredPlayerIds.filter((id) => id !== swapPlayer.id);
      swapPlayer.clubId = seller.id;
      swapPlayer.squadTier = 'PRINCIPAL';
      swapPlayer.transferListed = false;
      tryAutoRegister(room, seller, swapPlayer.id);
      const sellerPlayers = Object.values(room.players).filter((p) => p.clubId === seller.id);
      const picked = autoPickLineup(sellerPlayers, seller.formation);
      seller.lineupIds = picked.lineupIds;
      seller.benchIds = picked.benchIds;
    } else if (seller.lineupIds.length < 11) {
      const sellerPlayers = Object.values(room.players).filter((p) => p.clubId === seller.id);
      const picked = autoPickLineup(sellerPlayers, seller.formation);
      seller.lineupIds = picked.lineupIds;
      seller.benchIds = picked.benchIds;
    }
  }

  player.clubId = buyer.id;
  player.squadTier = 'PRINCIPAL';
  player.wage = offer.offeredWage;
  player.contractYears = offer.contractYears;
  player.contractEndYear = 2025 + room.season + offer.contractYears;
  player.releaseClause = deriveReleaseClause(player.marketValue, player.ovr, buyer.leagueId);
  player.transferListed = false;
  player.askingPrice = Math.round((player.marketValue * 1.2) / 100_000) * 100_000;
  player.morale = Math.min(99, player.morale + 10);

  const seasonStr = `${2025 + room.season}/${String((2026 + room.season) % 100).padStart(2, '0')}`;
  player.careerHistory = [
    ...(player.careerHistory ?? []),
    {
      season: seasonStr,
      clubName: buyer.name,
      apps: 0,
      goals: 0,
      assists: 0,
      transferFee: offer.fee,
    },
  ];

  const autoRegistered = tryAutoRegister(room, buyer, player.id);

  if (buyer.benchIds.length < 7 && !buyer.lineupIds.includes(player.id)) {
    buyer.benchIds.push(player.id);
  }

  offer.status = 'CONCLUIDA';
  offer.message = autoRegistered
    ? `Transferência oficializada! ${player.name} já foi inscrito pelo ${buyer.name}.`
    : `Transferência oficializada! Atenção: ${player.name} excede o limite de inscritos/estrangeiros e precisa ser inscrito na aba Elenco & Tática.`;

  for (const other of room.offers) {
    if (
      other.id !== offer.id &&
      other.playerId === player.id &&
      (other.status === 'AGUARDANDO_CLUBE' ||
        other.status === 'CONTRAPROPOSTA_CLUBE' ||
        other.status === 'NEGOCIANDO_JOGADOR')
    ) {
      other.status = 'CANCELADA';
      other.message = `${player.name} assinou com o ${buyer.name}.`;
    }
  }

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'TRANSFERENCIA',
    text: `OFICIAL: ${buyer.name} contrata ${player.name}${seller ? ` junto ao ${seller.name}` : ' sem custos'}${offer.fee > 0 ? ` por ${formatBRL(offer.fee)}` : ''}!`,
  });
  room.news = room.news.slice(0, 40);
  publishTransferMediaAndSocial(room, buyer, seller, player, offer.fee);
}

// --- Career: Hiring, Firing, Job Offers & Applications ---
function requiredReputationForClub(exp: BoardExpectation): number {
  switch (exp) {
    case 'TITULO':
      return 68;
    case 'CONTINENTAL':
      return 52;
    case 'MEIO_TABELA':
      return 35;
    case 'PERMANENCIA':
      return 15;
  }
}

export function generateJobOffersForManager(
  room: RoomState,
  manager: ManagerPresence
): JobOffer[] {
  const candidates = Object.values(room.clubs).filter((c) => {
    if (c.managerId) return false;
    const req = requiredReputationForClub(c.expectation);
    return manager.reputation >= req - 8;
  });

  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, 4);
  return shuffled.map((club) => {
    const league = room.leagues[club.leagueId];
    const wageBase =
      club.expectation === 'TITULO'
        ? 11_400_000
        : club.expectation === 'CONTINENTAL'
          ? 7_400_000
          : club.expectation === 'MEIO_TABELA'
            ? 4_500_000
            : 2_600_000;
    return {
      id: uid('job'),
      clubId: club.id,
      leagueId: club.leagueId,
      wage: wageBase,
      expectation: club.expectation,
      message: `A diretoria do ${club.name} (${league?.name ?? ''}) convidou você para assumir o comando técnico.`,
      createdAt: Date.now(),
    };
  });
}

// --- Coaching Staff & "Minha Equipe Fixa" ---
export function hireStaffMember(
  room: RoomState,
  clubId: string,
  staffId: string
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  if (!club) return { ok: false, error: 'Clube inválido.' };
  const pool = room.freeAgentStaff ?? [];
  const idx = pool.findIndex((s) => s.id === staffId);
  if (idx === -1) return { ok: false, error: 'Profissional não disponível no mercado.' };

  const target = pool[idx];
  const signingCost = Math.round(target.wage * 0.15);
  if (club.cash < signingCost) {
    return { ok: false, error: `Caixa insuficiente para multa/luvas de contratação (${formatBRL(signingCost)}).` };
  }

  club.staff = club.staff ?? [];
  const existingIdx = club.staff.findIndex((s) => s.role === target.role);
  if (existingIdx !== -1) {
    const oldStaff = club.staff[existingIdx];
    oldStaff.clubId = null;
    oldStaff.loyalToManagerId = null;
    pool.push(oldStaff);
    club.staff.splice(existingIdx, 1);
  }

  pool.splice(idx, 1);
  target.clubId = club.id;
  club.staff.push(target);
  club.cash -= signingCost;
  room.freeAgentStaff = pool;

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'STAFF',
    text: `COMISSÃO TÉCNICA (${club.shortName}): ${target.name} foi contratado para a equipe técnica.`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

export function toggleLoyalStaff(
  room: RoomState,
  managerId: string,
  staffId: string
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  if (!manager || !manager.clubId) {
    return { ok: false, error: 'Assuma um clube para definir sua Equipe Fixa.' };
  }
  const club = room.clubs[manager.clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };

  const member = (club.staff ?? []).find((s) => s.id === staffId);
  if (!member) return { ok: false, error: 'Membro não pertence à comissão técnica atual.' };

  const loyalIds = [...(manager.loyalStaffIds ?? [])];
  const existsIdx = loyalIds.indexOf(staffId);

  if (existsIdx !== -1) {
    loyalIds.splice(existsIdx, 1);
    member.loyalToManagerId = null;
  } else {
    if (loyalIds.length >= 3) {
      return { ok: false, error: 'Limite de 3 profissionais na sua Equipe Fixa atingido.' };
    }
    loyalIds.push(staffId);
    member.loyalToManagerId = manager.id;
  }

  manager.loyalStaffIds = loyalIds;
  manager.loyalStaffSnapshot = (club.staff ?? [])
    .filter((s) => loyalIds.includes(s.id))
    .map((s) => structuredClone(s));

  return { ok: true };
}

function relocateLoyalStaffToClub(
  room: RoomState,
  manager: ManagerPresence,
  newClub: Club
): void {
  const loyalStaff = manager.loyalStaffSnapshot ?? [];
  if (loyalStaff.length === 0) return;

  newClub.staff = newClub.staff ?? [];
  room.freeAgentStaff = room.freeAgentStaff ?? [];

  let totalBuyout = 0;
  const movedNames: string[] = [];

  for (const stSnapshot of loyalStaff) {
    const buyout = Math.round(stSnapshot.wage * 0.25);
    if (newClub.cash < totalBuyout + buyout) continue;
    totalBuyout += buyout;

    // Remove from any old club if still referenced there
    for (const c of Object.values(room.clubs)) {
      if (c.id !== newClub.id && c.staff) {
        c.staff = c.staff.filter((x) => x.id !== stSnapshot.id);
      }
    }

    // Displace current club staff member in same role
    const sameRoleIdx = newClub.staff.findIndex((x) => x.role === stSnapshot.role);
    if (sameRoleIdx !== -1) {
      const displaced = newClub.staff[sameRoleIdx];
      displaced.clubId = null;
      displaced.loyalToManagerId = null;
      room.freeAgentStaff.push(displaced);
      newClub.staff.splice(sameRoleIdx, 1);
    }

    const relocated: StaffMember = {
      ...structuredClone(stSnapshot),
      clubId: newClub.id,
      loyalToManagerId: manager.id,
    };
    newClub.staff.push(relocated);
    movedNames.push(relocated.name);
  }

  if (movedNames.length > 0) {
    newClub.cash = Math.max(0, newClub.cash - totalBuyout);
    manager.loyalStaffIds = newClub.staff
      .filter((s) => s.loyalToManagerId === manager.id)
      .map((s) => s.id);
    manager.loyalStaffSnapshot = newClub.staff
      .filter((s) => s.loyalToManagerId === manager.id)
      .map((s) => structuredClone(s));
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'STAFF',
      text: `EQUIPE FIXA (${newClub.shortName}): ${manager.name} trouxe ${movedNames.join(', ')} para a nova comissão técnica (${formatBRL(totalBuyout)} de rescisão).`,
    });
  }
}

export function hireManagerToClub(
  room: RoomState,
  manager: ManagerPresence,
  club: Club
): void {
  // Close any active stint safely
  for (const s of manager.careerHistory) {
    if (s.status === 'ATIVO') {
      s.status = 'ENCERRADO';
    }
  }

  // Snapshot loyal staff before detaching old club
  if (manager.clubId && room.clubs[manager.clubId]) {
    const oldClub = room.clubs[manager.clubId];
    if (manager.loyalStaffIds && manager.loyalStaffIds.length > 0 && oldClub.staff) {
      manager.loyalStaffSnapshot = oldClub.staff
        .filter((s) => manager.loyalStaffIds!.includes(s.id))
        .map((s) => structuredClone(s));
    }
    oldClub.managerId = null;
    oldClub.managerName = 'Técnico Interino';
  }

  club.managerId = manager.id;
  club.managerName = manager.name;
  club.boardConfidence = 70;

  manager.clubId = club.id;
  manager.ready = false;
  manager.jobOffers = [];

  const league = room.leagues[club.leagueId];
  manager.careerHistory.unshift({
    id: uid('stint'),
    clubId: club.id,
    clubName: club.name,
    leagueName: league?.name ?? club.leagueId,
    seasonStart: room.season,
    games: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    status: 'ATIVO',
  });

  if (Array.isArray(room.mediaFeed) && room.mediaFeed.length > 0) {
    publishClubHireReaction(room, club, manager.name);
  }
}

export function acceptJobOffer(
  room: RoomState,
  managerId: string,
  offerId: string,
  bringLoyalStaff = false
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  if (!manager) return { ok: false, error: 'Técnico não encontrado.' };

  const offer = manager.jobOffers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, error: 'Proposta de emprego não encontrada.' };

  const club = room.clubs[offer.clubId];
  if (!club) return { ok: false, error: 'Clube inválido.' };
  if (club.managerId && club.managerId !== manager.id) {
    return { ok: false, error: 'Este clube acabou de contratar outro técnico humano.' };
  }

  hireManagerToClub(room, manager, club);
  if (bringLoyalStaff) {
    relocateLoyalStaffToClub(room, manager, club);
  }

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'CARREIRA',
    text: `NOVO COMANDO: ${manager.name} aceitou proposta e é o novo técnico do ${club.name}!`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

export function applyForClubJob(
  room: RoomState,
  managerId: string,
  clubId: string,
  bringLoyalStaff = false
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  const club = room.clubs[clubId];
  if (!manager || !club) return { ok: false, error: 'Dados inválidos.' };
  if (club.managerId && club.managerId !== manager.id) {
    return { ok: false, error: 'Este clube já possui um técnico humano no comando.' };
  }

  const req = requiredReputationForClub(club.expectation);
  if (manager.clubId !== null && manager.reputation < req) {
    return {
      ok: false,
      error: `A diretoria do ${club.name} exige reputação ${req}+ para troca direta (sua reputação: ${manager.reputation}).`,
    };
  }
  if (manager.clubId === null && manager.reputation < req - 10) {
    return {
      ok: false,
      error: `Candidatura recusada: o ${club.name} exige reputação mínima de ${req - 10} (sua atual: ${manager.reputation}).`,
    };
  }

  const prevStint = manager.careerHistory.find((s) => s.status === 'ATIVO');
  if (prevStint) prevStint.status = 'PEDIU_DEMISSAO';

  hireManagerToClub(room, manager, club);
  if (bringLoyalStaff) {
    relocateLoyalStaffToClub(room, manager, club);
  }

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'CARREIRA',
    text: `CONTRATADO: ${manager.name} foi aprovado pela diretoria e assume o ${club.name}.`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

export function resignFromClub(
  room: RoomState,
  managerId: string
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  if (!manager || !manager.clubId) {
    return { ok: false, error: 'Você não está comandando nenhum clube no momento.' };
  }

  const club = room.clubs[manager.clubId];
  const activeStint = manager.careerHistory.find(
    (s) => s.status === 'ATIVO' && s.clubId === manager.clubId
  );
  if (activeStint) {
    activeStint.status = 'PEDIU_DEMISSAO';
  }

  if (club) {
    if (manager.loyalStaffIds && manager.loyalStaffIds.length > 0 && club.staff) {
      manager.loyalStaffSnapshot = club.staff
        .filter((s) => manager.loyalStaffIds!.includes(s.id))
        .map((s) => structuredClone(s));
    }
    club.managerId = null;
    club.managerName = 'Técnico Interino';
    club.boardConfidence = 65;
  }

  manager.clubId = null;
  manager.ready = false;
  manager.jobOffers = generateJobOffersForManager(room, manager);

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'CARREIRA',
    text: `SAÍDA: ${manager.name} pediu demissão do comando do ${club?.name ?? 'clube'}.`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

// --- Database Editor Actions ---
export function editorUpdateClub(
  room: RoomState,
  clubId: string,
  patch: Partial<
    Pick<
      Club,
      | 'name'
      | 'shortName'
      | 'stadiumName'
      | 'stadiumCapacity'
      | 'primaryColor'
      | 'secondaryColor'
      | 'crestUrl'
      | 'budget'
      | 'wageBudget'
      | 'cash'
      | 'expectation'
    >
  >
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };
  Object.assign(club, patch);
  return { ok: true };
}

export function editorUpdateLeague(
  room: RoomState,
  leagueId: LeagueId,
  patch: Partial<LeagueInfo>
): { ok: boolean; error?: string } {
  const league = room.leagues[leagueId];
  if (!league) return { ok: false, error: 'Liga não encontrada.' };
  const { registration, ...rest } = patch;
  Object.assign(league, rest);
  if (registration) {
    league.registration = { ...league.registration, ...registration };
  }
  return { ok: true };
}

export function editorUpdateStaff(
  room: RoomState,
  clubId: string,
  staffMember: StaffMember
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };
  club.staff = club.staff ?? [];
  const idx = club.staff.findIndex((s) => s.id === staffMember.id);
  if (idx !== -1) {
    club.staff[idx] = staffMember;
  } else {
    club.staff.push(staffMember);
  }
  return { ok: true };
}

export function editorUpdatePlayer(
  room: RoomState,
  playerId: string,
  patch: Partial<
    Pick<
      Player,
      | 'name'
      | 'age'
      | 'nationality'
      | 'position'
      | 'ovr'
      | 'pot'
      | 'marketValue'
      | 'wage'
      | 'releaseClause'
      | 'contractEndYear'
      | 'agentName'
      | 'preferredFoot'
      | 'squadTier'
      | 'trait'
      | 'transferListed'
      | 'askingPrice'
    >
  > & {
    attributes?: Partial<Player['attributes']>;
  }
): { ok: boolean; error?: string } {
  const p = room.players[playerId];
  if (!p) return { ok: false, error: 'Jogador não encontrado.' };
  const { attributes, ...rest } = patch;
  Object.assign(p, rest);
  if (attributes) {
    p.attributes = { ...p.attributes, ...attributes };
    p.fmAttributes = deriveFmAttributes(p.position, p.ovr, p.attributes);
  }
  return { ok: true };
}

export function editorMovePlayer(
  room: RoomState,
  playerId: string,
  targetClubId: string | null
): { ok: boolean; error?: string } {
  const p = room.players[playerId];
  if (!p) return { ok: false, error: 'Jogador não encontrado.' };
  if (targetClubId && !room.clubs[targetClubId]) {
    return { ok: false, error: 'Clube de destino inválido.' };
  }

  const oldClubId = p.clubId;
  if (oldClubId && room.clubs[oldClubId]) {
    const oc = room.clubs[oldClubId];
    oc.lineupIds = oc.lineupIds.filter((id) => id !== playerId);
    oc.benchIds = oc.benchIds.filter((id) => id !== playerId);
    oc.registeredPlayerIds = oc.registeredPlayerIds.filter((id) => id !== playerId);
    const remaining = Object.values(room.players).filter(
      (pl) => pl.clubId === oldClubId && pl.id !== playerId
    );
    const picked = autoPickLineup(remaining, oc.formation);
    oc.lineupIds = picked.lineupIds;
    oc.benchIds = picked.benchIds;
  }

  p.clubId = targetClubId;
  p.transferListed = targetClubId === null;
  if (targetClubId && room.clubs[targetClubId]) {
    const nc = room.clubs[targetClubId];
    tryAutoRegister(room, nc, playerId);
    if (nc.lineupIds.length < 11) {
      nc.lineupIds.push(playerId);
    } else if (nc.benchIds.length < 7) {
      nc.benchIds.push(playerId);
    }
  }
  return { ok: true };
}

export function editorCreatePlayer(
  room: RoomState,
  data: {
    name: string;
    age: number;
    nationality: string;
    position: Position;
    ovr: number;
    pot: number;
    clubId: string | null;
    marketValue: number;
    wage: number;
    releaseClause?: number;
    contractEndYear?: number;
    agentName?: string;
    preferredFoot?: PreferredFoot;
    squadTier?: SquadTier;
    trait?: string;
    skipBookkeeping?: boolean;
  }
): { ok: boolean; player?: Player; error?: string } {
  const id = uid('p-ed');
  const ovr = data.ovr;
  const pos = data.position;
  const targetClub = data.clubId ? room.clubs[data.clubId] : null;
  const tier: SquadTier = data.squadTier ?? (data.age <= 21 ? 'BASE' : 'PRINCIPAL');
  const baseAttrs = {
    pace: pos === 'GOL' ? Math.max(40, ovr - 20) : ovr,
    shooting: pos === 'ATA' ? Math.min(99, ovr + 4) : Math.max(35, ovr - 8),
    passing: ovr,
    dribbling: ovr,
    defending: pos === 'ZAG' || pos === 'VOL' ? Math.min(99, ovr + 4) : Math.max(35, ovr - 12),
    physical: ovr,
    gk: pos === 'GOL' ? Math.min(99, ovr + 4) : 20,
  };
  const contractYears = data.clubId
    ? Math.max(1, (data.contractEndYear ?? 2029) - (2025 + room.season))
    : 0;
  const player: Player = {
    id,
    name: data.name,
    age: data.age,
    nationality: data.nationality,
    position: pos,
    secondaryPosition: deriveSecondaryPosition(pos, data.name.length + data.age),
    preferredFoot: data.preferredFoot ?? 'Destro',
    squadTier: tier,
    hiddenPotential: Math.min(198, Math.max(ovr, data.pot) * 2),
    isHomegrown: true,
    releaseClause:
      data.releaseClause ??
      deriveReleaseClause(data.marketValue, ovr, targetClub?.leagueId ?? 'BRASILEIRAO_A'),
    contractEndYear: data.contractEndYear ?? (data.clubId ? 2025 + room.season + contractYears : undefined),
    agentName: data.agentName || pickAgentName(`${id}:${data.name}`),
    careerHistory: [
      {
        season: '2025/26',
        clubName: targetClub?.name ?? 'Sem Clube',
        apps: 24,
        goals: pos === 'ATA' ? 9 : pos === 'MEI' ? 4 : 1,
        assists: pos === 'MEI' ? 6 : 2,
        transferFee: 0,
      },
    ],
    ovr,
    pot: Math.max(ovr, data.pot),
    attributes: baseAttrs,
    fmAttributes: deriveFmAttributes(pos, ovr, baseAttrs),
    stamina: 96,
    sharpness: 78,
    fatigue: 10,
    individualTraining: 'PADRAO',
    morale: 85,
    form: 7.4,
    marketValue: data.marketValue,
    wage: data.wage,
    contractYears,
    clubId: data.clubId,
    transferListed: data.clubId === null,
    askingPrice: Math.round(data.marketValue * 1.15),
    trait: data.trait,
    seasonStats: { apps: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, ratingSum: 0 },
    suspendedMatches: 0,
    injuredMatches: 0,
  };
  room.players[id] = player;
  if (targetClub && !data.skipBookkeeping) {
    tryAutoRegister(room, targetClub, id);
    if (targetClub.benchIds.length < 7) targetClub.benchIds.push(id);
  }
  return { ok: true, player };
}

export function editorImportPlayers(
  room: RoomState,
  rows: Array<{
    name: string;
    age: number;
    nationality: string;
    position: Position;
    ovr: number;
    pot: number;
    clubId: string | null;
    marketValue: number;
    wage: number;
    releaseClause?: number;
    contractEndYear?: number;
    agentName?: string;
    preferredFoot?: PreferredFoot;
    squadTier?: SquadTier;
    trait?: string;
  }>
): { ok: boolean; importedCount: number; error?: string } {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, importedCount: 0, error: 'Nenhum atleta válido para importar.' };
  }

  const boundedRows = rows.slice(0, 30_000);
  const importedByClub = new Map<string, number>();
  for (const row of boundedRows) {
    if (row.clubId && room.clubs[row.clubId]) {
      importedByClub.set(row.clubId, (importedByClub.get(row.clubId) ?? 0) + 1);
    }
  }

  // Purge generated/placeholder players on any club receiving a full real squad import (>= 8 athletes)
  const clubsToPurge = new Set<string>();
  for (const [cid, qty] of importedByClub.entries()) {
    if (qty >= 8 || (boundedRows.length >= 1000 && qty >= 1)) {
      clubsToPurge.add(cid);
    }
  }
  if (clubsToPurge.size > 0) {
    for (const [pid, pl] of Object.entries(room.players)) {
      if (pl.clubId && clubsToPurge.has(pl.clubId)) {
        delete room.players[pid];
      }
    }
  }

  let count = 0;
  for (const row of boundedRows) {
    const resolvedClubId = row.clubId && room.clubs[row.clubId] ? row.clubId : null;
    const res = editorCreatePlayer(room, {
      ...row,
      clubId: resolvedClubId,
      squadTier: row.squadTier ?? (row.age <= 21 ? 'BASE' : 'PRINCIPAL'),
      skipBookkeeping: true,
    });
    if (res.ok) count += 1;
  }

  // Recompute lineup, bench, registration and tactics once per affected club
  for (const cid of importedByClub.keys()) {
    const club = room.clubs[cid];
    if (!club) continue;
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === cid);
    const seniors = clubPlayers.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL');
    const pool = seniors.length >= 11 ? seniors : clubPlayers;
    const picked = autoPickLineup(pool, club.formation);
    club.lineupIds = picked.lineupIds;
    club.benchIds = picked.benchIds;
    const maxReg = room.leagues[club.leagueId]?.registration.maxRegistered ?? 25;
    club.registeredPlayerIds = [...pool]
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, maxReg)
      .map((p) => p.id);
    club.tactics = buildDefaultTactics(club.lineupIds, room.players);
  }

  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'LIGA',
    text: `EDITOR: ${count.toLocaleString('pt-BR')} atletas reais importados (${clubsToPurge.size} elencos substituídos sem jogadores fictícios).`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true, importedCount: count };
}

export function scheduleFriendly(
  room: RoomState,
  clubId: string,
  opponentId: string,
  venueType: 'CASA' | 'FORA' | 'EXCURSAO',
  tourLocation?: string
): { ok: boolean; error?: string } {
  const myClub = room.clubs[clubId];
  const oppClub = room.clubs[opponentId];
  if (!myClub || !oppClub) return { ok: false, error: 'Clube ou adversário inválido.' };
  if (myClub.id === oppClub.id) return { ok: false, error: 'Escolha outro clube adversário.' };

  const targetWeek = room.currentRound;
  const alreadyBusy = room.friendlies.some(
    (f) =>
      f.weekRound === targetWeek &&
      (f.status === 'AGENDADO' || f.status === 'PENDENTE_AMIGO') &&
      (f.homeClubId === clubId || f.awayClubId === clubId)
  );
  if (alreadyBusy) {
    return { ok: false, error: 'Seu clube já possui um amistoso marcado ou pendente para esta semana.' };
  }

  const isHome = venueType !== 'FORA';
  const isFriend = Boolean(oppClub.managerId);
  const friendly: FriendlyMatch = {
    id: uid('fr'),
    weekRound: targetWeek,
    homeClubId: isHome ? myClub.id : oppClub.id,
    awayClubId: isHome ? oppClub.id : myClub.id,
    venueType,
    tourLocation: venueType === 'EXCURSAO' ? (tourLocation?.trim() || 'Torneio Internacional') : undefined,
    status: isFriend ? 'PENDENTE_AMIGO' : 'AGENDADO',
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    requestedByClubId: myClub.id,
    createdAt: Date.now(),
  };

  room.friendlies.unshift(friendly);

  if (!isFriend) {
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'AMISTOSO',
      text: `AMISTOSO MARCADO: ${myClub.name} enfrenta o ${oppClub.name}${friendly.tourLocation ? ` (${friendly.tourLocation})` : ''}.`,
    });
    room.news = room.news.slice(0, 40);
  }

  return { ok: true };
}

export function respondToFriendly(
  room: RoomState,
  clubId: string,
  friendlyId: string,
  accept: boolean
): { ok: boolean; error?: string } {
  const friendly = room.friendlies.find((f) => f.id === friendlyId);
  if (!friendly || friendly.status !== 'PENDENTE_AMIGO') {
    return { ok: false, error: 'Convite de amistoso não encontrado.' };
  }
  const involved = friendly.homeClubId === clubId || friendly.awayClubId === clubId;
  if (!involved || friendly.requestedByClubId === clubId) {
    return { ok: false, error: 'Apenas o clube convidado pode responder.' };
  }

  friendly.status = accept ? 'AGENDADO' : 'RECUSADO';
  const home = room.clubs[friendly.homeClubId];
  const away = room.clubs[friendly.awayClubId];

  if (accept && home && away) {
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'AMISTOSO',
      text: `AMISTOSO CONFIRMADO: ${home.name} x ${away.name}${friendly.tourLocation ? ` (${friendly.tourLocation})` : ''}!`,
    });
    room.news = room.news.slice(0, 40);
  }

  return { ok: true };
}

export function updateMatchLogistics(
  room: RoomState,
  clubId: string,
  logistics: MatchLogistics
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };

  club.nextMatchLogistics = {
    transportMode: logistics.transportMode,
    hotelTier: logistics.hotelTier,
    schedulePlan: logistics.schedulePlan,
    departureNote: logistics.departureNote.trim().slice(0, 140),
  };

  publishLogisticsFanReaction(room, club);
  return { ok: true };
}

export function updateClubTactics(
  room: RoomState,
  clubId: string,
  patch: {
    formation?: Formation;
    mentality?: Mentality;
    passing?: PassingStyle;
    pressing?: Pressing;
    training?: TrainingFocus;
    trainingIntensity?: TrainingIntensity;
    tactics?: Partial<TacticalInstructions>;
    lineupIds?: string[];
    benchIds?: string[];
    captainId?: string;
    penaltyTakerId?: string;
  }
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };

  if (Array.isArray(patch.lineupIds)) {
    const check = validateLineupRegistration(room, club, patch.lineupIds);
    if (!check.ok) return check;
    club.lineupIds = patch.lineupIds;
  }
  if (patch.formation) club.formation = patch.formation;
  if (patch.mentality) club.mentality = patch.mentality;
  if (patch.passing) club.passing = patch.passing;
  if (patch.pressing) club.pressing = patch.pressing;
  if (patch.training) club.training = patch.training;
  if (patch.trainingIntensity) club.trainingIntensity = patch.trainingIntensity;
  if (patch.tactics && typeof patch.tactics === 'object') {
    club.tactics = {
      ...club.tactics,
      ...patch.tactics,
      playerRoles: {
        ...(club.tactics?.playerRoles ?? {}),
        ...(patch.tactics.playerRoles ?? {}),
      },
    };
  }
  if (Array.isArray(patch.benchIds)) club.benchIds = patch.benchIds;
  if (patch.captainId) club.captainId = String(patch.captainId);
  if (patch.penaltyTakerId) club.penaltyTakerId = String(patch.penaltyTakerId);
  return { ok: true };
}

export function togglePlayerTransferList(
  room: RoomState,
  clubId: string,
  playerId: string,
  transferListed: boolean,
  askingPrice?: number
): { ok: boolean; error?: string } {
  const p = room.players[playerId];
  if (!p || p.clubId !== clubId) {
    return { ok: false, error: 'Jogador não pertence ao clube.' };
  }
  p.transferListed = Boolean(transferListed);
  if (typeof askingPrice === 'number' && askingPrice > 0) {
    p.askingPrice = askingPrice;
  }
  return { ok: true };
}

export function renewPlayerContract(
  room: RoomState,
  clubId: string,
  playerId: string,
  wage: number,
  years: number
): { ok: boolean; error?: string } {
  const club = room.clubs[clubId];
  const p = room.players[playerId];
  if (!club || !p || p.clubId !== club.id) {
    return { ok: false, error: 'Jogador não encontrado no elenco.' };
  }
  const newWage = Number(wage || p.wage || 0);
  const newYears = Number(years || 3);
  if (newWage < p.wage * 0.9) {
    return { ok: false, error: `${p.name} não aceita redução salarial para renovar.` };
  }
  p.wage = newWage;
  p.contractYears = Math.min(5, Math.max(1, newYears));
  p.contractEndYear = 2025 + room.season + p.contractYears;
  p.morale = Math.min(99, p.morale + 8);
  room.news.unshift({
    id: uid('news'),
    timestamp: Date.now(),
    type: 'TRANSFERENCIA',
    text: `${p.name} renovou contrato com o ${club.name} por ${p.contractYears} anos (${formatBRL(newWage)}/ano).`,
  });
  room.news = room.news.slice(0, 40);
  return { ok: true };
}

