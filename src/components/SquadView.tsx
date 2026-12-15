import React, { useMemo, useState } from 'react';
import {
  Search,
  ArrowUpDown,
  ShieldCheck,
  Tag,
  ArrowUpCircle,
  ArrowDownCircle,
  History,
  UserCheck,
} from 'lucide-react';
import type {
  Club,
  FmPlayerAttributes,
  Player,
  Position,
  RoomState,
  SquadTier,
} from '../../shared/types';
import { computeRegistrationStats } from '../../shared/types';
import {
  FM_ATTR_LABELS,
  formatBRL,
  formatMonthlyApprox,
  formatWage,
  getAttrBadgeColor,
  getOvrColor,
  getStaminaBarColor,
} from '../lib/format';

interface SquadViewProps {
  room: RoomState;
  club: Club;
  onToggleRegistration: (playerId: string) => void;
  onToggleSquadTier: (playerId: string, targetTier: SquadTier) => void;
  onToggleTransferList: (playerId: string, transferListed: boolean, askingPrice: number) => void;
  onRenewContract: (playerId: string, wage: number, years: number) => void;
}

type SortKey =
  | 'ovr'
  | 'stamina'
  | 'morale'
  | 'wage'
  | 'marketValue'
  | 'finishing'
  | 'passing'
  | 'tackling'
  | 'pace';

export const SquadView: React.FC<SquadViewProps> = ({
  room,
  club,
  onToggleRegistration,
  onToggleSquadTier,
  onToggleTransferList,
  onRenewContract,
}) => {
  const [tierTab, setTierTab] = useState<SquadTier>('PRINCIPAL');
  const [posFilter, setPosFilter] = useState<'TODOS' | Position>('TODOS');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('ovr');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'ATTRS' | 'HISTORY'>('ATTRS');
  const [renewWage, setRenewWage] = useState(1_200_000);
  const [renewYears, setRenewYears] = useState(3);

  const league = room.leagues[club.leagueId];
  const allClubPlayers = useMemo(
    () => Object.values(room.players).filter((p) => p.clubId === club.id),
    [room.players, club.id]
  );

  const proSquad = useMemo(
    () => allClubPlayers.filter((p) => (p.squadTier ?? 'PRINCIPAL') === 'PRINCIPAL'),
    [allClubPlayers]
  );
  const baseSquad = useMemo(
    () => allClubPlayers.filter((p) => p.squadTier === 'BASE'),
    [allClubPlayers]
  );

  const activeTierSquad = tierTab === 'PRINCIPAL' ? proSquad : baseSquad;

  const regStats = useMemo(
    () =>
      league
        ? computeRegistrationStats(league.registration, allClubPlayers, club.registeredPlayerIds)
        : null,
    [league, allClubPlayers, club.registeredPlayerIds]
  );

  const annualPayroll = useMemo(
    () => allClubPlayers.reduce((sum, p) => sum + p.wage, 0),
    [allClubPlayers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeTierSquad
      .filter((p) => {
        if (posFilter !== 'TODOS' && p.position !== posFilter && p.secondaryPosition !== posFilter) {
          return false;
        }
        if (q && !p.name.toLowerCase().includes(q) && !p.nationality.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const getVal = (pl: Player) => {
          switch (sortBy) {
            case 'stamina':
              return pl.stamina;
            case 'morale':
              return pl.morale;
            case 'wage':
              return pl.wage;
            case 'marketValue':
              return pl.marketValue;
            case 'finishing':
            case 'passing':
            case 'tackling':
            case 'pace':
              return pl.fmAttributes?.[sortBy] ?? 10;
            default:
              return pl.ovr;
          }
        };
        const diff = getVal(b) - getVal(a);
        return sortAsc ? -diff : diff;
      });
  }, [activeTierSquad, posFilter, search, sortBy, sortAsc]);

  const selectedPlayer =
    (selectedId ? allClubPlayers.find((p) => p.id === selectedId) : null) ?? filtered[0] ?? null;

  const handleSortClick = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Registration Bar */}
      <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              {tierTab === 'PRINCIPAL' ? 'Equipe Principal' : 'Categorias de Base (Sub-20/23)'} ·{' '}
              {club.name}
            </h2>
            <p className="text-xs text-slate-400">
              Padrão Transfermarkt/Playmakerstats em R$ Anual, atributos 1–20 e gestão de plantel principal e base.
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-[#0f172a] border border-slate-700 rounded-lg">
            <button
              type="button"
              onClick={() => setTierTab('PRINCIPAL')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tierTab === 'PRINCIPAL'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Equipe Principal ({proSquad.length})
            </button>
            <button
              type="button"
              onClick={() => setTierTab('BASE')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tierTab === 'BASE' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Base Sub-20/23 ({baseSquad.length})
            </button>
          </div>
        </div>

        {league && regStats && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3 py-2">
              <span className="text-slate-400 block">Inscritos ({league.name})</span>
              <span
                className={`font-mono-num font-bold ${
                  regStats.withinMaxRegistered ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {regStats.registeredCount}/{league.registration.maxRegistered}
              </span>
              {regStats.exemptCount > 0 && (
                <span className="text-slate-400 ml-1.5">(+{regStats.exemptCount} Sub-21)</span>
              )}
            </div>

            <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3 py-2">
              <span className="text-slate-400 block">Estrangeiros</span>
              <span
                className={`font-mono-num font-bold ${
                  regStats.withinMaxForeigners ? 'text-sky-400' : 'text-rose-400'
                }`}
              >
                {regStats.foreignerCount}/{league.registration.maxForeigners}
              </span>
              {league.registration.maxMatchForeigners && (
                <span className="text-[10px] text-slate-400 block">
                  Máx {league.registration.maxMatchForeigners}/jogo
                </span>
              )}
            </div>

            {league.registration.minHomegrown && (
              <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3 py-2">
                <span className="text-slate-400 block">Formados no País</span>
                <span
                  className={`font-mono-num font-bold ${
                    regStats.homegrownCount >= league.registration.minHomegrown
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                >
                  {regStats.homegrownCount}/{league.registration.minHomegrown} mín.
                </span>
              </div>
            )}

            {league.registration.strictSalaryCap && (
              <div className="bg-[#0f172a] border border-slate-700 rounded-lg px-3 py-2">
                <span className="text-slate-400 block">Teto Salarial LaLiga</span>
                <span
                  className={`font-mono-num font-bold ${
                    annualPayroll <= club.wageBudget ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatBRL(annualPayroll)} / {formatBRL(club.wageBudget)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['TODOS', 'GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => setPosFilter(pos)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                posFilter === pos
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-[#1e293b] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {pos}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar atleta..."
              className="bg-[#1e293b] border border-slate-700 focus:border-emerald-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="bg-[#1e293b] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
          >
            <option value="ovr">Ordenar: Overall</option>
            <option value="marketValue">Ordenar: Valor de Mercado</option>
            <option value="wage">Ordenar: Salário Anual</option>
            <option value="stamina">Ordenar: Condição Física</option>
            <option value="morale">Ordenar: Moral</option>
            <option value="finishing">Ordenar: Finalização (1-20)</option>
            <option value="passing">Ordenar: Passe (1-20)</option>
            <option value="tackling">Ordenar: Desarme (1-20)</option>
            <option value="pace">Ordenar: Velocidade (1-20)</option>
          </select>

          <button
            type="button"
            onClick={() => setSortAsc(!sortAsc)}
            className="p-2 rounded-lg bg-[#1e293b] border border-slate-700 text-slate-300 hover:text-white"
            title="Inverter ordenação"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Squad Table + 1-20 FM / Transfermarkt Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-[#1e293b] border border-slate-700/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#0f172a] text-slate-400 border-b border-slate-700">
                <tr>
                  <th className="py-3 px-3">Atleta</th>
                  <th className="py-3 px-2">Pos.</th>
                  <th className="py-3 px-2 cursor-pointer" onClick={() => handleSortClick('ovr')}>
                    OVR/POT
                  </th>
                  <th className="py-3 px-2 cursor-pointer" onClick={() => handleSortClick('stamina')}>
                    Físico
                  </th>
                  <th
                    className="py-3 px-2 cursor-pointer"
                    onClick={() => handleSortClick('marketValue')}
                  >
                    Valor (R$)
                  </th>
                  <th className="py-3 px-2 cursor-pointer" onClick={() => handleSortClick('wage')}>
                    Salário Anual
                  </th>
                  <th className="py-3 px-3 text-right">Gestão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {filtered.map((p) => {
                  const isStarter = club.lineupIds.includes(p.id);
                  const isReg = club.registeredPlayerIds.includes(p.id);
                  const isExempt = Boolean(league?.registration.u21Exempt && p.age <= 21);
                  const selected = selectedPlayer?.id === p.id;
                  const isBase = (p.squadTier ?? 'PRINCIPAL') === 'BASE';
                  return (
                    <tr
                      key={p.id}
                      onClick={() => {
                        setSelectedId(p.id);
                        setRenewWage(Math.round((p.wage * 1.1) / 50000) * 50000);
                        setRenewYears(3);
                      }}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-emerald-950/40' : 'hover:bg-slate-800/60'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-white flex items-center gap-1.5">
                          <span>{p.name}</span>
                          {isStarter && (
                            <span className="text-[10px] font-bold text-emerald-400">XI</span>
                          )}
                          {p.transferListed && <Tag className="w-3 h-3 text-amber-400" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.age} anos · {p.nationality}
                          {p.preferredFoot ? ` · ${p.preferredFoot}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span className="font-semibold text-slate-200">{p.position}</span>
                        {p.secondaryPosition && (
                          <span className="text-slate-400 text-[11px]">
                            {' '}
                            / {p.secondaryPosition}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        <span className={`font-bold ${getOvrColor(p.ovr)}`}>{p.ovr}</span>
                        <span className="text-slate-400"> / {p.pot}</span>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1.5 bg-[#0f172a] rounded-full overflow-hidden">
                            <div
                              className={`h-full ${getStaminaBarColor(p.stamina)}`}
                              style={{ width: `${p.stamina}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-slate-200">
                            {Math.round(p.stamina)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num text-emerald-400 font-semibold whitespace-nowrap">
                        {formatBRL(p.marketValue)}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num text-slate-200 whitespace-nowrap">
                        <div>{formatWage(p.wage)}</div>
                        <div className="text-[10px] text-slate-500">
                          ~{formatMonthlyApprox(p.wage)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isBase && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleRegistration(p.id);
                              }}
                              className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
                                isReg
                                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                                  : isExempt
                                    ? 'bg-sky-600/20 text-sky-300 border border-sky-500/40'
                                    : 'bg-[#0f172a] text-slate-400 border border-slate-700'
                              }`}
                            >
                              {isReg ? 'Inscrito' : isExempt ? 'Sub-21' : 'Fora'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSquadTier(p.id, isBase ? 'PRINCIPAL' : 'BASE');
                            }}
                            title={
                              isBase
                                ? 'Promover ao Elenco Principal'
                                : 'Descer para a Base Sub-20/23'
                            }
                            className={`px-2 py-1 rounded text-[11px] font-semibold border whitespace-nowrap flex items-center gap-1 ${
                              isBase
                                ? 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/50 text-emerald-300'
                                : 'bg-[#0f172a] hover:bg-slate-800 border-slate-700 text-slate-300'
                            }`}
                          >
                            {isBase ? (
                              <>
                                <ArrowUpCircle className="w-3 h-3" />
                                Promover
                              </>
                            ) : (
                              <>
                                <ArrowDownCircle className="w-3 h-3" />
                                Base
                              </>
                            )}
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

        {/* Right: Transfermarkt / Playmakerstats & FM 1-20 Card */}
        {selectedPlayer && (
          <div className="xl:col-span-4 bg-[#1e293b] border border-slate-700/80 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-700 pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  {selectedPlayer.name}
                </h3>
                <div className="text-xs text-slate-400">
                  {selectedPlayer.position}
                  {selectedPlayer.secondaryPosition
                    ? ` / ${selectedPlayer.secondaryPosition}`
                    : ''}{' '}
                  · {selectedPlayer.age} anos · {selectedPlayer.nationality}
                </div>
                <div className="text-[11px] text-sky-400 mt-1">
                  {selectedPlayer.preferredFoot || 'Destro'}
                  {selectedPlayer.trait ? ` · ${selectedPlayer.trait}` : ''}
                </div>
              </div>
              <div className="text-right">
                <div
                  className={`font-mono-num text-2xl font-bold ${getOvrColor(selectedPlayer.ovr)}`}
                >
                  {selectedPlayer.ovr}
                </div>
                <div className="text-[11px] text-slate-400">
                  POT {selectedPlayer.pot}
                  {selectedPlayer.hiddenPotential
                    ? ` (PA ${selectedPlayer.hiddenPotential})`
                    : ''}
                </div>
              </div>
            </div>

            {/* Subtabs: Atributos & Contrato vs Histórico de Carreira */}
            <div className="flex items-center gap-1 p-1 bg-[#0f172a] border border-slate-700 rounded-lg">
              <button
                type="button"
                onClick={() => setInspectorTab('ATTRS')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  inspectorTab === 'ATTRS'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Ficha &amp; Contrato
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('HISTORY')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  inspectorTab === 'HISTORY'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Histórico de Carreira
              </button>
            </div>

            {inspectorTab === 'ATTRS' ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-[#0f172a] border border-slate-700 rounded-lg p-2.5">
                    <span className="text-slate-400 block">Valor de Mercado</span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      {formatBRL(selectedPlayer.marketValue)}
                    </span>
                  </div>
                  <div className="bg-[#0f172a] border border-slate-700 rounded-lg p-2.5">
                    <span className="text-slate-400 block">Salário Anual</span>
                    <span className="font-mono-num font-bold text-white">
                      {formatWage(selectedPlayer.wage)}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      ~{formatMonthlyApprox(selectedPlayer.wage)}
                    </span>
                  </div>
                  <div className="bg-[#0f172a] border border-slate-700 rounded-lg p-2.5">
                    <span className="text-slate-400 block">Multa Rescisória</span>
                    <span className="font-mono-num font-bold text-amber-400">
                      {formatBRL(
                        selectedPlayer.releaseClause ??
                          Math.round(selectedPlayer.marketValue * 1.8)
                      )}
                    </span>
                  </div>
                  <div className="bg-[#0f172a] border border-slate-700 rounded-lg p-2.5">
                    <span className="text-slate-400 block">Fim de Contrato</span>
                    <span className="font-mono-num font-bold text-white">
                      {selectedPlayer.contractEndYear ??
                        2026 + selectedPlayer.contractYears}
                    </span>
                    <span className="text-[10px] text-slate-400 block truncate">
                      Agente: {selectedPlayer.agentName ?? 'Independente'}
                    </span>
                  </div>
                </div>

                {/* 1-20 FM Attributes Grid */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    Atributos FM (Escala 1–20)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(Object.keys(FM_ATTR_LABELS) as Array<keyof FmPlayerAttributes>).map((k) => {
                      const val = selectedPlayer.fmAttributes?.[k] ?? 10;
                      return (
                        <div
                          key={k}
                          className="flex items-center justify-between text-xs bg-[#0f172a] px-3 py-1.5 rounded-lg border border-slate-700/60"
                        >
                          <span className="text-slate-300">{FM_ATTR_LABELS[k]}</span>
                          <div className="flex items-center gap-2.5">
                            <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${(val / 20) * 100}%` }}
                              />
                            </div>
                            <span
                              className={`font-mono-num font-bold w-6 text-right ${getAttrBadgeColor(val)}`}
                            >
                              {val}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Squad Tier, Transfer List & Contract Renewal */}
                <div className="pt-3 border-t border-slate-700 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSquadTier(
                          selectedPlayer.id,
                          (selectedPlayer.squadTier ?? 'PRINCIPAL') === 'BASE'
                            ? 'PRINCIPAL'
                            : 'BASE'
                        )
                      }
                      className="py-2 px-2.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-emerald-300 flex items-center justify-center gap-1.5"
                    >
                      {(selectedPlayer.squadTier ?? 'PRINCIPAL') === 'BASE' ? (
                        <>
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Promover ao Pro
                        </>
                      ) : (
                        <>
                          <ArrowDownCircle className="w-3.5 h-3.5" />
                          Descer p/ Base
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onToggleTransferList(
                          selectedPlayer.id,
                          !selectedPlayer.transferListed,
                          selectedPlayer.marketValue
                        )
                      }
                      className="py-2 px-2.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-white flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                      {selectedPlayer.transferListed ? 'Tirar da Lista' : 'Listar p/ Venda'}
                    </button>
                  </div>

                  <div className="bg-[#0f172a] border border-slate-700 rounded-lg p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Novo Salário Anual (R$/ano) · Restam {selectedPlayer.contractYears} ano(s)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step={50000}
                        value={renewWage}
                        onChange={(e) => setRenewWage(Number(e.target.value))}
                        className="bg-[#1e293b] border border-slate-700 rounded px-2 py-1 text-xs font-mono-num text-white"
                      />
                      <select
                        value={renewYears}
                        onChange={(e) => setRenewYears(Number(e.target.value))}
                        className="bg-[#1e293b] border border-slate-700 rounded px-2 py-1 text-xs text-white"
                      >
                        {[1, 2, 3, 4, 5].map((y) => (
                          <option key={y} value={y}>
                            {y} ano(s)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono-num">
                      Proposta: {formatWage(renewWage)} (~{formatMonthlyApprox(renewWage)})
                    </div>
                    <button
                      type="button"
                      onClick={() => onRenewContract(selectedPlayer.id, renewWage, renewYears)}
                      className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                    >
                      Propor Renovação
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="text-xs text-slate-400">
                  Histórico de temporadas no padrão <strong className="text-slate-200">Playmakerstats / oGol</strong> &amp;{' '}
                  <strong className="text-slate-200">Transfermarkt</strong>.
                </div>

                {/* Current Season Live Row */}
                <div className="bg-[#0f172a] border border-emerald-500/40 rounded-lg p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-400">
                      Temp. {room.season} (Atual) · {club.name}
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {selectedPlayer.seasonStats.apps}J · {selectedPlayer.seasonStats.goals}G ·{' '}
                      {selectedPlayer.seasonStats.assists}A
                    </span>
                  </div>
                </div>

                <div className="bg-[#0f172a] border border-slate-700 rounded-lg overflow-hidden">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-slate-900 text-slate-400 border-b border-slate-700">
                      <tr>
                        <th className="py-2 px-2.5">Temp.</th>
                        <th className="py-2 px-2">Clube</th>
                        <th className="py-2 px-1.5 text-right">J</th>
                        <th className="py-2 px-1.5 text-right">G</th>
                        <th className="py-2 px-1.5 text-right">A</th>
                        <th className="py-2 px-2 text-right">Transf.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(selectedPlayer.careerHistory ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-500">
                            Sem registros anteriores (atleta recém-formado na base).
                          </td>
                        </tr>
                      ) : (
                        (selectedPlayer.careerHistory ?? []).map((entry, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            <td className="py-2 px-2.5 font-mono-num text-slate-300">
                              {entry.season}
                            </td>
                            <td className="py-2 px-2 text-white truncate max-w-[110px]">
                              {entry.clubName}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono-num text-slate-300">
                              {entry.apps}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono-num text-emerald-400 font-semibold">
                              {entry.goals}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono-num text-sky-400">
                              {entry.assists}
                            </td>
                            <td className="py-2 px-2 text-right font-mono-num text-amber-300 whitespace-nowrap">
                              {entry.transferFee && entry.transferFee > 0
                                ? formatBRL(entry.transferFee)
                                : 'Base/Livre'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
