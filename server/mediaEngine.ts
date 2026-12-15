import type {
  Club,
  LeagueId,
  LiveMatchState,
  MediaArticle,
  MediaType,
  Player,
  RoomState,
  SocialPost,
  SocialReply,
} from '../shared/types.ts';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatBRL(val: number): string {
  if (val >= 1_000_000) {
    return `R$ ${(val / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (val >= 1_000) {
    return `R$ ${Math.round(val / 1_000)} mil`;
  }
  return `R$ ${val}`;
}

interface CountryOutletSpec {
  outletName: string;
  mediaType: MediaType;
  podcastHost?: string;
  podcastDuration?: string;
}

const COUNTRY_OUTLETS: Record<string, CountryOutletSpec[]> = {
  Brasil: [
    { outletName: 'ge.globo', mediaType: 'JORNAL' },
    { outletName: 'UOL Esporte', mediaType: 'JORNAL' },
    { outletName: 'Placar', mediaType: 'JORNAL' },
    { outletName: 'ESPN Brasil', mediaType: 'TV_ESPORTE' },
    { outletName: 'CazéTV', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Charla Podcast',
      mediaType: 'PODCAST',
      podcastHost: 'Beto Júnior & Bruno Cantarelli',
      podcastDuration: '58 min',
    },
    {
      outletName: 'Posse de Bola',
      mediaType: 'PODCAST',
      podcastHost: 'Arnaldo, Tironi & Mauro Cezar',
      podcastDuration: '47 min',
    },
  ],
  Argentina: [
    { outletName: 'Diario Olé', mediaType: 'JORNAL' },
    { outletName: 'TyC Sports', mediaType: 'TV_ESPORTE' },
    { outletName: 'ESPN Argentina', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Clank! Podcast',
      mediaType: 'PODCAST',
      podcastHost: 'Juan Pablo Varsky',
      podcastDuration: '52 min',
    },
  ],
  'América do Sul': [
    { outletName: 'Ovación Uruguay', mediaType: 'JORNAL' },
    { outletName: 'El Gráfico', mediaType: 'JORNAL' },
    { outletName: 'Caracol Deportes', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Fútbol Sudamericano Podcast',
      mediaType: 'PODCAST',
      podcastHost: 'Diego Latorre & convidados',
      podcastDuration: '44 min',
    },
  ],
  Inglaterra: [
    { outletName: 'BBC Sport', mediaType: 'JORNAL' },
    { outletName: 'The Athletic', mediaType: 'JORNAL' },
    { outletName: 'Sky Sports', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'The Rest Is Football',
      mediaType: 'PODCAST',
      podcastHost: 'Gary Lineker, Alan Shearer & Micah Richards',
      podcastDuration: '49 min',
    },
  ],
  Espanha: [
    { outletName: 'Marca', mediaType: 'JORNAL' },
    { outletName: 'Diario AS', mediaType: 'JORNAL' },
    { outletName: 'El Chiringuito', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'El Larguero (Cadena SER)',
      mediaType: 'PODCAST',
      podcastHost: 'Manu Carreño',
      podcastDuration: '54 min',
    },
  ],
  Itália: [
    { outletName: 'La Gazzetta dello Sport', mediaType: 'JORNAL' },
    { outletName: 'Corriere dello Sport', mediaType: 'JORNAL' },
    { outletName: 'Sky Sport Italia', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Cronache di Spogliatoio',
      mediaType: 'PODCAST',
      podcastHost: 'Fernando Siani & Giuseppe Pastore',
      podcastDuration: '51 min',
    },
  ],
  Alemanha: [
    { outletName: 'Kicker', mediaType: 'JORNAL' },
    { outletName: 'Bild Sport', mediaType: 'JORNAL' },
    { outletName: 'Sky Sport DE', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Rasenfunk',
      mediaType: 'PODCAST',
      podcastHost: 'Max-Jacob Ost',
      podcastDuration: '63 min',
    },
  ],
  França: [
    { outletName: "L'Équipe", mediaType: 'JORNAL' },
    { outletName: 'RMC Sport', mediaType: 'TV_ESPORTE' },
    { outletName: 'Canal+ Foot', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'After Foot RMC',
      mediaType: 'PODCAST',
      podcastHost: 'Daniel Riolo & Gilbert Brisbois',
      podcastDuration: '56 min',
    },
  ],
  'Arábia Saudita': [
    { outletName: 'Arriyadiyah', mediaType: 'JORNAL' },
    { outletName: 'Asharq Al-Awsat Sport', mediaType: 'JORNAL' },
    { outletName: 'SSC Sports', mediaType: 'TV_ESPORTE' },
    {
      outletName: 'Thmanyah Football',
      mediaType: 'PODCAST',
      podcastHost: 'Nawaf Al-Temyat',
      podcastDuration: '45 min',
    },
  ],
};

function pickOutlet(country: string, preferredType?: MediaType): CountryOutletSpec {
  const pool = COUNTRY_OUTLETS[country] ?? COUNTRY_OUTLETS.Brasil;
  const filtered = preferredType ? pool.filter((o) => o.mediaType === preferredType) : pool;
  const list = filtered.length > 0 ? filtered : pool;
  return list[Math.floor(Math.random() * list.length)];
}

function clubHandle(club: Club): string {
  const slug = club.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  return `@${slug.slice(0, 16)}`;
}

const FAN_PERSONAS: Array<{ name: string; handle: string }> = [
  { name: 'Gabriel Arquibancada', handle: '@gabri_torcedor' },
  { name: 'Ana Carolina Fut', handle: '@anacarol_fc' },
  { name: 'Lucas Corneta', handle: '@lucas_corneta99' },
  { name: 'Matheus Setor Norte', handle: '@setornorte' },
  { name: 'Rafaela Tática', handle: '@rafa_prancheta' },
  { name: 'Bruno Camisa 10', handle: '@bruno_camisa10' },
  { name: 'Tiago Olheiro', handle: '@tiago_olheiro' },
  { name: 'Camila Sócio-Torcedora', handle: '@camila_st' },
];

function makeFanReply(
  text: string,
  sentiment: SocialReply['sentiment']
): SocialReply {
  const persona = FAN_PERSONAS[Math.floor(Math.random() * FAN_PERSONAS.length)];
  return {
    id: uid('rep'),
    authorName: persona.name,
    authorHandle: persona.handle,
    text,
    sentiment,
    timestamp: Date.now(),
  };
}

function trimMediaAndSocial(room: RoomState): void {
  room.mediaFeed = room.mediaFeed.slice(0, 60);
  room.socialPosts = room.socialPosts.slice(0, 50);
}

export function seedInitialMediaAndSocial(room: RoomState): void {
  const now = Date.now();
  const initialArticles: MediaArticle[] = [
    {
      id: uid('med'),
      outletName: 'ge.globo',
      mediaType: 'JORNAL',
      country: 'Brasil',
      leagueId: 'BRASILEIRAO_A',
      headline: 'Pré-temporada 26/27 começa com expectativa pela abertura da janela CBF em 10/07',
      summary:
        'Clubes da Série A e Série B aceleram treinos físicos e agendas de amistosos uma semana antes do início oficial da temporada e da janela nacional.',
      tags: ['Pré-Temporada 26/27', 'Janela CBF', 'Série A'],
      timestamp: now - 1000 * 60 * 40,
      sentiment: 'NEUTRO',
    },
    {
      id: uid('med'),
      outletName: 'Charla Podcast',
      mediaType: 'PODCAST',
      country: 'Brasil',
      leagueId: 'BRASILEIRAO_A',
      podcastHost: 'Beto Júnior & Bruno Cantarelli',
      podcastDuration: '58 min',
      headline: 'EP #412: Quem chega mais forte no Brasileirão 26/27 e quais elencos precisam de reforços?',
      summary:
        'Debate completo sobre Flamengo, Palmeiras, Botafogo, Atlético-MG e o impacto das novas diretrizes táticas e físicas na pré-temporada.',
      tags: ['Podcast', 'Brasileirão 26/27', 'Mercado'],
      timestamp: now - 1000 * 60 * 35,
      sentiment: 'POSITIVO',
    },
    {
      id: uid('med'),
      outletName: 'BBC Sport',
      mediaType: 'JORNAL',
      country: 'Inglaterra',
      leagueId: 'PREMIER_LEAGUE',
      headline: 'Premier League 26/27 summer window in full swing ahead of July kickoff',
      summary:
        'Com a janela UEFA aberta, Manchester City, Liverpool e Arsenal disputam alvos de peso enquanto ajustam excursões de pré-temporada.',
      tags: ['Premier League', 'Mercado UEFA', 'Pré-Temporada'],
      timestamp: now - 1000 * 60 * 30,
      sentiment: 'NEUTRO',
    },
    {
      id: uid('med'),
      outletName: 'Marca',
      mediaType: 'JORNAL',
      country: 'Espanha',
      leagueId: 'LA_LIGA',
      headline: 'Real Madrid e Barcelona afiam sistemas táticos para a corrida de La Liga 26/27',
      summary:
        'Intensidade nos treinos de pré-temporada e disputa por ritmo de jogo marcam a semana inicial antes dos amistosos internacionais.',
      tags: ['La Liga', 'El Clásico', 'Tática'],
      timestamp: now - 1000 * 60 * 25,
      sentiment: 'POSITIVO',
    },
    {
      id: uid('med'),
      outletName: 'Diario Olé',
      mediaType: 'JORNAL',
      country: 'Argentina',
      leagueId: 'LIGA_ARGENTINA',
      headline: 'Boca e River preparam elencos na semana prévia à abertura do torneio 26/27',
      summary:
        'Com regras rígidas de estrangeiros na AFA, clubes argentinos analisam mercado sul-americano e ajustam preparação física.',
      tags: ['Liga Argentina', 'AFA', 'Pré-Temporada'],
      timestamp: now - 1000 * 60 * 20,
      sentiment: 'NEUTRO',
    },
    {
      id: uid('med'),
      outletName: 'The Rest Is Football',
      mediaType: 'PODCAST',
      country: 'Inglaterra',
      leagueId: 'PREMIER_LEAGUE',
      podcastHost: 'Gary Lineker, Alan Shearer & Micah Richards',
      podcastDuration: '49 min',
      headline: 'Prévia 26/27: Pressão alta, logística de viagens e os favoritos na Europa',
      summary:
        'Os apresentadores analisam como a logística de deslocamento e o controle de fadiga vão decidir o começo do calendário 2026/27.',
      tags: ['Podcast', 'Europa', 'Fisiologia'],
      timestamp: now - 1000 * 60 * 15,
      sentiment: 'POSITIVO',
    },
    {
      id: uid('med'),
      outletName: 'La Gazzetta dello Sport',
      mediaType: 'JORNAL',
      country: 'Itália',
      leagueId: 'SERIE_A_IT',
      headline: 'Serie A 26/27: Inter, Napoli e Juventus focam em organização defensiva e contra-ataque',
      summary:
        'Treinadores italianos testam variações com três zagueiros e linhas médias antes da estreia.',
      tags: ['Serie A', 'Calcio', 'Tática'],
      timestamp: now - 1000 * 60 * 12,
      sentiment: 'NEUTRO',
    },
    {
      id: uid('med'),
      outletName: 'Arriyadiyah',
      mediaType: 'JORNAL',
      country: 'Arábia Saudita',
      leagueId: 'SAUDI_PRO',
      headline: 'Saudi Pro League 26/27 aguarda abertura da janela em 18/07 para grandes negócios',
      summary:
        'Al-Hilal, Al-Nassr e Al-Ittihad preparam propostas milionárias respeitando o limite de 8 estrangeiros.',
      tags: ['Saudi Pro League', 'Mercado', '26/27'],
      timestamp: now - 1000 * 60 * 8,
      sentiment: 'POSITIVO',
    },
  ];

  room.mediaFeed = initialArticles;

  const spotlightClubs = ['fla', 'pal', 'rma', 'mci', 'boc'].filter((id) => room.clubs[id]);
  const initialSocial: SocialPost[] = spotlightClubs.map((clubId, idx) => {
    const c = room.clubs[clubId];
    return {
      id: uid('soc'),
      clubId: c.id,
      authorName: `${c.name} Oficial`,
      authorHandle: clubHandle(c),
      text: `Começamos a pré-temporada 2026/27 no ${c.stadiumName}! Foco total em treinos, condicionamento físico e preparação do elenco para a estreia.`,
      likes: 1840 - idx * 190,
      likedByManagerIds: [],
      category: 'TREINO',
      replies: [
        makeFanReply(
          `Vamos pra cima nessa temporada 26/27! Queremos intensidade desde a pré-temporada!`,
          'EUFORICO'
        ),
        makeFanReply(
          `Marca um amistoso forte logo pra dar ritmo de jogo pros titulares.`,
          'POSITIVO'
        ),
      ],
      timestamp: now - idx * 1000 * 60 * 7,
    };
  });

  room.socialPosts = initialSocial;
}

export function publishMatchMediaAndSocial(room: RoomState, match: LiveMatchState): void {
  const home = room.clubs[match.homeClubId];
  const away = room.clubs[match.awayClubId];
  if (!home || !away) return;

  const isHumanInvolved = Boolean(home.managerId || away.managerId);
  const gd = match.homeGoals - match.awayGoals;
  if (!isHumanInvolved && !match.isFriendly && Math.abs(gd) < 2) return;

  const league = room.leagues[home.leagueId];
  const country = league?.country ?? 'Brasil';
  const paper = pickOutlet(country, 'JORNAL');
  const podcast = pickOutlet(country, 'PODCAST');

  const winner = gd > 0 ? home : gd < 0 ? away : null;
  const loser = gd > 0 ? away : gd < 0 ? home : null;

  const scoreStr = `${home.name} ${match.homeGoals} x ${match.awayGoals} ${away.name}`;
  const headline = match.isFriendly
    ? `Amistoso${match.tourLocation ? ` (${match.tourLocation})` : ''}: ${scoreStr}`
    : winner
      ? `${winner.name} vence ${loser!.name} (${match.homeGoals}-${match.awayGoals}) pela Rodada ${match.round}`
      : `Empate movimentado entre ${home.name} e ${away.name} (${match.homeGoals}-${match.awayGoals})`;

  const summary = match.isFriendly
    ? `Em teste de ritmo e logística${match.tourLocation ? ` em ${match.tourLocation}` : ''}, ${home.shortName} (${match.stats.homeXG.toFixed(1)} xG) e ${away.shortName} (${match.stats.awayXG.toFixed(1)} xG) movimentaram o elenco.`
    : `Com ${match.stats.homePossession}% de posse para o ${home.shortName} e ${match.stats.homeShots + match.stats.awayShots} finalizações no jogo, ${winner ? `o ${winner.name} soma 3 pontos importantes` : 'os dois lados dividem pontos'}.`;

  room.mediaFeed.unshift({
    id: uid('med'),
    outletName: paper.outletName,
    mediaType: paper.mediaType,
    country,
    leagueId: home.leagueId,
    headline,
    summary,
    tags: [
      match.isFriendly ? 'Amistoso' : league?.name ?? 'Liga',
      home.shortName,
      away.shortName,
    ],
    timestamp: Date.now(),
    sentiment: winner?.managerId ? 'POSITIVO' : loser?.managerId ? 'CRITICO' : 'NEUTRO',
  });

  if (isHumanInvolved && (Math.abs(gd) >= 2 || !match.isFriendly)) {
    const focusClub = home.managerId ? home : away;
    const focusWon = (focusClub.id === home.id && gd > 0) || (focusClub.id === away.id && gd < 0);
    const focusLost = (focusClub.id === home.id && gd < 0) || (focusClub.id === away.id && gd > 0);
    room.mediaFeed.unshift({
      id: uid('med'),
      outletName: podcast.outletName,
      mediaType: 'PODCAST',
      country,
      leagueId: focusClub.leagueId,
      podcastHost: podcast.podcastHost,
      podcastDuration: podcast.podcastDuration,
      headline: focusWon
        ? `Análise pós-jogo: O plano tático de ${focusClub.managerName} no ${focusClub.name}`
        : focusLost
          ? `Alerta ligado: O que deu errado para ${focusClub.managerName} no ${focusClub.name}?`
          : `Mesa redonda: ${home.shortName} x ${away.shortName} deixa lições táticas`,
      summary: `Bancada debate escolhas de intensidade, linhas defensivas, xG (${match.stats.homeXG.toFixed(2)} vs ${match.stats.awayXG.toFixed(2)}) e condicionamento físico do elenco.`,
      tags: ['Podcast', 'Pós-Jogo', focusClub.shortName],
      timestamp: Date.now(),
      sentiment: focusWon ? 'POSITIVO' : focusLost ? 'CRITICO' : 'NEUTRO',
    });
  }

  // Club social posts + real-feeling fan replies for human-managed clubs
  for (const club of [home, away]) {
    if (!club.managerId) continue;
    const isClubHome = club.id === home.id;
    const won = isClubHome ? gd > 0 : gd < 0;
    const lost = isClubHome ? gd < 0 : gd > 0;
    const opp = isClubHome ? away : home;

    const replies: SocialReply[] = [];
    if (won) {
      replies.push(
        makeFanReply(
          `QUE ATUAÇÃO! ${club.managerName} acertou demais na prancheta contra o ${opp.shortName}!`,
          'EUFORICO'
        ),
        makeFanReply(
          `Time muito bem treinado, físico sobrando no segundo tempo. Segue o trabalho!`,
          'POSITIVO'
        )
      );
    } else if (lost) {
      replies.push(
        makeFanReply(
          `Tem que cobrar postura e ajustar essa linha defensiva urgente, professor!`,
          'CORNETA'
        ),
        makeFanReply(
          club.nextMatchLogistics.transportMode === 'ONIBUS_LEITO'
            ? `Viagem de ônibus pesou nas pernas do elenco hoje, deu pra ver na marcação.`
            : `Preocupado com a queda de rendimento. Precisamos reagir na próxima semana.`,
          'PREOCUPADO'
        )
      );
    } else {
      replies.push(
        makeFanReply(
          `Empate fora/casa contra o ${opp.shortName} teve pontos positivos, mas faltou caprichar na finalização.`,
          'POSITIVO'
        ),
        makeFanReply(
          `Da próxima vez ajusta a intensidade nos treinos de finalização!`,
          'CORNETA'
        )
      );
    }

    room.socialPosts.unshift({
      id: uid('soc'),
      clubId: club.id,
      authorName: `${club.name} Oficial`,
      authorHandle: clubHandle(club),
      text: match.isFriendly
        ? `Fim de amistoso${match.tourLocation ? ` (${match.tourLocation})` : ''}: ${home.shortName} ${match.homeGoals} x ${match.awayGoals} ${away.shortName}. Bom teste de pré-temporada para ajustar o time.`
        : `Placar final: ${home.shortName} ${match.homeGoals} x ${match.awayGoals} ${away.shortName}. Obrigado pelo apoio da nossa torcida!`,
      likes: won ? 4200 + Math.floor(Math.random() * 1800) : lost ? 980 : 1950,
      likedByManagerIds: [],
      category: 'JOGO',
      replies,
      timestamp: Date.now(),
    });
  }

  trimMediaAndSocial(room);
}

export function publishTransferMediaAndSocial(
  room: RoomState,
  buyer: Club,
  seller: Club | null,
  player: Player,
  fee: number
): void {
  const league = room.leagues[buyer.leagueId];
  const country = league?.country ?? 'Brasil';
  const paper = pickOutlet(country, 'JORNAL');

  room.mediaFeed.unshift({
    id: uid('med'),
    outletName: paper.outletName,
    mediaType: paper.mediaType,
    country,
    leagueId: buyer.leagueId,
    headline: `MERCADO: ${buyer.name} fecha contratação de ${player.name} (OVR ${player.ovr})`,
    summary: seller
      ? `Após negociação com o ${seller.name}, o ${buyer.name} acertou a chegada de ${player.name}${fee > 0 ? ` por ${formatBRL(fee)}` : ''}.`
      : `Livre no mercado, ${player.name} assina contrato com o ${buyer.name} visando a temporada 26/27.`,
    tags: ['Mercado da Bola', buyer.shortName, player.position],
    timestamp: Date.now(),
    sentiment: 'POSITIVO',
  });

  if (buyer.managerId || player.ovr >= 82) {
    const replies: SocialReply[] = [
      makeFanReply(
        player.ovr >= 81
          ? `BEM-VINDO ${player.name.toUpperCase()}! Contratação de peso pra mudar o patamar do time!`
          : `Bom reforço pra compor o grupo na temporada 26/27. Boa sorte com o manto!`,
        player.ovr >= 81 ? 'EUFORICO' : 'POSITIVO'
      ),
      makeFanReply(
        fee > 40_000_000
          ? `Valor alto, espero que corresponda em campo já na próxima partida!`
          : `Excelente custo-benefício da diretoria e do técnico ${buyer.managerName}!`,
        fee > 40_000_000 ? 'PREOCUPADO' : 'POSITIVO'
      ),
    ];

    room.socialPosts.unshift({
      id: uid('soc'),
      clubId: buyer.id,
      authorName: `${buyer.name} Oficial`,
      authorHandle: clubHandle(buyer),
      text: `BEM-VINDO, ${player.name.toUpperCase()}! O ${player.position} (${player.age} anos) é o novo reforço do ${buyer.name} para a temporada 2026/27!`,
      likes: 6400 + player.ovr * 45,
      likedByManagerIds: [],
      category: 'MERCADO',
      replies,
      timestamp: Date.now(),
    });
  }

  trimMediaAndSocial(room);
}

export function publishWeeklyPressDigest(room: RoomState): void {
  const humanClubs = Object.values(room.clubs).filter((c) => c.managerId);
  for (const club of humanClubs) {
    const league = room.leagues[club.leagueId];
    if (!league) continue;
    const country = league.country;
    const tv = pickOutlet(country, 'TV_ESPORTE');
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    const avgFatigue =
      clubPlayers.length > 0
        ? Math.round(clubPlayers.reduce((s, p) => s + p.fatigue, 0) / clubPlayers.length)
        : 15;
    const avgSharp =
      clubPlayers.length > 0
        ? Math.round(clubPlayers.reduce((s, p) => s + p.sharpness, 0) / clubPlayers.length)
        : 78;

    room.mediaFeed.unshift({
      id: uid('med'),
      outletName: tv.outletName,
      mediaType: tv.mediaType,
      country,
      leagueId: club.leagueId,
      headline:
        league.leaguePhase === 'PRE_TEMPORADA'
          ? `${club.name} intensifica treinos na pré-temporada antes da estreia em ${league.seasonStartDate.slice(5).split('-').reverse().join('/')}`
          : `Bastidores do ${club.name}: Ritmo do elenco em ${avgSharp}% e fadiga média de ${avgFatigue}%`,
      summary: `Com intensidade ${club.trainingIntensity.toLowerCase()} e foco em ${club.training.toLowerCase()}, ${club.managerName} ajusta a equipe para a sequência da ${league.name}.`,
      tags: ['Bastidores', club.shortName, league.seasonLabel],
      timestamp: Date.now(),
      sentiment: avgFatigue > 58 ? 'CRITICO' : 'NEUTRO',
    });
  }
  trimMediaAndSocial(room);
}

export function publishLogisticsFanReaction(room: RoomState, club: Club): void {
  const log = club.nextMatchLogistics;
  let note = `Programação definida para a próxima partida: transporte ${log.transportMode === 'VOO_FRETADO' ? 'em voo fretado' : log.transportMode === 'VOO_COMERCIAL' ? 'em voo comercial' : 'em ônibus leito'} e hospedagem ${log.hotelTier === 'RESORT_CT' ? 'em Resort/CT de alto padrão' : log.hotelTier === 'EXECUTIVO' ? 'em hotel executivo' : 'padrão'}.`;
  if (log.departureNote.trim()) {
    note += ` "${log.departureNote.trim()}"`;
  }

  const replies: SocialReply[] = [];
  if (log.transportMode === 'VOO_FRETADO' && log.hotelTier === 'RESORT_CT') {
    replies.push(
      makeFanReply(
        `Estrutura de primeira linha pro elenco descansar bem! Assim que se trabalha.`,
        'POSITIVO'
      )
    );
  } else if (log.transportMode === 'ONIBUS_LEITO' && club.budget >= 80_000_000) {
    replies.push(
      makeFanReply(
        `Com esse orçamento e indo de ônibus?! Espero que não cheguem cansados no jogo...`,
        'CORNETA'
      )
    );
  } else if (log.schedulePlan === 'BATE_VOLTA') {
    replies.push(
      makeFanReply(
        `Bate-volta é arriscado pra parte física, tomara que o departamento médico tenha aprovado.`,
        'PREOCUPADO'
      )
    );
  } else {
    replies.push(
      makeFanReply(`Boa programação da comissão técnica! Foco total nos 3 pontos.`, 'POSITIVO')
    );
  }

  room.socialPosts.unshift({
    id: uid('soc'),
    clubId: club.id,
    authorName: `${club.name} Oficial`,
    authorHandle: clubHandle(club),
    text: note,
    likes: 720 + Math.floor(Math.random() * 600),
    likedByManagerIds: [],
    category: 'VIAGEM',
    replies,
    timestamp: Date.now(),
  });
  trimMediaAndSocial(room);
}

export function publishClubHireReaction(room: RoomState, club: Club, managerName: string): void {
  const league = room.leagues[club.leagueId];
  const country = league?.country ?? 'Brasil';
  const paper = pickOutlet(country, 'JORNAL');

  room.mediaFeed.unshift({
    id: uid('med'),
    outletName: paper.outletName,
    mediaType: paper.mediaType,
    country,
    leagueId: club.leagueId,
    headline: `OFICIAL: ${managerName} assume o comando técnico do ${club.name}`,
    summary: `A diretoria apresentou ${managerName} para comandar o elenco na temporada ${league?.seasonLabel ?? '2026/27'} da ${league?.name ?? ''}.`,
    tags: ['Novo Técnico', club.shortName],
    timestamp: Date.now(),
    sentiment: 'POSITIVO',
  });

  room.socialPosts.unshift({
    id: uid('soc'),
    clubId: club.id,
    authorName: `${club.name} Oficial`,
    authorHandle: clubHandle(club),
    text: `Seja bem-vindo, professor ${managerName}! Novo comandante assume o ${club.name} com foco total na temporada.`,
    likes: 2350,
    likedByManagerIds: [],
    category: 'TECNICO',
    replies: [
      makeFanReply(
        `Boa sorte, ${managerName}! A torcida vai estar junto apoiando em cada rodada!`,
        'EUFORICO'
      ),
      makeFanReply(`Quero ver organização tática e intensidade desde o primeiro treino!`, 'POSITIVO'),
    ],
    timestamp: Date.now(),
  });
  trimMediaAndSocial(room);
}

export function postClubSocialUpdate(
  room: RoomState,
  managerId: string,
  text: string
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  if (!manager || !manager.clubId) {
    return { ok: false, error: 'Assuma um clube para publicar na rede oficial.' };
  }
  const club = room.clubs[manager.clubId];
  if (!club) return { ok: false, error: 'Clube não encontrado.' };

  const clean = text.trim().slice(0, 240);
  if (!clean) return { ok: false, error: 'Digite uma mensagem para a torcida.' };

  const lower = clean.toLowerCase();
  const bullish =
    lower.includes('vitória') ||
    lower.includes('apoio') ||
    lower.includes('torcida') ||
    lower.includes('foco') ||
    lower.includes('raça') ||
    lower.includes('título');

  const replies: SocialReply[] = [
    makeFanReply(
      bullish
        ? `É disso que a gente precisa ouvir do nosso técnico! Conte com a arquibancada, ${manager.name}!`
        : `Estamos acompanhando de perto, professor. Foco total dentro de campo!`,
      bullish ? 'EUFORICO' : 'POSITIVO'
    ),
    makeFanReply(
      club.boardConfidence < 45
        ? `Falar é fácil, queremos resposta nas quatro linhas no próximo jogo!`
        : `Bora trabalhar forte essa semana!`,
      club.boardConfidence < 45 ? 'CORNETA' : 'POSITIVO'
    ),
  ];

  room.socialPosts.unshift({
    id: uid('soc'),
    clubId: club.id,
    authorName: `${manager.name} (${club.shortName})`,
    authorHandle: clubHandle(club),
    text: clean,
    likes: 850 + Math.floor(Math.random() * 900),
    likedByManagerIds: [],
    category: 'TECNICO',
    replies,
    timestamp: Date.now(),
  });

  if (bullish) {
    club.boardConfidence = Math.min(100, club.boardConfidence + 1);
  }
  trimMediaAndSocial(room);
  return { ok: true };
}

export function likeSocialPost(
  room: RoomState,
  managerId: string,
  postId: string
): { ok: boolean } {
  const post = room.socialPosts.find((p) => p.id === postId);
  if (!post) return { ok: false };
  const idx = post.likedByManagerIds.indexOf(managerId);
  if (idx === -1) {
    post.likedByManagerIds.push(managerId);
    post.likes += 1;
  } else {
    post.likedByManagerIds.splice(idx, 1);
    post.likes = Math.max(0, post.likes - 1);
  }
  return { ok: true };
}

export function replyToSocialPost(
  room: RoomState,
  managerId: string,
  postId: string,
  text: string
): { ok: boolean; error?: string } {
  const manager = room.managers.find((m) => m.id === managerId);
  const post = room.socialPosts.find((p) => p.id === postId);
  if (!manager || !post) return { ok: false, error: 'Publicação não encontrada.' };

  const clean = text.trim().slice(0, 180);
  if (!clean) return { ok: false, error: 'Escreva uma resposta válida.' };

  const club = manager.clubId ? room.clubs[manager.clubId] : null;
  post.replies.push({
    id: uid('rep'),
    authorName: `${manager.name}${club ? ` · Téc. ${club.shortName}` : ''}`,
    authorHandle: `@tec_${manager.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}`,
    isManager: true,
    text: clean,
    sentiment: 'POSITIVO',
    timestamp: Date.now(),
  });

  if (club && post.clubId === club.id) {
    const clubPlayers = Object.values(room.players).filter((p) => p.clubId === club.id);
    for (const p of clubPlayers) {
      p.morale = Math.min(99, p.morale + 1);
    }
  }
  return { ok: true };
}
