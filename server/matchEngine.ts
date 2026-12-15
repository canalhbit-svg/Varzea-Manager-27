import type {
  BoardExpectation,
  Club,
  CompetitionId,
  CupId,
  CupStage,
  Fixture,
  LiveMatchState,
  ManagerPresence,
  MatchEvent,
  MatchPlayerToken,
  Mentality,
  Player,
  RoomState,
} from '../shared/types.ts';
import { FORMATION_SLOTS } from '../shared/types.ts';
import { recalculateDynamicMarketValue } from '../shared/databaseGenerator.ts';
import { autoPickLineup } from './seedData.ts';
import { generateJobOffersForManager } from './transferEngine.ts';
import { publishMatchMediaAndSocial } from './mediaEngine.ts';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mentalityOffset(m: Mentality): number {
  switch (m) {
    case 'RETRANCA':
      return -10;
    case 'EQUILIBRADA':
      return 0;
    case 'OFENSIVA':
      return 9;
    case 'PRESSAO_TOTAL':
      return 15;
  }
}

function expectationWeight(exp: BoardExpectation): number {
  switch (exp) {
    case 'TITULO':
      return 4;
    case 'CONTINENTAL':
      return 3;
    case 'MEIO_TABELA':
      return 2;
    case 'PERMANENCIA':
      return 1;
  }
}

function buildMatchTokens(
  club: Club,
  playersMap: Record<string, Player>,
  isHome: boolean
): MatchPlayerToken[] {
  let lineup = club.lineupIds.filter((id) => playersMap[id] && playersMap[id].clubId === club.id);
  if (lineup.length < 11) {
    const clubPlayers = Object.values(playersMap).filter((p) => p.clubId === club.id);
    lineup = autoPickLineup(clubPlayers, club.formation).lineupIds;
  }

  const slots = FORMATION_SLOTS[club.formation];
  return lineup.slice(0, 11).map((pid, idx) => {
    const p = playersMap[pid];
    const slot = slots[idx] ?? { pos: p.position, x: 50, y: 50 };
    const hx = isHome ? slot.x : 100 - slot.x;
    const hy = isHome ? slot.y : 100 - slot.y;
    return {
      id: p.id,
      clubId: club.id,
      number: idx + 1,
      name: p.name,
      pos: slot.pos,
      x: hx,
      y: hy,
      homeX: hx,
      homeY: hy,
      stamina: p.stamina,
      hasYellow: false,
      hasRed: false,
    };
  });
}

export function createLiveMatch(
  room: RoomState,
  fixtureId: string,
  homeClub: Club,
  awayClub: Club,
  opts?: {
    isFriendly?: boolean;
    tourLocation?: string;
    weekRound?: number;
    isCup?: boolean;
    cupName?: string;
    cupStage?: CupStage;
    competitionId?: CompetitionId;
  }
): LiveMatchState {
  const homeTokens = buildMatchTokens(homeClub, room.players, true);
  const awayTokens = buildMatchTokens(awayClub, room.players, false);
  const allTokens = [...homeTokens, ...awayTokens];

  const kickoffPlayer =
    homeTokens.find((t) => t.pos === 'ATA' || t.pos === 'MEI') ??
    homeTokens[Math.floor(homeTokens.length / 2)];

  const leagueRound =
    opts?.weekRound ?? room.leagues[homeClub.leagueId]?.currentRound ?? room.currentRound;
  const introPlace = opts?.tourLocation
    ? `em excursão (${opts.tourLocation})`
    : `no ${homeClub.stadiumName}`;

  const introText = opts?.isFriendly
    ? `Apita o árbitro! Amistoso entre ${homeClub.name} x ${awayClub.name} ${introPlace}.`
    : opts?.isCup
      ? `Mata-mata (${opts.cupName ?? 'Copa'} · ${opts.cupStage ?? ''}): ${homeClub.name} x ${awayClub.name} ${introPlace}!`
      : `Apita o árbitro! Começa ${homeClub.name} x ${awayClub.name} ${introPlace}.`;

  return {
    matchId: fixtureId,
    leagueId: opts?.competitionId ?? homeClub.leagueId,
    isFriendly: opts?.isFriendly,
    isCup: opts?.isCup,
    cupName: opts?.cupName,
    cupStage: opts?.cupStage,
    tourLocation: opts?.tourLocation,
    round: leagueRound,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: 0,
    awayGoals: 0,
    minute: 0,
    half: 1,
    speed: 2,
    paused: false,
    ball: {
      x: 50,
      y: 50,
      z: 0,
      vx: 0,
      vy: 0,
      ownerId: kickoffPlayer?.id ?? null,
    },
    players: allTokens,
    events: [
      {
        id: uid('ev'),
        minute: 0,
        type: 'INICIO',
        text: introText,
      },
    ],
    stats: {
      homePossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXG: 0,
      awayXG: 0,
      homeCorners: 0,
      awayCorners: 0,
      homeFouls: 0,
      awayFouls: 0,
    },
    homeSubsUsed: 0,
    awaySubsUsed: 0,
    homeMentality: homeClub.mentality,
    awayMentality: awayClub.mentality,
  };
}

interface InternalMatchMeta {
  possessionTicksHome: number;
  possessionTicksAway: number;
  lastPasserId: string | null;
  actionCooldown: number;
  htCountdown: number;
  ballTargetX: number;
  ballTargetY: number;
  ballFlightTicks: number;
}

const matchMetaMap = new Map<string, InternalMatchMeta>();

function getMeta(matchId: string): InternalMatchMeta {
  let meta = matchMetaMap.get(matchId);
  if (!meta) {
    meta = {
      possessionTicksHome: 10,
      possessionTicksAway: 10,
      lastPasserId: null,
      actionCooldown: 0,
      htCountdown: 0,
      ballTargetX: 50,
      ballTargetY: 50,
      ballFlightTicks: 0,
    };
    matchMetaMap.set(matchId, meta);
  }
  return meta;
}

export function clearMatchMeta(matchId: string): void {
  matchMetaMap.delete(matchId);
}

function getTeamStrength(tokens: MatchPlayerToken[], playersMap: Record<string, Player>): number {
  const active = tokens.filter((t) => !t.hasRed);
  if (active.length === 0) return 50;
  const sum = active.reduce((acc, t) => {
    const p = playersMap[t.id];
    const staminaFactor = 0.7 + 0.3 * (t.stamina / 100);
    const sharpFactor = p ? 0.94 + 0.08 * ((p.sharpness ?? 75) / 100) : 1;
    const fatiguePenalty = p ? Math.max(0.86, 1 - (p.fatigue ?? 15) * 0.0014) : 1;
    return acc + (p ? p.ovr : 70) * staminaFactor * sharpFactor * fatiguePenalty;
  }, 0);
  const manFactor = active.length / 11;
  return (sum / active.length) * manFactor;
}

export function substituteMatchPlayer(
  room: RoomState,
  match: LiveMatchState,
  clubId: string,
  outPlayerId: string,
  inPlayerId: string
): { ok: boolean; error?: string } {
  const isHome = clubId === match.homeClubId;
  const subsUsed = isHome ? match.homeSubsUsed : match.awaySubsUsed;
  if (subsUsed >= 5) {
    return { ok: false, error: 'Limite de 5 substituições atingido.' };
  }
  const outIdx = match.players.findIndex((t) => t.id === outPlayerId && t.clubId === clubId);
  if (outIdx === -1) {
    return { ok: false, error: 'Jogador selecionado não está em campo.' };
  }
  if (match.players[outIdx].hasRed) {
    return { ok: false, error: 'Jogador expulso não pode ser substituído.' };
  }
  if (match.players.some((t) => t.id === inPlayerId)) {
    return { ok: false, error: 'Este jogador já está em campo.' };
  }
  const inPlayer = room.players[inPlayerId];
  if (!inPlayer || inPlayer.clubId !== clubId) {
    return { ok: false, error: 'Jogador inválido para substituição.' };
  }

  const club = room.clubs[clubId];
  const league = room.leagues[club.leagueId];
  const isU21Exempt = league?.registration.u21Exempt && inPlayer.age <= 21;
  if (club && !isU21Exempt && !club.registeredPlayerIds.includes(inPlayer.id)) {
    return { ok: false, error: `${inPlayer.name} não está inscrito no campeonato.` };
  }

  const oldToken = match.players[outIdx];
  match.players[outIdx] = {
    id: inPlayer.id,
    clubId,
    number: oldToken.number,
    name: inPlayer.name,
    pos: oldToken.pos,
    x: oldToken.x,
    y: oldToken.y,
    homeX: oldToken.homeX,
    homeY: oldToken.homeY,
    stamina: inPlayer.stamina,
    hasYellow: false,
    hasRed: false,
  };

  if (match.ball.ownerId === outPlayerId) {
    match.ball.ownerId = inPlayer.id;
  }

  if (isHome) match.homeSubsUsed += 1;
  else match.awaySubsUsed += 1;

  match.events.unshift({
    id: uid('ev'),
    minute: Math.floor(match.minute),
    type: 'SUB',
    clubId,
    playerId: inPlayer.id,
    text: `Substituição no ${club.shortName}: entra ${inPlayer.name} no lugar de ${oldToken.name}.`,
  });

  return { ok: true };
}

export function stepLiveMatch(room: RoomState, match: LiveMatchState): boolean {
  if (match.half === 'FT') return false;

  const meta = getMeta(match.matchId);

  if (match.half === 'HT') {
    if (!match.paused) {
      meta.htCountdown += 1;
      if (meta.htCountdown >= 35) {
        match.half = 2;
        match.minute = 45;
        meta.htCountdown = 0;
        const awayKick = match.players.find(
          (t) => t.clubId === match.awayClubId && !t.hasRed && t.pos !== 'GOL'
        );
        match.ball.x = 50;
        match.ball.y = 50;
        match.ball.z = 0;
        match.ball.ownerId = awayKick?.id ?? null;
        match.events.unshift({
          id: uid('ev'),
          minute: 45,
          type: 'INICIO',
          text: 'Bola rolando para o segundo tempo!',
        });
      }
    }
    return false;
  }

  if (match.paused) return false;

  const homeClub = room.clubs[match.homeClubId];
  const awayClub = room.clubs[match.awayClubId];

  const dtMin = 0.22 * match.speed;
  match.minute += dtMin;

  if (match.half === 1 && match.minute >= 45) {
    match.minute = 45;
    match.half = 'HT';
    meta.htCountdown = 0;
    match.ball.x = 50;
    match.ball.y = 50;
    match.ball.z = 0;
    match.events.unshift({
      id: uid('ev'),
      minute: 45,
      type: 'INTERVALO',
      text: `Intervalo! ${homeClub.shortName} ${match.homeGoals} x ${match.awayGoals} ${awayClub.shortName}.`,
    });
    return false;
  }

  if (match.half === 2 && match.minute >= 90) {
    match.minute = 90;
    match.half = 'FT';
    match.events.unshift({
      id: uid('ev'),
      minute: 90,
      type: 'FIM',
      text: `Fim de jogo! ${homeClub.name} ${match.homeGoals} x ${match.awayGoals} ${awayClub.name}.`,
    });
    return true;
  }

  const currentMin = Math.max(1, Math.floor(match.minute));

  const homePress =
    (homeClub.pressing === 'ALTA' ? 1.35 : homeClub.pressing === 'MEDIA' ? 1.0 : 0.78) *
    (homeClub.tactics?.tempo === 'ALTO' ? 1.12 : homeClub.tactics?.tempo === 'LENTO' ? 0.88 : 1) *
    (homeClub.tactics?.counterPress ? 1.08 : 1);
  const awayPress =
    (awayClub.pressing === 'ALTA' ? 1.35 : awayClub.pressing === 'MEDIA' ? 1.0 : 0.78) *
    (awayClub.tactics?.tempo === 'ALTO' ? 1.12 : awayClub.tactics?.tempo === 'LENTO' ? 0.88 : 1) *
    (awayClub.tactics?.counterPress ? 1.08 : 1);
  for (const t of match.players) {
    if (t.hasRed) continue;
    const pl = room.players[t.id];
    const teamClub = t.clubId === match.homeClubId ? homeClub : awayClub;
    const medCoach = teamClub.staff?.find((s) => s.role === 'CHEFE_MEDICO');
    const medBonus = medCoach ? clamp(1 - (medCoach.attributes.fitnessCoaching - 10) * 0.015, 0.84, 1.06) : 1;
    const resistFactor = pl?.fmAttributes ? 1.18 - pl.fmAttributes.stamina * 0.015 : 1;
    const drain =
      (t.pos === 'GOL' ? 0.04 : 0.14) *
      match.speed *
      resistFactor *
      medBonus *
      (t.clubId === match.homeClubId ? homePress : awayPress);
    t.stamina = clamp(t.stamina - drain, 18, 100);
  }

  let owner = match.players.find((t) => t.id === match.ball.ownerId && !t.hasRed);
  if (!owner) {
    let bestDist = Infinity;
    for (const t of match.players) {
      if (t.hasRed) continue;
      const d = Math.hypot(t.x - match.ball.x, t.y - match.ball.y);
      if (d < bestDist) {
        bestDist = d;
        owner = t;
      }
    }
    match.ball.ownerId = owner?.id ?? null;
  }

  const ownerIsHome = owner?.clubId === match.homeClubId;
  if (ownerIsHome) meta.possessionTicksHome += 1;
  else meta.possessionTicksAway += 1;

  const totalPoss = meta.possessionTicksHome + meta.possessionTicksAway;
  match.stats.homePossession = Math.round(
    (meta.possessionTicksHome / Math.max(1, totalPoss)) * 100
  );

  if (meta.ballFlightTicks > 0) {
    meta.ballFlightTicks -= 1;
    const prevBx = match.ball.x;
    const prevBy = match.ball.y;
    match.ball.x += (meta.ballTargetX - match.ball.x) * 0.45;
    match.ball.y += (meta.ballTargetY - match.ball.y) * 0.45;
    match.ball.vx = match.ball.x - prevBx;
    match.ball.vy = match.ball.y - prevBy;
    match.ball.z = Math.sin((meta.ballFlightTicks / 5) * Math.PI) * 2.4;
  } else if (owner) {
    const attackDir = ownerIsHome ? 1 : -1;
    const ownerPlayer = room.players[owner.id];
    const fm = ownerPlayer?.fmAttributes;
    const paceFactor = fm
      ? 0.8 + (fm.pace / 20) * 0.42
      : ownerPlayer
        ? ownerPlayer.attributes.pace / 75
        : 1;

    owner.x = clamp(
      owner.x +
        attackDir * (1.1 + Math.random() * 1.1) * paceFactor * (match.speed === 4 ? 1.4 : 1),
      4,
      96
    );
    owner.y = clamp(owner.y + (Math.random() - 0.5) * 3.2, 8, 92);
    match.ball.x = owner.x + attackDir * 0.8;
    match.ball.y = owner.y;
    match.ball.vx = attackDir * paceFactor * 0.6;
    match.ball.vy = 0;
    match.ball.z = 0;

    const oppTokens = match.players.filter((t) => t.clubId !== owner!.clubId && !t.hasRed);
    const nearestOpp = oppTokens.reduce<{ token: MatchPlayerToken | null; dist: number }>(
      (best, t) => {
        const d = Math.hypot(t.x - owner!.x, t.y - owner!.y);
        return d < best.dist ? { token: t, dist: d } : best;
      },
      { token: null, dist: Infinity }
    );

    const attackingClub = ownerIsHome ? homeClub : awayClub;
    const defendingClub = ownerIsHome ? awayClub : homeClub;

    const distToGoal = ownerIsHome ? 100 - owner.x : owner.x;
    const inShootZone = distToGoal < 24 && owner.pos !== 'GOL';

    if (inShootZone && Math.random() < 0.24 * Math.min(2, match.speed)) {
      const shooter = room.players[owner.id];
      const oppGk = oppTokens.find((t) => t.pos === 'GOL') ?? oppTokens[0];
      const gkPlayer = oppGk ? room.players[oppGk.id] : undefined;

      const shootSkill = shooter?.fmAttributes
        ? shooter.fmAttributes.finishing * 3.1 +
          shooter.fmAttributes.dribbling * 1.0 +
          shooter.fmAttributes.decisions * 0.7
        : shooter
          ? shooter.attributes.shooting * 0.7 + shooter.attributes.dribbling * 0.3
          : 72;
      const gkPosPenalty = oppGk ? Math.abs(oppGk.y - 50) * 0.35 : 0;
      const gkCoach = defendingClub.staff?.find((s) => s.role === 'TREINADOR_GOLEIROS');
      const gkCoachBonus = gkCoach ? (gkCoach.attributes.tacticalCoaching - 10) * 0.35 : 0;
      const gkSkill = (gkPlayer ? gkPlayer.attributes.gk : 73) + gkCoachBonus - gkPosPenalty;
      const homeBoost = ownerIsHome ? 3 : 0;
      const mentalBonus =
        attackingClub.mentality === 'PRESSAO_TOTAL'
          ? 4
          : attackingClub.mentality === 'OFENSIVA'
            ? 2
            : 0;
      const counterBonus = attackingClub.tactics?.counterAttack && !meta.lastPasserId ? 1.5 : 0;

      const xg = clamp(
        0.09 + (24 - distToGoal) * 0.011 + (shootSkill - gkSkill) * 0.004,
        0.05,
        0.58
      );
      if (ownerIsHome) {
        match.stats.homeShots += 1;
        match.stats.homeXG = Number((match.stats.homeXG + xg).toFixed(2));
      } else {
        match.stats.awayShots += 1;
        match.stats.awayXG = Number((match.stats.awayXG + xg).toFixed(2));
      }

      const goalX = ownerIsHome ? 99 : 1;
      const goalY = 50 + (Math.random() - 0.5) * 14;
      meta.ballTargetX = goalX;
      meta.ballTargetY = goalY;
      meta.ballFlightTicks = 4;

      const goalChance = clamp(
        0.16 +
          (shootSkill + homeBoost + mentalBonus + counterBonus - gkSkill) * 0.0065 +
          (22 - distToGoal) * 0.007,
        0.06,
        0.48
      );
      const roll = Math.random();

      if (roll < goalChance) {
        if (ownerIsHome) {
          match.homeGoals += 1;
          match.stats.homeShotsOnTarget += 1;
        } else {
          match.awayGoals += 1;
          match.stats.awayShotsOnTarget += 1;
        }

        const assistToken =
          meta.lastPasserId && meta.lastPasserId !== owner.id
            ? match.players.find((t) => t.id === meta.lastPasserId && t.clubId === owner!.clubId)
            : undefined;

        const ev: MatchEvent = {
          id: uid('ev'),
          minute: currentMin,
          type: 'GOL',
          clubId: owner.clubId,
          playerId: owner.id,
          assistPlayerId: assistToken?.id,
          text: assistToken
            ? `GOOOOL! ${owner.name} completa assistência de ${assistToken.name} para o ${attackingClub.name}!`
            : `GOOOOL do ${attackingClub.name}! ${owner.name} solta a bomba e estufa as redes!`,
        };
        match.events.unshift(ev);

        const resetPlayer =
          oppTokens.find((t) => t.pos === 'ATA' || t.pos === 'MEI') ??
          oppTokens[Math.floor(oppTokens.length / 2)];
        match.ball.ownerId = resetPlayer?.id ?? null;
        meta.lastPasserId = null;
      } else if (roll < goalChance + 0.38) {
        if (ownerIsHome) match.stats.homeShotsOnTarget += 1;
        else match.stats.awayShotsOnTarget += 1;

        if (Math.random() < 0.45) {
          if (ownerIsHome) match.stats.homeCorners += 1;
          else match.stats.awayCorners += 1;
        }

        match.events.unshift({
          id: uid('ev'),
          minute: currentMin,
          type: 'DEFESA',
          clubId: defendingClub.id,
          playerId: oppGk?.id,
          text: `Espetacular defesa de ${oppGk?.name ?? 'goleiro'}! Evitou o gol de ${owner.name}.`,
        });
        match.ball.ownerId = oppGk?.id ?? null;
        meta.lastPasserId = null;
      } else {
        if (Math.random() < 0.25) {
          match.events.unshift({
            id: uid('ev'),
            minute: currentMin,
            type: 'CHANCE',
            clubId: owner.clubId,
            playerId: owner.id,
            text: `Quase! ${owner.name} finalizou com perigo, mas a bola saiu tirando tinta da trave.`,
          });
        }
        match.ball.ownerId = oppGk?.id ?? null;
        meta.lastPasserId = null;
      }
    } else if (
      nearestOpp.token &&
      nearestOpp.dist < (defendingClub.tactics?.counterPress ? 10 : 8.5) &&
      Math.random() <
        (defendingClub.tactics?.tackling === 'AGRESSIVO'
          ? 0.35
          : defendingClub.tactics?.tackling === 'CAUTELOSO'
            ? 0.21
            : 0.28)
    ) {
      const attackerP = room.players[owner.id];
      const defenderP = room.players[nearestOpp.token.id];
      const dribble = attackerP?.fmAttributes
        ? attackerP.fmAttributes.dribbling * 3.5 + attackerP.fmAttributes.strength * 1.1
        : attackerP
          ? attackerP.attributes.dribbling
          : 70;
      const defend = defenderP?.fmAttributes
        ? defenderP.fmAttributes.tackling * 3.5 + defenderP.fmAttributes.strength * 1.1
        : defenderP
          ? defenderP.attributes.defending
          : 70;
      const foulProb =
        defendingClub.tactics?.tackling === 'AGRESSIVO'
          ? 0.21
          : defendingClub.tactics?.tackling === 'CAUTELOSO'
            ? 0.08
            : 0.14;

      if (Math.random() < foulProb) {
        if (ownerIsHome) match.stats.awayFouls += 1;
        else match.stats.homeFouls += 1;

        if (Math.random() < 0.22) {
          const tackler = nearestOpp.token;
          if (!tackler.hasYellow) {
            tackler.hasYellow = true;
            match.events.unshift({
              id: uid('ev'),
              minute: currentMin,
              type: 'AMARELO',
              clubId: tackler.clubId,
              playerId: tackler.id,
              text: `Cartão amarelo para ${tackler.name} (${defendingClub.shortName}) após entrada dura.`,
            });
          } else {
            tackler.hasRed = true;
            tackler.x = 50;
            tackler.y = -5;
            match.events.unshift({
              id: uid('ev'),
              minute: currentMin,
              type: 'VERMELHO',
              clubId: tackler.clubId,
              playerId: tackler.id,
              text: `Expulso! Segundo amarelo e cartão vermelho para ${tackler.name} (${defendingClub.shortName})!`,
            });
          }
        }
      } else if (defend + Math.random() * 20 > dribble + Math.random() * 18) {
        meta.lastPasserId = null;
        match.ball.ownerId = nearestOpp.token.id;
      }
    } else if (
      Math.random() <
      (attackingClub.passing === 'CURTO' ? 0.42 : 0.28) *
        (attackingClub.tactics?.tempo === 'ALTO' ? 1.15 : attackingClub.tactics?.tempo === 'LENTO' ? 0.85 : 1)
    ) {
      const teammates = match.players.filter(
        (t) => t.clubId === owner!.clubId && t.id !== owner!.id && !t.hasRed
      );
      if (teammates.length > 0) {
        const focus = attackingClub.tactics?.attackFocus ?? 'EQUILIBRADO';
        const visionScore = fm ? fm.vision : 12;
        const passScore = fm ? fm.passing : 12;
        const longPassBias =
          (attackingClub.passing === 'DIRETO' || attackingClub.tactics?.counterAttack ? 1.5 : 0.7) *
          (0.75 + visionScore * 0.025);
        const sorted = teammates.sort((a, b) => {
          const progressA = ownerIsHome ? a.x - owner!.x : owner!.x - a.x;
          const progressB = ownerIsHome ? b.x - owner!.x : owner!.x - b.x;
          const wingA = Math.abs(a.y - 50);
          const wingB = Math.abs(b.y - 50);
          const focusBoostA = focus === 'PONTAS' ? wingA * 0.25 : focus === 'MEIO' ? -wingA * 0.2 : 0;
          const focusBoostB = focus === 'PONTAS' ? wingB * 0.25 : focus === 'MEIO' ? -wingB * 0.2 : 0;
          return (
            progressB * longPassBias +
            focusBoostB -
            (progressA * longPassBias + focusBoostA) +
            (Math.random() - 0.5) * (34 - passScore * 0.8)
          );
        });
        const receiver = sorted[0];
        meta.lastPasserId = owner.id;
        meta.ballTargetX = receiver.x;
        meta.ballTargetY = receiver.y;
        meta.ballFlightTicks = 3;
        match.ball.ownerId = receiver.id;
      }
    }
  }

  const homeStr = getTeamStrength(
    match.players.filter((t) => t.clubId === match.homeClubId),
    room.players
  );
  const awayStr = getTeamStrength(
    match.players.filter((t) => t.clubId === match.awayClubId),
    room.players
  );
  const strShift = clamp((homeStr - awayStr) * 0.3, -6, 6);

  const homeMental = mentalityOffset(match.homeMentality);
  const awayMental = mentalityOffset(match.awayMentality);

  for (const t of match.players) {
    if (t.hasRed) continue;
    if (t.id === match.ball.ownerId) continue;

    const isHome = t.clubId === match.homeClubId;
    const club = isHome ? homeClub : awayClub;
    const tactics = club.tactics;
    const attackDir = isHome ? 1 : -1;
    const hasBall = ownerIsHome === isHome;
    const mental = isHome ? homeMental : awayMental;

    let targetX = t.homeX;
    let targetY = t.homeY;

    if (t.pos === 'GOL') {
      const role = tactics?.playerRoles?.[t.id];
      targetX = isHome ? (role === 'GOLEIRO_LIBERO' ? 7 : 4.5) : role === 'GOLEIRO_LIBERO' ? 93 : 95.5;
      targetY = clamp(50 + (match.ball.y - 50) * 0.24, 38, 62);
    } else {
      const ballPullX = (match.ball.x - 50) * (hasBall ? 0.36 : 0.42);
      const ballPullY = (match.ball.y - 50) * 0.25;
      const phaseShift = (hasBall ? 6 : -6) * attackDir;
      const lineShift =
        (tactics?.defensiveLine === 'ALTA' ? 6 : tactics?.defensiveLine === 'RECUADA' ? -6 : 0) *
        attackDir;
      const widthMult =
        tactics?.width === 'ABERTA' ? 1.18 : tactics?.width === 'FECHADA' ? 0.76 : 1;
      const role = tactics?.playerRoles?.[t.id];
      const roleShiftX =
        (role === 'ALA_OFENSIVO' || role === 'BOX_TO_BOX'
          ? 4
          : role === 'FALSO_9' || role === 'PRIMEIRO_VOLANTE'
            ? -5
            : 0) * attackDir;
      const mShift = mental * attackDir;
      const spreadY = 50 + (t.homeY - 50) * widthMult;

      targetX = clamp(
        t.homeX + ballPullX + phaseShift + lineShift + roleShiftX + mShift + strShift * 0.3,
        8,
        92
      );
      targetY = clamp(spreadY + ballPullY, 6, 94);

      const pressDist = tactics?.counterPress ? 23 : 18;
      if (!hasBall && Math.hypot(t.x - match.ball.x, t.y - match.ball.y) < pressDist) {
        targetX = match.ball.x;
        targetY = match.ball.y;
      }
    }

    t.x += (targetX - t.x) * 0.18;
    t.y += (targetY - t.y) * 0.18;
  }

  return false;
}

function updateClubBoardAndManager(
  room: RoomState,
  club: Club,
  opponent: Club,
  result: 'WIN' | 'DRAW' | 'LOSS',
  goalDiff: number,
  isHome: boolean
): void {
  const myWeight = expectationWeight(club.expectation);
  const oppWeight = expectationWeight(opponent.expectation);
  const underdog = myWeight < oppWeight;

  let delta = 0;
  if (result === 'WIN') {
    delta = underdog ? 7 : goalDiff >= 2 ? 5 : 4;
  } else if (result === 'DRAW') {
    delta = underdog ? 2 : club.expectation === 'TITULO' && isHome ? -3 : 0;
  } else {
    delta = club.expectation === 'TITULO' ? -9 : club.expectation === 'CONTINENTAL' ? -7 : -5;
    if (goalDiff <= -2) delta -= 3;
  }

  club.boardConfidence = clamp(club.boardConfidence + delta, 0, 100);

  if (!club.managerId) return;
  const manager: ManagerPresence | undefined = room.managers.find((m) => m.id === club.managerId);
  if (!manager) return;

  const activeStint = manager.careerHistory.find(
    (s) => s.status === 'ATIVO' && s.clubId === club.id
  );
  if (activeStint) {
    activeStint.games += 1;
    if (result === 'WIN') activeStint.wins += 1;
    else if (result === 'DRAW') activeStint.draws += 1;
    else activeStint.losses += 1;
  }

  const repDelta = result === 'WIN' ? (underdog ? 3 : 2) : result === 'DRAW' ? 0 : -2;
  manager.reputation = clamp(manager.reputation + repDelta, 15, 99);

  // Board firing check after at least 4 matches played
  if (club.stats.played >= 4 && club.boardConfidence <= 15) {
    if (activeStint) {
      activeStint.status = 'DEMITIDO';
    }
    const prevName = manager.name;
    manager.clubId = null;
    manager.ready = false;
    manager.reputation = clamp(manager.reputation - 8, 15, 99);
    manager.jobOffers = generateJobOffersForManager(room, manager);

    club.managerId = null;
    club.managerName = 'Técnico Interino';
    club.boardConfidence = 60;

    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'CARREIRA',
      text: `DEMISSÃO: A diretoria do ${club.name} demitiu ${prevName} após queda de confiança no vestiário!`,
    });
  }
}

function nextCupStage(stage: CupStage): CupStage {
  if (stage === 'OITAVAS') return 'QUARTAS';
  if (stage === 'QUARTAS') return 'SEMI';
  if (stage === 'SEMI') return 'FINAL';
  return 'ENCERRADA';
}

export function advanceCupBracketIfReady(room: RoomState, cupId: CupId): void {
  const cup = room.cups?.[cupId];
  if (!cup || cup.stage === 'ENCERRADA') return;

  const currentFixtures = room.fixtures.filter(
    (f) => f.cupId === cupId && f.round === cup.stageRound
  );
  if (currentFixtures.length === 0 || currentFixtures.some((f) => !f.played)) return;

  const winners: string[] = [];
  for (const f of currentFixtures) {
    if (f.homeGoals > f.awayGoals) winners.push(f.homeClubId);
    else if (f.awayGoals > f.homeGoals) winners.push(f.awayClubId);
    else winners.push((f.penHome ?? 0) >= (f.penAway ?? 0) ? f.homeClubId : f.awayClubId);
  }

  if (cup.byeClubIds && cup.byeClubIds.length > 0) {
    winners.push(...cup.byeClubIds);
    cup.byeClubIds = [];
  }

  if (winners.length <= 1) {
    cup.stage = 'ENCERRADA';
    cup.championClubId = winners[0] ?? null;
    const champ = cup.championClubId ? room.clubs[cup.championClubId] : null;
    if (champ) {
      const cat = cup.cupCategory ?? (cup.isContinental ? 'CONTINENTAL' : 'COPA_NACIONAL');
      const titlePrize =
        cup.id === 'CHAMPIONS_LEAGUE' || cup.id === 'LIBERTADORES'
          ? 85_000_000
          : cat === 'CONTINENTAL'
            ? 42_000_000
            : cat === 'COPA_NACIONAL'
              ? 35_000_000
              : cat === 'COPA_LIGA'
                ? 22_000_000
                : 12_000_000;
      champ.cash += titlePrize;
      champ.budget += Math.round(titlePrize * 0.65);
      room.news.unshift({
        id: uid('news-cup-champ'),
        timestamp: Date.now(),
        type: 'COPA',
        text: `CAMPEÃO! ${champ.name} conquistou a ${cup.name} e faturou R$ ${Math.round(titlePrize / 1_000_000)}M em premiação!`,
      });
    }
    return;
  }

  const upcomingStage = nextCupStage(cup.stage);
  const upcomingRound = cup.stageRound + 1;
  cup.stage = upcomingStage;
  cup.stageRound = upcomingRound;

  const nextFixtures: Fixture[] = [];
  for (let i = 0; i < Math.floor(winners.length / 2); i++) {
    nextFixtures.push({
      id: `cup-${cupId}-r${upcomingRound}-${i}`,
      leagueId: cupId,
      cupId,
      stage: upcomingStage,
      round: upcomingRound,
      homeClubId: winners[i * 2],
      awayClubId: winners[i * 2 + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
    });
  }
  room.fixtures.push(...nextFixtures);
}

export function finalizeMatchResults(room: RoomState, match: LiveMatchState): void {
  const homeClub = room.clubs[match.homeClubId];
  const awayClub = room.clubs[match.awayClubId];
  const gd = match.homeGoals - match.awayGoals;

  if (match.isFriendly) {
    const friendly = room.friendlies.find((f) => f.id === match.matchId);
    if (!friendly || friendly.played) return;

    friendly.played = true;
    friendly.status = 'CONCLUIDO';
    friendly.homeGoals = match.homeGoals;
    friendly.awayGoals = match.awayGoals;

    for (const token of match.players) {
      const p = room.players[token.id];
      if (!p) continue;
      const isHome = token.clubId === match.homeClubId;
      const won = isHome ? gd > 0 : gd < 0;
      p.sharpness = clamp((p.sharpness ?? 74) + 9, 45, 99);
      p.fatigue = clamp((p.fatigue ?? 12) + 8, 0, 100);
      p.stamina = clamp(Math.round(token.stamina), 35, 100);
      p.morale = clamp(p.morale + (won ? 4 : -1), 30, 99);
    }

    const tourBonus = friendly.venueType === 'EXCURSAO' ? 4_500_000 : 1_800_000;
    homeClub.cash += tourBonus;
    awayClub.cash += friendly.venueType === 'EXCURSAO' ? 3_800_000 : 900_000;

    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: 'AMISTOSO',
      text: `AMISTOSO${friendly.tourLocation ? ` (${friendly.tourLocation})` : ''}: ${homeClub.name} ${match.homeGoals} x ${match.awayGoals} ${awayClub.name}.`,
    });
    room.news = room.news.slice(0, 40);
    publishMatchMediaAndSocial(room, match);
    clearMatchMeta(match.matchId);
    return;
  }

  const fixture = room.fixtures.find((f) => f.id === match.matchId);
  if (!fixture || fixture.played) return;

  fixture.played = true;
  fixture.homeGoals = match.homeGoals;
  fixture.awayGoals = match.awayGoals;

  const isCupMatch = Boolean(fixture.cupId);

  if (!isCupMatch) {
    homeClub.stats.played += 1;
    awayClub.stats.played += 1;
    homeClub.stats.gf += match.homeGoals;
    homeClub.stats.ga += match.awayGoals;
    awayClub.stats.gf += match.awayGoals;
    awayClub.stats.ga += match.homeGoals;

    if (gd > 0) {
      homeClub.stats.won += 1;
      homeClub.stats.points += 3;
      awayClub.stats.lost += 1;
    } else if (gd < 0) {
      awayClub.stats.won += 1;
      awayClub.stats.points += 3;
      homeClub.stats.lost += 1;
    } else {
      homeClub.stats.drawn += 1;
      awayClub.stats.drawn += 1;
      homeClub.stats.points += 1;
      awayClub.stats.points += 1;
    }
  } else {
    // Knockout cup match: resolve penalty shootout if tied after 90 minutes
    if (gd === 0) {
      let penH = 4 + Math.floor(Math.random() * 2);
      let penA = 3 + Math.floor(Math.random() * 2);
      if (penH === penA) {
        if (Math.random() < 0.52) penH += 1;
        else penA += 1;
      }
      fixture.penHome = penH;
      fixture.penAway = penA;
      const penWinner = penH > penA ? homeClub : awayClub;
      match.events.unshift({
        id: uid('ev-pen'),
        minute: 90,
        type: 'FIM',
        clubId: penWinner.id,
        text: `PÊNALTIS! ${penWinner.name} vence por ${penH} x ${penA} (${homeClub.shortName} ${penH} x ${penA} ${awayClub.shortName}) e avança!`,
      });
    }
    const homeWonCup = gd > 0 || (gd === 0 && (fixture.penHome ?? 0) > (fixture.penAway ?? 0));
    const cupWinner = homeWonCup ? homeClub : awayClub;
    const cupLoser = homeWonCup ? awayClub : homeClub;
    cupWinner.cash += 2_500_000;
    cupWinner.budget += 1_000_000;
    cupLoser.cash += 1_000_000;
  }

  const goalCounts = new Map<string, number>();
  const assistCounts = new Map<string, number>();

  for (const ev of match.events) {
    if (ev.type === 'GOL' && ev.playerId) {
      goalCounts.set(ev.playerId, (goalCounts.get(ev.playerId) ?? 0) + 1);
      if (ev.assistPlayerId) {
        assistCounts.set(ev.assistPlayerId, (assistCounts.get(ev.assistPlayerId) ?? 0) + 1);
      }
    }
  }

  for (const token of match.players) {
    const p = room.players[token.id];
    if (!p) continue;
    const isHome = token.clubId === match.homeClubId;
    const won = isHome
      ? gd > 0 || (isCupMatch && gd === 0 && (fixture.penHome ?? 0) > (fixture.penAway ?? 0))
      : gd < 0 || (isCupMatch && gd === 0 && (fixture.penAway ?? 0) > (fixture.penHome ?? 0));
    const lost = isHome
      ? gd < 0 || (isCupMatch && gd === 0 && (fixture.penHome ?? 0) < (fixture.penAway ?? 0))
      : gd > 0 || (isCupMatch && gd === 0 && (fixture.penAway ?? 0) < (fixture.penHome ?? 0));

    const goals = goalCounts.get(p.id) ?? 0;
    const assists = assistCounts.get(p.id) ?? 0;
    const rating = clamp(
      6.4 +
        goals * 1.0 +
        assists * 0.6 +
        (won ? 0.4 : lost ? -0.3 : 0.1) -
        (token.hasRed ? 1.5 : token.hasYellow ? 0.2 : 0),
      4.5,
      10.0
    );

    p.seasonStats.apps += 1;
    p.seasonStats.goals += goals;
    p.seasonStats.assists += assists;
    if (token.hasYellow) p.seasonStats.yellowCards += 1;
    if (token.hasRed) {
      p.seasonStats.redCards += 1;
      p.suspendedMatches = 1;
    }
    p.seasonStats.ratingSum = Number((p.seasonStats.ratingSum + rating).toFixed(1));
    p.form = Number((p.form * 0.6 + rating * 0.4).toFixed(1));
    p.stamina = clamp(Math.round(token.stamina), 25, 100);
    p.sharpness = clamp((p.sharpness ?? 75) + 5, 45, 99);
    p.fatigue = clamp((p.fatigue ?? 12) + 13, 0, 100);
    p.morale = clamp(p.morale + (won ? 5 : lost ? -4 : 1) + goals * 3, 25, 99);

    // Youth / Base players evolve faster when earning first-team match minutes
    const hiddenCeiling = Math.min(p.pot, Math.round((p.hiddenPotential ?? p.pot * 2) / 2));
    if ((p.squadTier === 'BASE' || p.age <= 21) && p.ovr < hiddenCeiling && rating >= 6.8 && Math.random() < 0.28) {
      p.ovr = Math.min(hiddenCeiling, p.ovr + 1);
      p.attributes.passing = Math.min(99, p.attributes.passing + 1);
      p.attributes.dribbling = Math.min(99, p.attributes.dribbling + 1);
      if (p.fmAttributes) {
        p.fmAttributes.decisions = Math.min(20, p.fmAttributes.decisions + 1);
      }
    }

    const clubLeagueId = token.clubId === homeClub.id ? homeClub.leagueId : awayClub.leagueId;
    p.marketValue = recalculateDynamicMarketValue(p, clubLeagueId);
  }

  const attendance = Math.round(homeClub.stadiumCapacity * (0.68 + Math.random() * 0.28));
  const ticketIncome = attendance * 85;
  homeClub.cash += ticketIncome;
  homeClub.budget += Math.round(ticketIncome * 0.35);

  const homeWonFinal = gd > 0 || (isCupMatch && gd === 0 && (fixture.penHome ?? 0) > (fixture.penAway ?? 0));
  const awayWonFinal = gd < 0 || (isCupMatch && gd === 0 && (fixture.penAway ?? 0) > (fixture.penHome ?? 0));

  updateClubBoardAndManager(
    room,
    homeClub,
    awayClub,
    homeWonFinal ? 'WIN' : awayWonFinal ? 'LOSS' : 'DRAW',
    gd,
    true
  );
  updateClubBoardAndManager(
    room,
    awayClub,
    homeClub,
    awayWonFinal ? 'WIN' : homeWonFinal ? 'LOSS' : 'DRAW',
    -gd,
    false
  );

  if (isCupMatch && fixture.cupId) {
    advanceCupBracketIfReady(room, fixture.cupId);
  }

  if (homeClub.managerId || awayClub.managerId || isCupMatch || Math.abs(gd) >= 3) {
    const compName = isCupMatch
      ? `${match.cupName ?? 'Copa'} (${match.cupStage ?? ''})`
      : `${room.leagues[homeClub.leagueId]?.name ?? ''} (R${match.round})`;
    const penSuffix =
      isCupMatch && gd === 0 && fixture.penHome !== undefined
        ? ` (Pên: ${fixture.penHome}-${fixture.penAway})`
        : '';
    room.news.unshift({
      id: uid('news'),
      timestamp: Date.now(),
      type: isCupMatch ? 'COPA' : 'RESULTADO',
      text: `${compName}: ${homeClub.name} ${match.homeGoals} x ${match.awayGoals} ${awayClub.name}${penSuffix}.`,
    });
  }
  room.news = room.news.slice(0, 40);
  publishMatchMediaAndSocial(room, match);

  clearMatchMeta(match.matchId);
}
