import React, { useMemo, useState } from 'react';
import { Search, Eye, Handshake, Check, X, MessageSquare } from 'lucide-react';
import type {
  Club,
  FmPlayerAttributes,
  LeagueId,
  Player,
  Position,
  RoomState,
  SquadRole,
  TransferOffer,
} from '../../shared/types';
import {
  FM_ATTR_LABELS,
  formatBRL,
  formatMonthlyApprox,
  formatWage,
  getAttrBadgeColor,
  getOvrColor,
  getScoutedAttrDisplay,
} from '../lib/format';

interface MarketViewProps {
  room: RoomState;
  club: Club;
  onScoutPlayer: (playerId: string) => void;
  onSubmitOffer: (payload: {
    playerId: string;
    fee: number;
    swapPlayerId?: string;
    sellOnPct: number;
    offeredWage: number;
    contractYears: number;
    signingBonus: number;
    role: SquadRole;
  }) => void;
  onRespondClubOffer: (
    offerId: string,
    decision: 'ACEITAR' | 'RECUSAR' | 'CONTRAPROPOSTA',
    counterFee?: number
  ) => void;
  onNegotiatePlayer: (
    offerId: string,
    payload: {
      offeredWage: number;
      contractYears: number;
      signingBonus: number;
      role: SquadRole;
    }
  ) => void;
}

export const MarketView: React.FC<MarketViewProps> = ({
  room,
  club,
  onScoutPlayer,
  onSubmitOffer,
  onRespondClubOffer,
  onNegotiatePlayer,
}) => {
  const [subTab, setSubTab] = useState<'EXPLORE' | 'NEGOTIATIONS'>('EXPLORE');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<'ALL' | 'FREE' | LeagueId>('ALL');
  const [minOvr, setMinOvr] = useState(72);

  const [offerPlayer, setOfferPlayer] = useState<Player | null>(null);
  const [fee, setFee] = useState(0);
  const [swapPlayerId, setSwapPlayerId] = useState('');
  const [sellOnPct, setSellOnPct] = useState(0);
  const [offeredWage, setOfferedWage] = useState(2_400_000);
  const [contractYears, setContractYears] = useState(3);
  const [signingBonus, setSigningBonus] = useState(500_000);
  const [role, setRole] = useState<SquadRole>('TITULAR');

  const [counterFees, setCounterFees] = useState<Record<string, number>>({});
  const [wageOffers, setWageOffers] = useState<Record<string, number>>({});
  const [bonusOffers, setBonusOffers] = useState<Record<string, number>>({});

  const buyerLeague = room.leagues[club.leagueId];
  const windowOpen = buyerLeague ? buyerLeague.transferWindowOpen : true;
  const windowLabel = buyerLeague ? buyerLeague.windowLabel : 'Janela Aberta';
  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);

  const mySquad = useMemo(
    () =>
      Object.values(room.players)
        .filter((p) => p.clubId === club.id)
        .sort((a, b) => b.ovr - a.ovr),
    [room.players, club.id]
  );

  const marketPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(room.players)
      .filter((p) => {
        if (p.clubId === club.id) return false;
        if (posFilter !== 'ALL' && p.position !== posFilter) return false;
        if (leagueFilter === 'FREE' && p.clubId !== null) return false;
        if (leagueFilter !== 'ALL' && leagueFilter !== 'FREE') {
          const pc = p.clubId ? room.clubs[p.clubId] : null;
          if (!pc || pc.leagueId !== leagueFilter) return false;
        }
        if (p.ovr < minOvr) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.nationality.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.ovr - a.ovr);
  }, [room.players, room.clubs, club.id, posFilter, leagueFilter, minOvr, search]);

  const incomingOffers = useMemo(
    () => room.offers.filter((o) => o.toClubId === club.id && o.status === 'AGUARDANDO_CLUBE'),
    [room.offers, club.id]
  );

  const myOffers = useMemo(
    () => room.offers.filter((o) => o.fromClubId === club.id),
    [room.offers, club.id]
  );

  const openOfferModal = (p: Player) => {
    setOfferPlayer(p);
    setFee(p.clubId ? p.askingPrice || p.marketValue : 0);
    setSwapPlayerId('');
    setSellOnPct(0);
    setOfferedWage(Math.max(120_000, Math.round((p.wage * 1.1) / 50000) * 50000));
    setContractYears(3);
    setSigningBonus(Math.round((p.marketValue * 0.05) / 50000) * 50000);
    setRole(p.ovr >= 82 ? 'TITULAR' : 'ROTACAO');
  };

  const handleSendOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerPlayer) return;
    onSubmitOffer({
      playerId: offerPlayer.id,
      fee: offerPlayer.clubId ? fee : 0,
      swapPlayerId: swapPlayerId || undefined,
      sellOnPct,
      offeredWage,
      contractYears,
      signingBonus,
      role,
    });
    setOfferPlayer(null);
    setSubTab('NEGOTIATIONS');
  };

  const pendingActionCount =
    incomingOffers.length +
    myOffers.filter(
      (o) => o.status === 'CONTRAPROPOSTA_CLUBE' || o.status === 'NEGOCIANDO_JOGADOR'
    ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#131C26] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('EXPLORE')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'EXPLORE'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Mercado Global ({marketPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('NEGOTIATIONS')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'NEGOTIATIONS'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Negociações
            {pendingActionCount > 0 ? ` (${pendingActionCount})` : ''}
          </button>
        </div>

        <div className="text-xs text-slate-300 font-mono-num flex flex-wrap items-center gap-3">
          <span className={windowOpen ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
            {windowLabel}
          </span>
          <span className="text-slate-600">·</span>
          <span>
            Verba do Clube: <strong className="text-emerald-400">{formatBRL(club.budget)}</strong>
          </span>
        </div>
      </div>

      {!windowOpen && (
        <div className="bg-amber-950/30 border border-amber-500/40 rounded-lg px-4 py-2.5 text-xs text-amber-200">
          {windowLabel}. Contratações entre clubes estão bloqueadas pelas datas reais da liga ({buyerLeague?.name}), mas <strong>Agentes Livres</strong> continuam disponíveis (ou ative o Modo Livre no Editor).
        </div>
      )}

      {subTab === 'EXPLORE' ? (
        <div className="space-y-4">
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <label className="md:col-span-4 space-y-1">
              <span className="text-xs text-slate-400">Buscar jogador ou nacionalidade</span>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Ex: Mbappé, Messi, Estêvão..."
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </div>
            </label>

            <label className="md:col-span-3 space-y-1">
              <span className="text-xs text-slate-400">Liga / Origem</span>
              <select
                value={leagueFilter}
                onChange={(e) => setLeagueFilter(e.target.value as 'ALL' | 'FREE' | LeagueId)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="ALL">Todas as Ligas + Livres</option>
                <option value="FREE">Somente Agentes Livres</option>
                {leagues.map((lg) => (
                  <option key={lg.id} value={lg.id}>
                    {lg.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="md:col-span-3 space-y-1">
              <span className="text-xs text-slate-400">Posição</span>
              <select
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="ALL">Todas as posições</option>
                <option value="GOL">Goleiro (GOL)</option>
                <option value="ZAG">Zagueiro (ZAG)</option>
                <option value="LAT">Lateral (LAT)</option>
                <option value="VOL">Volante (VOL)</option>
                <option value="MEI">Meia (MEI)</option>
                <option value="ATA">Atacante (ATA)</option>
              </select>
            </label>

            <label className="md:col-span-2 space-y-1">
              <span className="text-xs text-slate-400">OVR Mín. ({minOvr})</span>
              <input
                type="range"
                min={65}
                max={88}
                value={minOvr}
                onChange={(e) => setMinOvr(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </label>
          </div>

          <div className="bg-[#131C26] border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-2.5 pl-5 pr-2 text-left font-medium">Pos</th>
                    <th className="py-2.5 px-2 text-left font-medium">Jogador</th>
                    <th className="py-2.5 px-2 text-left font-medium">Clube / Liga</th>
                    <th className="py-2.5 px-2 text-right font-medium">Idade</th>
                    <th className="py-2.5 px-2 text-right font-medium">OVR</th>
                    <th className="py-2.5 px-2 text-right font-medium">POT</th>
                    <th className="py-2.5 px-2 text-right font-medium">Valor / Multa</th>
                    <th className="py-2.5 px-2 text-right font-medium">Salário Anual</th>
                    <th className="py-2.5 pl-2 pr-5 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {marketPlayers.slice(0, 80).map((p) => {
                    const seller = p.clubId ? room.clubs[p.clubId] : null;
                    const sellerLeague = seller ? room.leagues[seller.leagueId] : null;
                    const sameLeague = Boolean(seller && seller.leagueId === club.leagueId);
                    const isScouted = club.scoutedPlayerIds.includes(p.id) || p.clubId === null || sameLeague;
                    const activeScoutTask = (club.scoutingTasks ?? []).find((t) => t.playerId === p.id);
                    const rivalBidsCount = room.offers.filter(
                      (o) =>
                        o.playerId === p.id &&
                        o.fromClubId !== club.id &&
                        (o.status === 'AGUARDANDO_CLUBE' || o.status === 'NEGOCIANDO_JOGADOR')
                    ).length;

                    return (
                      <tr key={p.id} className="h-12 hover:bg-slate-800/30 transition-colors">
                        <td className="pl-5 pr-2 font-mono-num text-xs text-slate-400">
                          {p.position}
                        </td>
                        <td className="px-2">
                          <div className="font-medium text-white flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {rivalBidsCount > 0 && (
                              <span className="text-[10px] font-semibold text-amber-400">
                                · Disputa ({rivalBidsCount})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.nationality}
                            {p.trait ? ` · ${p.trait}` : ''}
                          </div>
                        </td>
                        <td className="px-2 text-xs text-slate-300">
                          {seller ? (
                            <div>
                              <div>
                                {seller.name}
                                {seller.managerId ? ` (${seller.managerName})` : ''}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {sellerLeague?.name}
                              </div>
                            </div>
                          ) : (
                            <span className="text-emerald-400 font-medium">Agente Livre</span>
                          )}
                        </td>
                        <td className="px-2 text-right font-mono-num text-slate-300">{p.age}</td>
                        <td className={`px-2 text-right font-mono-num font-bold ${getOvrColor(p.ovr)}`}>
                          {p.ovr}
                        </td>
                        <td className="px-2 text-right font-mono-num text-slate-400">
                          {isScouted ? p.pot : `${Math.max(p.ovr, p.pot - 3)}-${Math.min(96, p.pot + 2)}`}
                        </td>
                        <td className="px-2 text-right font-mono-num text-slate-200">
                          <div>{p.clubId ? formatBRL(p.askingPrice || p.marketValue) : 'Livre'}</div>
                          {p.clubId && p.releaseClause && (
                            <div className="text-[10px] text-amber-400">
                              Multa {formatBRL(p.releaseClause)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 text-right font-mono-num text-slate-300">
                          <div>{formatWage(p.wage)}</div>
                          <div className="text-[10px] text-slate-500">
                            ~{formatMonthlyApprox(p.wage)}
                          </div>
                        </td>
                        <td className="pl-2 pr-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {!isScouted && (
                              activeScoutTask ? (
                                <span className="px-2.5 py-1.5 rounded-lg bg-[#0B1117] border border-sky-500/40 text-xs font-mono-num text-sky-400 whitespace-nowrap">
                                  Observando ({activeScoutTask.daysRemaining}d)
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onScoutPlayer(p.id)}
                                  title="Enviar olheiro (3 dias · R$ 150 mil)"
                                  className="px-2.5 py-1.5 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Olheiro (3d)
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              onClick={() => openOfferModal(p)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1 whitespace-nowrap"
                            >
                              <Handshake className="w-3.5 h-3.5" />
                              Negociar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Propostas Recebidas ({incomingOffers.length})
            </h3>
            {incomingOffers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Nenhuma proposta de outro técnico aguardando sua resposta no momento.
              </p>
            ) : (
              <div className="space-y-3">
                {incomingOffers.map((offer) => {
                  const player = room.players[offer.playerId];
                  const buyer = room.clubs[offer.fromClubId];
                  const swap = offer.swapPlayerId ? room.players[offer.swapPlayerId] : null;
                  const cf = counterFees[offer.id] ?? Math.round(offer.fee * 1.18);

                  return (
                    <div
                      key={offer.id}
                      className="bg-[#0B1117] border border-slate-700 rounded-lg p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-white">
                            {buyer.name} ({buyer.managerName}) quer {player.name}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            Oferta: <strong className="text-emerald-400">{formatBRL(offer.fee)}</strong>
                            {swap ? ` + troca por ${swap.name} (${swap.ovr})` : ''}
                            {offer.sellOnPct > 0 ? ` + ${offer.sellOnPct}% revenda` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onRespondClubOffer(offer.id, 'ACEITAR')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aceitar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondClubOffer(offer.id, 'RECUSAR')}
                          className="px-3 py-1.5 rounded-lg bg-rose-900/60 hover:bg-rose-800 text-xs font-semibold text-rose-100 flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          Recusar
                        </button>
                        <div className="flex items-center gap-1.5 ml-auto">
                          <input
                            type="number"
                            step={500000}
                            value={cf}
                            onChange={(e) =>
                              setCounterFees({ ...counterFees, [offer.id]: Number(e.target.value) })
                            }
                            className="w-28 bg-[#131C26] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono-num text-white"
                          />
                          <button
                            type="button"
                            onClick={() => onRespondClubOffer(offer.id, 'CONTRAPROPOSTA', cf)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            Pedir Valor
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Suas Negociações em Andamento ({myOffers.length})
            </h3>
            {myOffers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Você ainda não enviou propostas. Explore o mercado global para contratar reforços.
              </p>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {myOffers.map((offer: TransferOffer) => {
                  const player = room.players[offer.playerId];
                  const seller = offer.toClubId ? room.clubs[offer.toClubId] : null;
                  const nextWage =
                    wageOffers[offer.id] ?? offer.counterWage ?? offer.offeredWage;
                  const nextBonus = bonusOffers[offer.id] ?? offer.signingBonus;

                  return (
                    <div
                      key={offer.id}
                      className="bg-[#0B1117] border border-slate-800 rounded-lg p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-white">
                            {player.name} ({player.position} · {player.ovr})
                          </div>
                          <div className="text-xs text-slate-400">
                            {seller ? seller.name : 'Agente Livre'} · Oferta:{' '}
                            {offer.fee > 0 ? formatBRL(offer.fee) : 'Sem custo'}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            offer.status === 'CONCLUIDA'
                              ? 'text-emerald-400'
                              : offer.status === 'RECUSADA' || offer.status === 'CANCELADA'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {offer.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 flex items-start gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span>{offer.message}</span>
                      </p>

                      {offer.status === 'CONTRAPROPOSTA_CLUBE' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onRespondClubOffer(offer.id, 'ACEITAR')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                          >
                            Aceitar {formatBRL(offer.counterFee || offer.fee)}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondClubOffer(offer.id, 'RECUSAR')}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                          >
                            Encerrar
                          </button>
                        </div>
                      )}

                      {offer.status === 'NEGOCIANDO_JOGADOR' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 items-end">
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400">
                              Salário Anual (R$/ano)
                            </span>
                            <input
                              type="number"
                              step={50000}
                              value={nextWage}
                              onChange={(e) =>
                                setWageOffers({
                                  ...wageOffers,
                                  [offer.id]: Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#131C26] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono-num text-white"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400">Luvas (R$)</span>
                            <input
                              type="number"
                              step={100000}
                              value={nextBonus}
                              onChange={(e) =>
                                setBonusOffers({
                                  ...bonusOffers,
                                  [offer.id]: Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#131C26] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono-num text-white"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              onNegotiatePlayer(offer.id, {
                                offeredWage: nextWage,
                                contractYears: offer.contractYears,
                                signingBonus: nextBonus,
                                role: offer.role,
                              })
                            }
                            className="py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            Enviar Contrato
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {offerPlayer && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendOffer}
            className="bg-[#131C26] border border-slate-700 rounded-xl max-w-xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Proposta por {offerPlayer.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {offerPlayer.position} · {offerPlayer.age} anos · OVR {offerPlayer.ovr} · POT{' '}
                  {offerPlayer.pot} ·{' '}
                  {offerPlayer.clubId
                    ? room.clubs[offerPlayer.clubId]?.name
                    : 'Agente Livre (Sem custo de transferência)'}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Valor: <strong className="text-emerald-400">{formatBRL(offerPlayer.marketValue)}</strong>
                  {offerPlayer.releaseClause ? (
                    <> · Multa Rescisória: <strong className="text-amber-400">{formatBRL(offerPlayer.releaseClause)}</strong></>
                  ) : null}
                  {offerPlayer.contractEndYear ? ` · Contrato até ${offerPlayer.contractEndYear}` : ''}
                  {offerPlayer.agentName ? ` · Agente: ${offerPlayer.agentName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfferPlayer(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const offerSeller = offerPlayer.clubId ? room.clubs[offerPlayer.clubId] : null;
              const offerSameLeague = Boolean(offerSeller && offerSeller.leagueId === club.leagueId);
              const modalScouted =
                club.scoutedPlayerIds.includes(offerPlayer.id) ||
                offerPlayer.clubId === null ||
                offerSameLeague;
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Atributos FM (1–20)</span>
                    {!modalScouted && (
                      <span className="text-amber-400">
                        Faixa estimada (envie um olheiro por 3 dias para revelar exato)
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 bg-[#0B1117] border border-slate-800 rounded-lg p-3">
                    {(Object.keys(FM_ATTR_LABELS) as Array<keyof FmPlayerAttributes>).map((k) => {
                      const real = offerPlayer.fmAttributes?.[k] ?? 10;
                      const disp = getScoutedAttrDisplay(offerPlayer.id, k, real, modalScouted);
                      return (
                        <div key={k} className="flex items-center justify-between text-xs px-1">
                          <span className="text-slate-400 truncate">{FM_ATTR_LABELS[k]}</span>
                          <span
                            className={`font-mono-num font-bold ${
                              disp.hidden ? 'text-amber-300' : getAttrBadgeColor(real)
                            }`}
                          >
                            {disp.text}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {offerPlayer.clubId && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-300">Valor da Oferta (R$)</span>
                  <input
                    type="number"
                    step={500000}
                    min={0}
                    value={fee}
                    onChange={(e) => setFee(Number(e.target.value))}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs text-slate-300">Troca de Jogador</span>
                  <select
                    value={swapPlayerId}
                    onChange={(e) => setSwapPlayerId(e.target.value)}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="">Sem troca</option>
                    {mySquad.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name} ({sp.position} · {sp.ovr})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs text-slate-300">% Revenda Futura</span>
                  <select
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Number(e.target.value))}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value={0}>0%</option>
                    <option value={10}>10%</option>
                    <option value={15}>15%</option>
                    <option value={20}>20%</option>
                  </select>
                </label>
              </div>
            )}

            {(offerPlayer.careerHistory?.length ?? 0) > 0 && (
              <div className="bg-[#0B1117] border border-slate-800 rounded-lg p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300">
                  Histórico de Carreira (Playmakerstats)
                </div>
                <div className="space-y-1 text-[11px]">
                  {(offerPlayer.careerHistory ?? []).slice(0, 3).map((ch, idx) => (
                    <div key={idx} className="flex items-center justify-between text-slate-400">
                      <span>
                        {ch.season} · <strong className="text-slate-200">{ch.clubName}</strong>
                      </span>
                      <span className="font-mono-num">
                        {ch.apps}J · {ch.goals}G · {ch.assists}A
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <label className="space-y-1">
                <span className="text-xs text-slate-300">
                  Salário Anual (R$/ano) · <span className="text-sky-400 font-mono-num">~{formatMonthlyApprox(offeredWage)}</span>
                </span>
                <input
                  type="number"
                  step={50000}
                  min={60000}
                  value={offeredWage}
                  onChange={(e) => setOfferedWage(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs text-slate-300">Luvas de Assinatura (R$)</span>
                <input
                  type="number"
                  step={100000}
                  min={0}
                  value={signingBonus}
                  onChange={(e) => setSigningBonus(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs text-slate-300">Duração do Contrato</span>
                <select
                  value={contractYears}
                  onChange={(e) => setContractYears(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {[1, 2, 3, 4, 5].map((y) => (
                    <option key={y} value={y}>
                      {y} {y === 1 ? 'ano' : 'anos'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs text-slate-300">Papel no Elenco</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as SquadRole)}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="TITULAR">Titular Absoluto</option>
                  <option value="ROTACAO">Rotação / Elenco</option>
                  <option value="PROMESSA">Jovem Promessa</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                Custo imediato: <strong className="text-white">{formatBRL((offerPlayer.clubId ? fee : 0) + signingBonus)}</strong>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOfferPlayer(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-medium text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Enviar Proposta
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
