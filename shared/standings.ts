import type { Club, Fixture, LeagueId } from './types.ts';

export type StandingsZoneKind =
  | 'CONTINENTAL_MAIN'
  | 'PRE_LIBERTADORES'
  | 'EUROPA_SUL'
  | 'CONFERENCE'
  | 'PLAYOFF_RELEGATION'
  | 'RELEGATION'
  | 'NONE';

export interface LeagueZoneInfo {
  kind: StandingsZoneKind;
  label: string;
  textClass: string;
  rowAccentClass: string;
}

export function getLeagueTiebreakerSummary(leagueId: LeagueId | string | undefined): string {
  switch (leagueId) {
    case 'BRASILEIRAO_A':
    case 'BRASILEIRAO_B':
      return 'Desempate: Pontos > Vitórias > Saldo de Gols > Gols Pró';
    case 'LA_LIGA':
    case 'SERIE_A_IT':
      return 'Desempate: Pontos > Confronto Direto > Saldo de Gols > Gols Pró';
    default:
      return 'Desempate: Pontos > Saldo de Gols > Gols Pró > Vitórias';
  }
}

export function getLeagueZoneInfo(
  leagueId: LeagueId | string | undefined,
  position: number,
  totalClubs: number
): LeagueZoneInfo {
  if (leagueId === 'BRASILEIRAO_A' || leagueId === 'BRASILEIRAO_B') {
    if (position <= 4) {
      return {
        kind: 'CONTINENTAL_MAIN',
        label: 'Libertadores (G4)',
        textClass: 'text-emerald-400',
        rowAccentClass: 'border-l-2 border-l-emerald-500',
      };
    }
    if (position <= 6) {
      return {
        kind: 'PRE_LIBERTADORES',
        label: 'Pré-Libertadores (G5-G6)',
        textClass: 'text-sky-400',
        rowAccentClass: 'border-l-2 border-l-sky-500',
      };
    }
    if (position <= 12) {
      return {
        kind: 'EUROPA_SUL',
        label: 'Sul-Americana (G7-G12)',
        textClass: 'text-amber-400',
        rowAccentClass: 'border-l-2 border-l-amber-500/80',
      };
    }
    if (position > Math.max(0, totalClubs - 4)) {
      return {
        kind: 'RELEGATION',
        label: 'Rebaixamento (Z4)',
        textClass: 'text-rose-400',
        rowAccentClass: 'border-l-2 border-l-rose-500',
      };
    }
    return { kind: 'NONE', label: '', textClass: 'text-slate-400', rowAccentClass: '' };
  }

  if (leagueId === 'BUNDESLIGA' || leagueId === 'LIGUE_1') {
    if (position <= 4) {
      return {
        kind: 'CONTINENTAL_MAIN',
        label: 'Champions League (Top 4)',
        textClass: 'text-emerald-400',
        rowAccentClass: 'border-l-2 border-l-emerald-500',
      };
    }
    if (position === 5) {
      return {
        kind: 'EUROPA_SUL',
        label: 'Europa League (5º)',
        textClass: 'text-sky-400',
        rowAccentClass: 'border-l-2 border-l-sky-500',
      };
    }
    if (position === 6) {
      return {
        kind: 'CONFERENCE',
        label: 'Conference League (6º)',
        textClass: 'text-amber-400',
        rowAccentClass: 'border-l-2 border-l-amber-500',
      };
    }
    if (position === totalClubs - 2 && totalClubs >= 10) {
      return {
        kind: 'PLAYOFF_RELEGATION',
        label: 'Play-off Rebaixamento (16º)',
        textClass: 'text-orange-400',
        rowAccentClass: 'border-l-2 border-l-orange-500',
      };
    }
    if (position > Math.max(0, totalClubs - 2)) {
      return {
        kind: 'RELEGATION',
        label: 'Rebaixamento Direto',
        textClass: 'text-rose-400',
        rowAccentClass: 'border-l-2 border-l-rose-500',
      };
    }
    return { kind: 'NONE', label: '', textClass: 'text-slate-400', rowAccentClass: '' };
  }

  // Premier League, LaLiga, Serie A (20 clubs)
  if (position <= 4) {
    return {
      kind: 'CONTINENTAL_MAIN',
      label: 'Champions League (Top 4)',
      textClass: 'text-emerald-400',
      rowAccentClass: 'border-l-2 border-l-emerald-500',
    };
  }
  if (position === 5) {
    return {
      kind: 'EUROPA_SUL',
      label: 'Europa League (5º)',
      textClass: 'text-sky-400',
      rowAccentClass: 'border-l-2 border-l-sky-500',
    };
  }
  if (position === 6) {
    return {
      kind: 'CONFERENCE',
      label: 'Conference League (6º)',
      textClass: 'text-amber-400',
      rowAccentClass: 'border-l-2 border-l-amber-500',
    };
  }
  if (position > Math.max(0, totalClubs - 3)) {
    return {
      kind: 'RELEGATION',
      label: 'Rebaixamento (Z3)',
      textClass: 'text-rose-400',
      rowAccentClass: 'border-l-2 border-l-rose-500',
    };
  }
  return { kind: 'NONE', label: '', textClass: 'text-slate-400', rowAccentClass: '' };
}

function computeHeadToHeadTable(
  tiedClubIds: Set<string>,
  fixtures: Fixture[],
  leagueId: string
): Map<string, { points: number; gd: number; gf: number; played: number }> {
  const table = new Map<string, { points: number; gd: number; gf: number; played: number }>();
  for (const id of tiedClubIds) {
    table.set(id, { points: 0, gd: 0, gf: 0, played: 0 });
  }
  for (const f of fixtures) {
    if (!f.played || f.cupId || f.leagueId !== leagueId) continue;
    if (!tiedClubIds.has(f.homeClubId) || !tiedClubIds.has(f.awayClubId)) continue;
    const h = table.get(f.homeClubId)!;
    const a = table.get(f.awayClubId)!;
    h.played += 1;
    a.played += 1;
    h.gf += f.homeGoals;
    a.gf += f.awayGoals;
    h.gd += f.homeGoals - f.awayGoals;
    a.gd += f.awayGoals - f.homeGoals;
    if (f.homeGoals > f.awayGoals) {
      h.points += 3;
    } else if (f.awayGoals > f.homeGoals) {
      a.points += 3;
    } else {
      h.points += 1;
      a.points += 1;
    }
  }
  return table;
}

export function sortLeagueStandings(
  clubs: Club[],
  fixtures: Fixture[],
  leagueId: LeagueId | string
): Club[] {
  const isBrazil = leagueId === 'BRASILEIRAO_A' || leagueId === 'BRASILEIRAO_B';
  const usesHeadToHead = leagueId === 'LA_LIGA' || leagueId === 'SERIE_A_IT';

  if (!usesHeadToHead) {
    return [...clubs].sort((a, b) => {
      if (b.stats.points !== a.stats.points) return b.stats.points - a.stats.points;
      const gdA = a.stats.gf - a.stats.ga;
      const gdB = b.stats.gf - b.stats.ga;
      if (isBrazil) {
        // Brasil: Pontos > Vitórias > Saldo de Gols > Gols Pró
        if (b.stats.won !== a.stats.won) return b.stats.won - a.stats.won;
        if (gdB !== gdA) return gdB - gdA;
        if (b.stats.gf !== a.stats.gf) return b.stats.gf - a.stats.gf;
      } else {
        // Inglaterra / Alemanha / França: Pontos > Saldo de Gols > Gols Pró > Vitórias
        if (gdB !== gdA) return gdB - gdA;
        if (b.stats.gf !== a.stats.gf) return b.stats.gf - a.stats.gf;
        if (b.stats.won !== a.stats.won) return b.stats.won - a.stats.won;
      }
      return a.name.localeCompare(b.name);
    });
  }

  // Espanha / Itália: Pontos > Confronto Direto (mini-tabela entre empatados) > Saldo > Gols Pró
  const byPoints = new Map<number, Club[]>();
  for (const c of clubs) {
    const grp = byPoints.get(c.stats.points) ?? [];
    grp.push(c);
    byPoints.set(c.stats.points, grp);
  }

  const sortedPoints = Array.from(byPoints.keys()).sort((a, b) => b - a);
  const result: Club[] = [];

  for (const pts of sortedPoints) {
    const group = byPoints.get(pts)!;
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    const tiedIds = new Set(group.map((c) => c.id));
    const h2h = computeHeadToHeadTable(tiedIds, fixtures, leagueId);

    group.sort((a, b) => {
      const ha = h2h.get(a.id)!;
      const hb = h2h.get(b.id)!;
      if (ha.played > 0 || hb.played > 0) {
        if (hb.points !== ha.points) return hb.points - ha.points;
        if (hb.gd !== ha.gd) return hb.gd - ha.gd;
        if (hb.gf !== ha.gf) return hb.gf - ha.gf;
      }
      const gdA = a.stats.gf - a.stats.ga;
      const gdB = b.stats.gf - b.stats.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.stats.gf !== a.stats.gf) return b.stats.gf - a.stats.gf;
      if (b.stats.won !== a.stats.won) return b.stats.won - a.stats.won;
      return a.name.localeCompare(b.name);
    });

    result.push(...group);
  }

  return result;
}
