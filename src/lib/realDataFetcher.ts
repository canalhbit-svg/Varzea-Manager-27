import type { Club, LeagueId, RoomState } from '../../shared/types';
import {
  generateClubDepthPlayers,
  generateClubStaff,
} from '../../shared/databaseGenerator';
import { autoPickLineup, createInitialRoom } from '../../server/seedData';

export interface RealDataSyncProgress {
  pct: number;
  step: string;
  updatedCrests: number;
  totalClubs: number;
}

export interface RealDataSyncReport {
  totalClubs: number;
  syncedCrests: number;
  enrichedClubs: number;
  sourcesUsed: string[];
  failures: number;
}

/**
 * Curated English Wikipedia page titles so Wikimedia returns official high-res club crests
 * in batch without hitting TheSportsDB free-key 10-team limit.
 */
const WIKI_CLUB_TITLES: Record<string, string> = {
  // Brasileirão Série A (20)
  fla: 'CR Flamengo',
  pal: 'Sociedade Esportiva Palmeiras',
  bot: 'Botafogo de Futebol e Regatas',
  cam: 'Clube Atlético Mineiro',
  sao: 'São Paulo FC',
  int: 'Sport Club Internacional',
  cor: 'Sport Club Corinthians Paulista',
  cru: 'Cruzeiro Esporte Clube',
  gre: 'Grêmio Foot-Ball Porto Alegrense',
  bah: 'Esporte Clube Bahia',
  for: 'Fortaleza Esporte Clube',
  vas: 'CR Vasco da Gama',
  flu: 'Fluminense FC',
  bra: 'Red Bull Bragantino',
  san: 'Santos FC',
  vit: 'Esporte Clube Vitória',
  'juv-rs': 'Esporte Clube Juventude',
  cea: 'Ceará Sporting Club',
  spo: 'Sport Club do Recife',
  mir: 'Mirassol Futebol Clube',

  // Premier League (20)
  mci: 'Manchester City F.C.',
  ars: 'Arsenal F.C.',
  liv: 'Liverpool F.C.',
  che: 'Chelsea F.C.',
  mun: 'Manchester United F.C.',
  new: 'Newcastle United F.C.',
  tot: 'Tottenham Hotspur F.C.',
  avl: 'Aston Villa F.C.',
  bha: 'Brighton & Hove Albion F.C.',
  nfo: 'Nottingham Forest F.C.',
  whu: 'West Ham United F.C.',
  ful: 'Fulham F.C.',
  bre: 'Brentford F.C.',
  bou: 'AFC Bournemouth',
  eve: 'Everton F.C.',
  cry: 'Crystal Palace F.C.',
  wol: 'Wolverhampton Wanderers F.C.',
  lei: 'Leicester City F.C.',
  ips: 'Ipswich Town F.C.',
  sou: 'Southampton F.C.',

  // LaLiga (20)
  rma: 'Real Madrid CF',
  bar: 'FC Barcelona',
  atm: 'Atlético Madrid',
  ath: 'Athletic Bilbao',
  rso: 'Real Sociedad',
  vil: 'Villarreal CF',
  bet: 'Real Betis',
  sev: 'Sevilla FC',
  val: 'Valencia CF',
  gir: 'Girona FC',
  cel: 'RC Celta de Vigo',
  osa: 'CA Osasuna',
  mll: 'RCD Mallorca',
  ray: 'Rayo Vallecano',
  get: 'Getafe CF',
  esp: 'RCD Espanyol',
  alv: 'Deportivo Alavés',
  lpa: 'UD Las Palmas',
  leg: 'CD Leganés',
  vll: 'Real Valladolid',

  // Serie A Itália (20)
  imi: 'Inter Milan',
  mil: 'AC Milan',
  juv: 'Juventus FC',
  nap: 'SSC Napoli',
  rom: 'AS Roma',
  ata: 'Atalanta BC',
  laz: 'SS Lazio',
  fio: 'ACF Fiorentina',
  bol: 'Bologna FC 1909',
  tor: 'Torino FC',
  udi: 'Udinese Calcio',
  gen: 'Genoa CFC',
  cag: 'Cagliari Calcio',
  par: 'Parma Calcio 1913',
  ver: 'Hellas Verona FC',
  lec: 'US Lecce',
  com: 'Como 1907',
  emp: 'Empoli FC',
  ven: 'Venezia FC',
  mnz: 'AC Monza',

  // Bundesliga (18)
  bay: 'FC Bayern Munich',
  lev: 'Bayer 04 Leverkusen',
  bvb: 'Borussia Dortmund',
  rbl: 'RB Leipzig',
  sge: 'Eintracht Frankfurt',
  vfb: 'VfB Stuttgart',
  scf: 'SC Freiburg',
  m05: '1. FSV Mainz 05',
  bmg: 'Borussia Mönchengladbach',
  wob: 'VfL Wolfsburg',
  svw: 'SV Werder Bremen',
  fca: 'FC Augsburg',
  fcu: '1. FC Union Berlin',
  tsg: 'TSG 1899 Hoffenheim',
  stp: 'FC St. Pauli',
  hdh: '1. FC Heidenheim',
  ksv: 'Holstein Kiel',
  'boc-de': 'VfL Bochum',

  // Ligue 1 (18)
  psg: 'Paris Saint-Germain F.C.',
  mar: 'Olympique de Marseille',
  mon: 'AS Monaco FC',
  lil: 'Lille OSC',
  ogc: 'OGC Nice',
  lyo: 'Olympique Lyonnais',
  str: 'RC Strasbourg Alsace',
  len: 'RC Lens',
  'bre-fr': 'Stade Brestois 29',
  ren: 'Stade Rennais F.C.',
  tou: 'Toulouse FC',
  aux: 'AJ Auxerre',
  nan: 'FC Nantes',
  ang: 'Angers SCO',
  rei: 'Stade de Reims',
  ste: 'AS Saint-Étienne',
  leh: 'Le Havre AC',
  mtp: 'Montpellier HSC',
};

const CLUB_SEARCH_ALIASES: Record<string, string[]> = {
  fla: ['flamengo', 'cr flamengo'],
  pal: ['palmeiras', 'se palmeiras'],
  bot: ['botafogo', 'botafogo fr'],
  cam: ['atletico mineiro', 'atletico-mg'],
  sao: ['sao paulo', 'sao paulo fc'],
  int: ['internacional', 'sc internacional'],
  cor: ['corinthians', 'sc corinthians'],
  cru: ['cruzeiro', 'cruzeiro ec'],
  gre: ['gremio', 'gremio fbpa'],
  bah: ['bahia', 'ec bahia'],
  for: ['fortaleza', 'fortaleza ec'],
  vas: ['vasco da gama', 'cr vasco da gama'],
  flu: ['fluminense', 'fluminense fc'],
  bra: ['rb bragantino', 'red bull bragantino'],
  san: ['santos', 'santos fc'],
  vit: ['vitoria', 'ec vitoria'],
  'juv-rs': ['juventude', 'ec juventude'],
  cea: ['ceara', 'ceara sc'],
  spo: ['sport recife', 'sport club do recife'],
  mir: ['mirassol', 'mirassol fc'],
  imi: ['inter milan', 'internazionale', 'fc internazionale milano'],
  mil: ['ac milan', 'milan'],
  atm: ['atletico madrid', 'atletico de madrid'],
  ath: ['athletic bilbao', 'athletic club'],
  bay: ['bayern munich', 'fc bayern munchen', 'bayern munchen'],
  lev: ['bayer leverkusen', 'bayer 04 leverkusen'],
  bvb: ['borussia dortmund'],
  rbl: ['rb leipzig'],
  sge: ['eintracht frankfurt'],
  vfb: ['vfb stuttgart', 'stuttgart'],
  psg: ['paris saint germain', 'paris saint-germain'],
  mar: ['olympique marseille', 'olympique de marseille'],
  lyo: ['olympique lyonnais', 'lyon'],
  mun: ['manchester united'],
  mci: ['manchester city'],
  whu: ['west ham united', 'west ham'],
  nfo: ['nottingham forest'],
  wol: ['wolverhampton wanderers', 'wolverhampton'],
};

function normalizeClubKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.(png|svg|jpg|webp)$/i, '')
    .replace(/['’`]/g, '')
    .replace(/\b(fc|cf|sc|ac|cr|se|ec|sv|vfb|vfl|tsg|ogc|rc|aj|as|us|ss|ssc|acf|rcd|ca|cd|ud|afc|osc|hsc|sco)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function encodeGitHubPath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function fetchFootballLogosMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const res = await fetch(
      'https://api.github.com/repos/luukhopman/football-logos/git/trees/master?recursive=1'
    );
    if (!res.ok) return map;
    const data = (await res.json()) as {
      tree?: Array<{ path: string; type: string }>;
    };
    for (const item of data.tree ?? []) {
      if (item.type !== 'blob' || !item.path.startsWith('logos/') || !item.path.endsWith('.png')) {
        continue;
      }
      const filename = item.path.split('/').pop() ?? '';
      const rawUrl = `https://raw.githubusercontent.com/luukhopman/football-logos/master/${encodeGitHubPath(item.path)}`;
      const exactNorm = filename
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\.png$/i, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      const strippedNorm = normalizeClubKey(filename);
      if (exactNorm && !map.has(exactNorm)) map.set(exactNorm, rawUrl);
      if (strippedNorm && !map.has(strippedNorm)) map.set(strippedNorm, rawUrl);
    }
  } catch {
    // Non-fatal; Wikipedia/Wikimedia & TheSportsDB remain active
  }
  return map;
}

async function fetchWikimediaCrests(titles: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const chunkSize = 35;
  for (let i = 0; i < titles.length; i += chunkSize) {
    const batch = titles.slice(i, i + chunkSize);
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      redirects: '1',
      prop: 'pageimages',
      piprop: 'thumbnail|original',
      pithumbsize: '256',
      titles: batch.join('|'),
    });
    try {
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        query?: {
          normalized?: Array<{ from: string; to: string }>;
          redirects?: Array<{ from: string; to: string }>;
          pages?: Record<
            string,
            {
              title?: string;
              thumbnail?: { source?: string };
              original?: { source?: string };
            }
          >;
        };
      };
      const pages = Object.values(json.query?.pages ?? {});
      const byTitle = new Map<string, string>();
      for (const pg of pages) {
        if (!pg.title) continue;
        // Prefer PNG thumbnail for vector SVGs or oversized emblems; fallback to original
        const src = pg.thumbnail?.source || pg.original?.source;
        if (src) {
          byTitle.set(pg.title.toLowerCase(), src);
        }
      }
      const normMap = new Map<string, string>();
      for (const n of json.query?.normalized ?? []) normMap.set(n.from.toLowerCase(), n.to.toLowerCase());
      const redMap = new Map<string, string>();
      for (const r of json.query?.redirects ?? []) redMap.set(r.from.toLowerCase(), r.to.toLowerCase());

      for (const requested of batch) {
        let cur = requested.toLowerCase();
        if (normMap.has(cur)) cur = normMap.get(cur)!;
        if (redMap.has(cur)) cur = redMap.get(cur)!;
        const found = byTitle.get(cur);
        if (found) result[requested] = found;
      }
    } catch {
      // Continue remaining batches
    }
  }
  return result;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchTheSportsDbBadge(clubName: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(clubName)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      teams?: Array<{ strTeam?: string; strBadge?: string; strLogo?: string; strSport?: string }> | null;
    };
    const soccerTeam = (data.teams ?? []).find(
      (t) => (!t.strSport || t.strSport === 'Soccer') && (t.strBadge || t.strLogo)
    );
    return soccerTeam?.strBadge || soccerTeam?.strLogo || null;
  } catch {
    return null;
  }
}

/**
 * Ensures 100% of the 6 leagues (116 clubs), 25 senior + 16 Sub-20/23 base + 5 staff per club
 * are populated in R$ annual, and resolves high-resolution real club crests using:
 * 1) GitHub luukhopman/football-logos
 * 2) Wikipedia/Wikimedia Public API
 * 3) TheSportsDB (key 123, strictly <= 30 req/min rate limit as supplement)
 */
export async function syncLeaguesAndCrests(
  baseRoom: RoomState,
  options?: {
    leagueIds?: LeagueId[];
    includeTheSportsDb?: boolean;
    onProgress?: (progress: RealDataSyncProgress) => void;
  }
): Promise<{ room: RoomState; report: RealDataSyncReport }> {
  const room: RoomState = structuredClone(baseRoom);
  const targetLeagues = options?.leagueIds?.length
    ? new Set(options.leagueIds)
    : (new Set(Object.keys(room.leagues)) as Set<string>);

  const emit = (pct: number, step: string, updatedCrests: number, totalClubs: number) => {
    options?.onProgress?.({ pct: Math.min(100, Math.round(pct)), step, updatedCrests, totalClubs });
  };

  // Step 1: Ensure baseline 6 leagues / 116 clubs exist and have full Senior + Youth + Staff depth
  emit(5, 'Verificando integridade das 6 ligas (116 clubes) e elencos em R$ Anual...', 0, Object.keys(room.clubs).length);
  const canonical = createInitialRoom(room.roomCode, room.saveName);
  for (const [lid, lg] of Object.entries(canonical.leagues)) {
    if (!room.leagues[lid]) room.leagues[lid] = lg;
  }
  for (const [cid, c] of Object.entries(canonical.clubs)) {
    if (!room.clubs[cid]) {
      room.clubs[cid] = c;
    }
  }

  const usedNames = new Set(Object.values(room.players).map((p) => p.name));
  let enrichedClubs = 0;

  for (const club of Object.values(room.clubs)) {
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    const senior = clubPlayers.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL');
    const base = clubPlayers.filter((p) => p.squadTier === 'BASE');

    if (senior.length < 25 || base.length < 16) {
      const added = generateClubDepthPlayers({
        clubId: club.id,
        clubName: club.name,
        leagueId: club.leagueId,
        clubRep: club.reputation ?? 75,
        existingPlayers: senior,
        usedNames,
      });
      // Add only missing tier quotas to avoid duplicating already-generated base players
      const needSenior = Math.max(0, 25 - senior.length);
      const needBase = Math.max(0, 16 - base.length);
      let addedS = 0;
      let addedB = 0;
      for (const np of added) {
        if (np.squadTier === 'PRINCIPAL' && addedS < needSenior) {
          room.players[np.id] = np;
          addedS += 1;
        } else if (np.squadTier === 'BASE' && addedB < needBase) {
          room.players[np.id] = np;
          addedB += 1;
        }
      }
      const fullSenior = Object.values(room.players).filter(
        (p) => p.clubId === club.id && (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL'
      );
      if (club.lineupIds.length < 11) {
        const picked = autoPickLineup(fullSenior, club.formation);
        club.lineupIds = picked.lineupIds;
        club.benchIds = picked.benchIds;
      }
      enrichedClubs += 1;
    }

    if (!club.staff || club.staff.length < 5) {
      club.staff = generateClubStaff(club.id, club.leagueId, club.reputation ?? 75, usedNames);
      enrichedClubs += 1;
    }
  }

  const targetClubs = Object.values(room.clubs).filter((c) => targetLeagues.has(c.leagueId));
  const totalClubs = targetClubs.length;
  const sourcesUsed: string[] = [];
  let syncedCrests = 0;
  let failures = 0;

  // Step 2: Fetch GitHub luukhopman/football-logos repository tree (no 10-team limit!)
  emit(18, 'Consultando repositório GitHub luukhopman/football-logos...', 0, totalClubs);
  const logoMap = await fetchFootballLogosMap();
  if (logoMap.size > 0) {
    sourcesUsed.push('GitHub (luukhopman/football-logos)');
    for (const club of targetClubs) {
      if (club.crestUrl) continue;
      const candidates = [
        ...(CLUB_SEARCH_ALIASES[club.id] ?? []),
        club.name.toLowerCase(),
        normalizeClubKey(club.name),
      ];
      for (const cand of candidates) {
        const hit = logoMap.get(cand);
        if (hit) {
          club.crestUrl = hit;
          syncedCrests += 1;
          break;
        }
      }
    }
  }

  // Step 3: Batch query Wikipedia/Wikimedia API for missing or all curated club emblems
  emit(
    45,
    'Buscando escudos oficiais em alta resolução via Wikipedia / Wikimedia API...',
    syncedCrests,
    totalClubs
  );
  const missingAfterGit = targetClubs.filter((c) => !c.crestUrl);
  if (missingAfterGit.length > 0) {
    const titleToClubIds = new Map<string, Club[]>();
    for (const c of missingAfterGit) {
      const title = WIKI_CLUB_TITLES[c.id] || c.name;
      const list = titleToClubIds.get(title) ?? [];
      list.push(c);
      titleToClubIds.set(title, list);
    }
    const wikiCrests = await fetchWikimediaCrests(Array.from(titleToClubIds.keys()));
    if (Object.keys(wikiCrests).length > 0) {
      sourcesUsed.push('Wikipedia / Wikimedia API');
      for (const [title, clubsForTitle] of titleToClubIds.entries()) {
        const url = wikiCrests[title];
        if (!url) continue;
        for (const c of clubsForTitle) {
          c.crestUrl = url;
          syncedCrests += 1;
        }
      }
    }
  }

  // Step 4: Supplement remaining clubs with TheSportsDB free key '123' respecting 30 req/min
  const stillMissing = targetClubs.filter((c) => !c.crestUrl);
  if (options?.includeTheSportsDb !== false && stillMissing.length > 0) {
    sourcesUsed.push('TheSportsDB (chave 123 · complemento)');
    const maxLookups = Math.min(stillMissing.length, 15);
    for (let i = 0; i < maxLookups; i++) {
      const club = stillMissing[i];
      const pct = 72 + Math.round(((i + 1) / maxLookups) * 24);
      emit(
        pct,
        `Complementando via TheSportsDB (${i + 1}/${maxLookups}): ${club.name}...`,
        syncedCrests,
        totalClubs
      );
      const badge = await fetchTheSportsDbBadge(club.name);
      if (badge) {
        club.crestUrl = badge;
        syncedCrests += 1;
      } else {
        failures += 1;
      }
      if (i < maxLookups - 1) {
        // 2.1s throttle strictly respects TheSportsDB free 30 req/min limit
        await sleep(2100);
      }
    }
    if (stillMissing.length > maxLookups) {
      failures += stillMissing.length - maxLookups;
    }
  } else {
    failures += stillMissing.length;
  }

  // Count total clubs with crestUrl (including pre-existing)
  const totalWithCrest = targetClubs.filter((c) => Boolean(c.crestUrl)).length;
  room.updatedAt = Date.now();
  room.news.unshift({
    id: `news-realdb-${Date.now()}`,
    timestamp: Date.now(),
    type: 'LIGA',
    text: `DATABASE SINCRONIZADA: ${totalWithCrest}/${totalClubs} clubes com escudos reais e elencos completos (25 Pro + 16 Base + 5 Staff) em R$ Anual!`,
  });
  room.news = room.news.slice(0, 40);

  emit(100, 'Sincronização concluída com sucesso!', totalWithCrest, totalClubs);

  return {
    room,
    report: {
      totalClubs,
      syncedCrests: totalWithCrest,
      enrichedClubs,
      sourcesUsed: sourcesUsed.length > 0 ? sourcesUsed : ['Fallback SVG Local'],
      failures,
    },
  };
}
