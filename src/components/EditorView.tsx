import React, { useMemo, useRef, useState } from 'react';
import {
  Save,
  Plus,
  ArrowRightLeft,
  Search,
  Globe,
  ExternalLink,
  Download,
  Upload,
  ImagePlus,
  Briefcase,
  Settings,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import type {
  Club,
  LeagueId,
  LeagueInfo,
  Player,
  Position,
  PreferredFoot,
  RoomState,
  SquadTier,
  StaffMember,
} from '../../shared/types';
import { formatBRL, formatMonthlyApprox, formatWage } from '../lib/format';
import {
  syncLeaguesAndCrests,
  type RealDataSyncProgress,
  type RealDataSyncReport,
} from '../lib/realDataFetcher';
import { ClubCrest } from './ClubCrest';

type ImportedPlayerPayload = Array<{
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
  trait?: string;
}>;

interface EditorViewProps {
  room: RoomState;
  isPreGameDraft?: boolean;
  onUpdateClub: (clubId: string, patch: Partial<Club>) => void;
  onUpdatePlayer: (
    playerId: string,
    patch: Partial<Player> & { attributes?: Partial<Player['attributes']> }
  ) => void;
  onMovePlayer: (playerId: string, targetClubId: string | null) => void;
  onCreatePlayer: (data: {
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
    trait?: string;
  }) => void;
  onImportPlayers?: (players: ImportedPlayerPayload) => void;
  onUpdateLeague?: (leagueId: LeagueId, patch: Partial<LeagueInfo>) => void;
  onUpdateStaff?: (clubId: string, staffMember: StaffMember) => void;
  onToggleTransferWindowMode: () => void;
  onReplaceRoom?: (nextRoom: RoomState) => void;
  onUseDraftForOnline?: () => void;
}

type EditorTab = 'PLAYERS' | 'CLUBS' | 'STAFF' | 'LEAGUES' | 'CREATE' | 'IMPORT_EXPORT' | 'SYNC';

function normalizePos(raw: string): Position {
  const s = raw.trim().toUpperCase();
  if (s === 'GK' || s === 'GOL' || s.includes('GOLEIR')) return 'GOL';
  if (s === 'CB' || s === 'ZAG' || s.includes('ZAGU')) return 'ZAG';
  if (s === 'LB' || s === 'RB' || s === 'LAT' || s.includes('LATER')) return 'LAT';
  if (s === 'CDM' || s === 'DM' || s === 'VOL' || s.includes('VOLANT')) return 'VOL';
  if (s === 'CM' || s === 'CAM' || s === 'MEI' || s.includes('MEIA')) return 'MEI';
  return 'ATA';
}

function parseCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.clearRect(0, 0, size, size);
      const scale = Math.min(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      const compressed = canvas.toDataURL('image/webp', 0.85);
      resolve(compressed.length < 18_000 ? compressed : canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Formato de imagem inválido.'));
    img.src = dataUrl;
  });
}

export const EditorView: React.FC<EditorViewProps> = ({
  room,
  isPreGameDraft = false,
  onUpdateClub,
  onUpdatePlayer,
  onMovePlayer,
  onCreatePlayer,
  onImportPlayers,
  onUpdateLeague,
  onUpdateStaff,
  onToggleTransferWindowMode,
  onReplaceRoom,
  onUseDraftForOnline,
}) => {
  const [tab, setTab] = useState<EditorTab>('PLAYERS');
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | SquadTier>('ALL');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingClubId, setEditingClubId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Player form state
  const [pForm, setPForm] = useState<Player | null>(null);
  const [moveTargetClub, setMoveTargetClub] = useState<string>('');

  // Club form state
  const [clubLeagueFilter, setClubLeagueFilter] = useState<string>('ALL');
  const [cForm, setCForm] = useState<Club | null>(null);
  const crestUploadRef = useRef<HTMLInputElement | null>(null);

  // Staff editor state
  const [staffClubId, setStaffClubId] = useState<string>(
    () => Object.keys(room.clubs)[0] ?? ''
  );
  const [sForm, setSForm] = useState<StaffMember | null>(null);

  // League rules editor state
  const [leagueEditId, setLeagueEditId] = useState<LeagueId>(
    () => (Object.keys(room.leagues)[0] as LeagueId) ?? 'BRASILEIRAO_A'
  );
  const [lForm, setLForm] = useState<LeagueInfo | null>(
    () => Object.values(room.leagues)[0] ?? null
  );

  // Create player state
  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState(20);
  const [newNat, setNewNat] = useState('Brasil');
  const [newPos, setNewPos] = useState<Position>('ATA');
  const [newOvr, setNewOvr] = useState(78);
  const [newPot, setNewPot] = useState(87);
  const [newClubId, setNewClubId] = useState<string>('');
  const [newValue, setNewValue] = useState(18_000_000);
  const [newWage, setNewWage] = useState(2_400_000);
  const [newClause, setNewClause] = useState(36_000_000);
  const [newContractYear, setNewContractYear] = useState(2029);
  const [newAgent, setNewAgent] = useState('Bertolucci Sports');
  const [newTrait, setNewTrait] = useState('Jovem Promessa');

  // Spreadsheet CSV/JSON importer & currency converter state
  const [fxRateEurToBrl, setFxRateEurToBrl] = useState(6.2);
  const [sourceCurrency, setSourceCurrency] = useState<'EUR' | 'BRL'>('EUR');
  const [salaryPeriod, setSalaryPeriod] = useState<'WEEKLY' | 'MONTHLY' | 'ANNUAL'>('WEEKLY');
  const [parsedPreview, setParsedPreview] = useState<ImportedPlayerPayload>([]);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const spreadsheetInputRef = useRef<HTMLInputElement | null>(null);
  const fullDbJsonRef = useRef<HTMLInputElement | null>(null);

  // Real-world fetcher (realDataFetcher.ts) + PlaymakerStats fallback
  const [syncProgress, setSyncProgress] = useState<RealDataSyncProgress | null>(null);
  const [syncReport, setSyncReport] = useState<RealDataSyncReport | null>(null);
  const [runningRealFetcher, setRunningRealFetcher] = useState(false);

  const [syncClubId, setSyncClubId] = useState<string>('');
  const [playmakerUrl, setPlaymakerUrl] = useState<string>('');
  const [syncQuery, setSyncQuery] = useState<string>(
    'Principais contratações recentes futebol mundial 2026'
  );
  const [syncingAi, setSyncingAi] = useState(false);
  const [syncAiResult, setSyncAiResult] = useState<{
    message: string;
    windowInfo?: string;
    sources?: Array<{ url: string; title?: string }>;
  } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const leagues = useMemo(() => Object.values(room.leagues), [room.leagues]);
  const clubs = useMemo(() => Object.values(room.clubs), [room.clubs]);
  const filteredClubs = useMemo(
    () =>
      clubLeagueFilter === 'ALL'
        ? clubs
        : clubs.filter((c) => c.leagueId === clubLeagueFilter),
    [clubs, clubLeagueFilter]
  );

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(room.players)
      .filter((p) => {
        if (clubFilter === 'FREE' && p.clubId !== null) return false;
        if (clubFilter !== 'ALL' && clubFilter !== 'FREE' && p.clubId !== clubFilter) return false;
        if (tierFilter !== 'ALL' && (p.squadTier ?? 'PRINCIPAL') !== tierFilter) return false;
        if (q && !p.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.ovr - a.ovr);
  }, [room.players, search, clubFilter, tierFilter]);

  const selectedStaffClub = room.clubs[staffClubId] ?? clubs[0];
  const selectedClubStaff = selectedStaffClub?.staff ?? [];

  const notifySaved = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const selectPlayer = (p: Player) => {
    setEditingPlayerId(p.id);
    setPForm(JSON.parse(JSON.stringify(p)) as Player);
    setMoveTargetClub(p.clubId ?? '');
  };

  const selectClub = (c: Club) => {
    setEditingClubId(c.id);
    setCForm(JSON.parse(JSON.stringify(c)) as Club);
  };

  const handleExportFullDatabase = () => {
    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `varzea-manager-27-database-${room.roomCode || 'custom'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notifySaved('Database completa (.json) exportada!');
  };

  const handleParseSpreadsheet = async (file: File) => {
    setImportMsg(null);
    try {
      const raw = await file.text();
      const currencyMult = sourceCurrency === 'EUR' ? fxRateEurToBrl : 1;
      const wagePeriodMult = salaryPeriod === 'WEEKLY' ? 52 : salaryPeriod === 'MONTHLY' ? 12 : 1;

      const clubByName = new Map<string, string>();
      for (const c of clubs) {
        clubByName.set(c.name.toLowerCase(), c.id);
        clubByName.set(c.shortName.toLowerCase(), c.id);
        clubByName.set(c.id.toLowerCase(), c.id);
      }

      let rows: Array<Record<string, unknown>> = [];
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          rows = parsed as Array<Record<string, unknown>>;
        } else if (parsed && Array.isArray((parsed as { players?: unknown[] }).players)) {
          rows = (parsed as { players: Array<Record<string, unknown>> }).players;
        }
      } else {
        const lines = raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length < 2) {
          setImportMsg('Planilha CSV vazia ou sem cabeçalho.');
          return;
        }
        const sep = lines[0].includes(';') ? ';' : ',';
        const headers = parseCsvLine(lines[0], sep).map((h) => h.toLowerCase());
        rows = lines.slice(1).map((line) => {
          const vals = parseCsvLine(line, sep);
          const obj: Record<string, unknown> = {};
          headers.forEach((h, i) => {
            obj[h] = vals[i] ?? '';
          });
          return obj;
        });
      }

      const converted: ImportedPlayerPayload = [];
      for (const r of rows) {
        const name = String(r.name ?? r.nome ?? r.player ?? '').trim();
        if (!name) continue;
        const rawVal = Number(String(r.marketValue ?? r.value ?? r.valor ?? '1000000').replace(/[^\d.-]/g, '')) || 1_000_000;
        const rawWage = Number(String(r.wage ?? r.salario ?? r.salary ?? '5000').replace(/[^\d.-]/g, '')) || 5_000;
        const clubRaw = String(r.clubId ?? r.club ?? r.clube ?? '').trim().toLowerCase();
        const resolvedClubId = clubRaw ? clubByName.get(clubRaw) ?? null : null;
        const ovr = Math.min(99, Math.max(45, Number(r.ovr ?? r.overall ?? 75) || 75));
        const pot = Math.min(99, Math.max(ovr, Number(r.pot ?? r.potential ?? ovr + 4) || ovr + 4));
        const marketValueBRL = Math.round((rawVal * currencyMult) / 50_000) * 50_000;
        const annualWageBRL = Math.max(
          120_000,
          Math.round((rawWage * currencyMult * wagePeriodMult) / 10_000) * 10_000
        );
        const rawClause = Number(String(r.releaseClause ?? r.multa ?? '0').replace(/[^\d.-]/g, '')) || 0;
        const releaseClause =
          rawClause > 0
            ? Math.round((rawClause * currencyMult) / 50_000) * 50_000
            : Math.round((marketValueBRL * 1.8) / 100_000) * 100_000;

        converted.push({
          name,
          age: Math.min(45, Math.max(15, Number(r.age ?? r.idade ?? 23) || 23)),
          nationality: String(r.nationality ?? r.nacionalidade ?? 'Brasil').trim() || 'Brasil',
          position: normalizePos(String(r.position ?? r.pos ?? r.posicao ?? 'MEI')),
          ovr,
          pot,
          clubId: resolvedClubId,
          marketValue: Math.max(250_000, marketValueBRL),
          wage: annualWageBRL,
          releaseClause,
          contractEndYear: Number(r.contractEndYear ?? r.contrato ?? 2029) || 2029,
          agentName: String(r.agentName ?? r.agent ?? r.agente ?? '').trim() || undefined,
          trait: String(r.trait ?? '').trim() || undefined,
        });
      }

      setParsedPreview(converted);
      setImportMsg(
        `${converted.length} atleta(s) convertidos para R$ Anual (Taxa ${currencyMult.toFixed(2)} · Salário x${wagePeriodMult}).`
      );
    } catch {
      setImportMsg('Falha ao ler arquivo CSV/JSON. Verifique o formato.');
    }
  };

  const handleRunRealDataSync = async () => {
    setRunningRealFetcher(true);
    setSyncError(null);
    setSyncReport(null);
    try {
      const result = await syncLeaguesAndCrests(room, {
        includeTheSportsDb: true,
        onProgress: (prog) => setSyncProgress(prog),
      });
      if (onReplaceRoom) {
        onReplaceRoom(result.room);
      }
      setSyncReport(result.report);
      notifySaved(
        `Sincronizado: ${result.report.syncedCrests}/${result.report.totalClubs} escudos reais!`
      );
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Erro ao sincronizar ligas e escudos reais.'
      );
    } finally {
      setRunningRealFetcher(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#131C26] border border-slate-800 rounded-lg">
          {(
            [
              ['PLAYERS', 'Jogadores'],
              ['CLUBS', 'Clubes & Escudos'],
              ['STAFF', 'Comissão Técnica'],
              ['LEAGUES', 'Ligas & Regras'],
              ['CREATE', 'Criar Jogador'],
              ['IMPORT_EXPORT', 'Importar / Exportar'],
              ['SYNC', 'Sincronizar Reais'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                tab === id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {id === 'SYNC' && <Globe className="w-3.5 h-3.5" />}
              {id === 'STAFF' && <Briefcase className="w-3.5 h-3.5" />}
              {id === 'LEAGUES' && <Settings className="w-3.5 h-3.5" />}
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {savedToast && (
            <div className="text-xs font-medium text-emerald-400">{savedToast}</div>
          )}

          <button
            type="button"
            onClick={handleExportFullDatabase}
            className="px-3 py-1.5 rounded-lg bg-[#131C26] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-sky-400 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Database (.json)
          </button>

          <button
            type="button"
            onClick={onToggleTransferWindowMode}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              room.transferWindowAlwaysOpen
                ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300'
                : 'bg-[#131C26] border-slate-700 text-slate-300 hover:border-slate-600'
            }`}
          >
            {room.transferWindowAlwaysOpen ? 'Janela: Sempre Aberta' : 'Janela: Datas Reais'}
          </button>

          {isPreGameDraft && onUseDraftForOnline && (
            <button
              type="button"
              onClick={onUseDraftForOnline}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Usar esta Database ao Criar Sala Online
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: PLAYERS */}
      {tab === 'PLAYERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar jogador..."
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <select
                value={clubFilter}
                onChange={(e) => setClubFilter(e.target.value)}
                className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Todos os clubes ({clubs.length})</option>
                <option value="FREE">Agentes Livres</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'ALL' | SquadTier)}
                className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Principal + Base</option>
                <option value="PRINCIPAL">Somente Principal</option>
                <option value="BASE">Somente Base Sub-20/23</option>
              </select>
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-800/70">
              {filteredPlayers.slice(0, 100).map((p) => {
                const c = p.clubId ? room.clubs[p.clubId] : null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPlayer(p)}
                    className={`w-full py-2.5 px-3 text-left flex items-center justify-between gap-2 transition-colors ${
                      editingPlayerId === p.id ? 'bg-emerald-950/40' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {p.name}
                        {p.squadTier === 'BASE' && (
                          <span className="ml-1.5 text-[10px] text-sky-400">(Base)</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {p.position} · {c ? c.name : 'Sem Clube'} · {formatWage(p.wage)}
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400 shrink-0">
                      {p.ovr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#131C26] border border-slate-800 rounded-xl p-5">
            {!pForm ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione qualquer jogador na lista ao lado para editar valores em R$ Anual, potencial, multa rescisória, contrato, base/principal ou transferi-lo.
              </div>
            ) : (
              <div className="space-y-4">
                <h3 className="font-display text-xl font-bold text-white">
                  Editando: {pForm.name}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Nome</span>
                    <input
                      type="text"
                      value={pForm.name}
                      onChange={(e) => setPForm({ ...pForm, name: e.target.value })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Nacionalidade</span>
                    <input
                      type="text"
                      value={pForm.nationality}
                      onChange={(e) => setPForm({ ...pForm, nationality: e.target.value })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Posição / Plantel</span>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={pForm.position}
                        onChange={(e) =>
                          setPForm({ ...pForm, position: e.target.value as Position })
                        }
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs text-white"
                      >
                        {(['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as Position[]).map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                      <select
                        value={pForm.squadTier ?? 'PRINCIPAL'}
                        onChange={(e) =>
                          setPForm({ ...pForm, squadTier: e.target.value as SquadTier })
                        }
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs text-white"
                      >
                        <option value="PRINCIPAL">Principal</option>
                        <option value="BASE">Base Sub-20/23</option>
                      </select>
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Idade / OVR / POT</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        min={15}
                        max={45}
                        value={pForm.age}
                        onChange={(e) => setPForm({ ...pForm, age: Number(e.target.value) })}
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono-num text-white"
                      />
                      <input
                        type="number"
                        min={40}
                        max={99}
                        value={pForm.ovr}
                        onChange={(e) => setPForm({ ...pForm, ovr: Number(e.target.value) })}
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono-num text-white"
                      />
                      <input
                        type="number"
                        min={40}
                        max={99}
                        value={pForm.pot}
                        onChange={(e) => setPForm({ ...pForm, pot: Number(e.target.value) })}
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono-num text-white"
                      />
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Valor de Mercado (R$)</span>
                    <input
                      type="number"
                      step={500000}
                      value={pForm.marketValue}
                      onChange={(e) =>
                        setPForm({
                          ...pForm,
                          marketValue: Number(e.target.value),
                          askingPrice: Math.round(Number(e.target.value) * 1.15),
                        })
                      }
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">
                      Salário Anual (R$/ano) · ~{formatMonthlyApprox(pForm.wage)}
                    </span>
                    <input
                      type="number"
                      step={50000}
                      value={pForm.wage}
                      onChange={(e) => setPForm({ ...pForm, wage: Number(e.target.value) })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Multa Rescisória (R$)</span>
                    <input
                      type="number"
                      step={1000000}
                      value={pForm.releaseClause ?? Math.round(pForm.marketValue * 1.8)}
                      onChange={(e) =>
                        setPForm({ ...pForm, releaseClause: Number(e.target.value) })
                      }
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Fim Contrato (Ano) &amp; Agente</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        min={2026}
                        max={2035}
                        value={pForm.contractEndYear ?? 2029}
                        onChange={(e) =>
                          setPForm({ ...pForm, contractEndYear: Number(e.target.value) })
                        }
                        className="bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono-num text-white"
                      />
                      <input
                        type="text"
                        value={pForm.agentName ?? ''}
                        onChange={(e) => setPForm({ ...pForm, agentName: e.target.value })}
                        placeholder="Agente"
                        className="col-span-2 bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs text-white"
                      />
                    </div>
                  </label>
                </div>

                {/* Attributes */}
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 pt-2 border-t border-slate-800">
                  {(
                    [
                      ['pace', 'RIT'],
                      ['shooting', 'CHU'],
                      ['passing', 'PAS'],
                      ['dribbling', 'DRI'],
                      ['defending', 'DEF'],
                      ['physical', 'FIS'],
                      ['gk', 'GOL'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="space-y-1 text-center">
                      <span className="text-[10px] text-slate-400 block">{label}</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={pForm.attributes[key]}
                        onChange={(e) =>
                          setPForm({
                            ...pForm,
                            attributes: {
                              ...pForm.attributes,
                              [key]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full bg-[#0B1117] border border-slate-700 rounded px-1.5 py-1 text-xs font-mono-num text-center text-white"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <select
                      value={moveTargetClub}
                      onChange={(e) => setMoveTargetClub(e.target.value)}
                      className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white max-w-[190px]"
                    >
                      <option value="">Sem Clube (Agente Livre)</option>
                      {clubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onMovePlayer(pForm.id, moveTargetClub || null);
                        notifySaved('Jogador transferido no banco de dados!');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-white flex items-center gap-1.5"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Mover Clube
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePlayer(pForm.id, {
                        name: pForm.name,
                        age: pForm.age,
                        nationality: pForm.nationality,
                        position: pForm.position,
                        squadTier: pForm.squadTier,
                        ovr: pForm.ovr,
                        pot: pForm.pot,
                        marketValue: pForm.marketValue,
                        askingPrice: pForm.askingPrice,
                        wage: pForm.wage,
                        releaseClause: pForm.releaseClause,
                        contractEndYear: pForm.contractEndYear,
                        agentName: pForm.agentName,
                        attributes: pForm.attributes,
                      });
                      notifySaved('Alterações do jogador salvas!');
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Salvar Jogador
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CLUBS & CRESTS */}
      {tab === 'CLUBS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#131C26] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="p-3 border-b border-slate-800">
              <select
                value={clubLeagueFilter}
                onChange={(e) => setClubLeagueFilter(e.target.value)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="ALL">Todas as 6 Ligas ({clubs.length} clubes)</option>
                {leagues.map((lg) => (
                  <option key={lg.id} value={lg.id}>
                    {lg.name} ({lg.country})
                  </option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-slate-800/70 max-h-[540px] overflow-y-auto">
              {filteredClubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectClub(c)}
                  className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors ${
                    editingClubId === c.id ? 'bg-emerald-950/40' : 'hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ClubCrest
                      shortName={c.shortName}
                      primaryColor={c.primaryColor}
                      secondaryColor={c.secondaryColor}
                      crestUrl={c.crestUrl}
                      name={c.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{c.name}</div>
                      <div className="text-xs text-slate-400 truncate">{c.stadiumName}</div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xs text-emerald-400 shrink-0">
                    {formatBRL(c.budget)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-5">
            {!cForm ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione um clube ao lado para editar nome, sigla, estádio, cores, orçamento ou enviar um escudo PNG local / URL.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <ClubCrest
                    shortName={cForm.shortName}
                    primaryColor={cForm.primaryColor}
                    secondaryColor={cForm.secondaryColor}
                    crestUrl={cForm.crestUrl}
                    name={cForm.name}
                    size="lg"
                  />
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">
                      Editando Clube: {cForm.name}
                    </h3>
                    <div className="text-xs text-slate-400">
                      {room.leagues[cForm.leagueId]?.name} · {cForm.crestUrl ? 'Escudo personalizado/real ativo' : 'Usando escudo SVG automático'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Nome do Clube</span>
                    <input
                      type="text"
                      value={cForm.name}
                      onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Sigla (3 letras)</span>
                    <input
                      type="text"
                      maxLength={3}
                      value={cForm.shortName}
                      onChange={(e) =>
                        setCForm({ ...cForm, shortName: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num uppercase text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Estádio</span>
                    <input
                      type="text"
                      value={cForm.stadiumName}
                      onChange={(e) => setCForm({ ...cForm, stadiumName: e.target.value })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Capacidade</span>
                    <input
                      type="number"
                      value={cForm.stadiumCapacity}
                      onChange={(e) =>
                        setCForm({ ...cForm, stadiumCapacity: Number(e.target.value) })
                      }
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Verba de Contratações (R$)</span>
                    <input
                      type="number"
                      step={5000000}
                      value={cForm.budget}
                      onChange={(e) => setCForm({ ...cForm, budget: Number(e.target.value) })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Teto Salarial Anual (R$/ano)</span>
                    <input
                      type="number"
                      step={5000000}
                      value={cForm.wageBudget}
                      onChange={(e) => setCForm({ ...cForm, wageBudget: Number(e.target.value) })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Cor Primária</span>
                    <input
                      type="color"
                      value={cForm.primaryColor}
                      onChange={(e) => setCForm({ ...cForm, primaryColor: e.target.value })}
                      className="w-full h-9 bg-[#0B1117] border border-slate-700 rounded-lg p-1"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Cor Secundária</span>
                    <input
                      type="color"
                      value={cForm.secondaryColor}
                      onChange={(e) => setCForm({ ...cForm, secondaryColor: e.target.value })}
                      className="w-full h-9 bg-[#0B1117] border border-slate-700 rounded-lg p-1"
                    />
                  </label>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <span className="text-xs text-slate-300 font-medium block">
                    Escudo do Clube (URL externa ou Upload PNG Local compactado)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      value={cForm.crestUrl ?? ''}
                      onChange={(e) => setCForm({ ...cForm, crestUrl: e.target.value })}
                      placeholder="https://... (deixe vazio para escudo SVG automático)"
                      className="flex-1 min-w-[200px] bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                    <input
                      ref={crestUploadRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const compressed = await compressImageFileToDataUrl(file);
                          setCForm({ ...cForm, crestUrl: compressed });
                          notifySaved('Escudo PNG local carregado! Clique em Salvar Clube.');
                        } catch {
                          notifySaved('Falha ao processar imagem local.');
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => crestUploadRef.current?.click()}
                      className="px-3 py-2 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs text-sky-400 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      Upload PNG Local
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateClub(cForm.id, {
                        name: cForm.name,
                        shortName: cForm.shortName,
                        stadiumName: cForm.stadiumName,
                        stadiumCapacity: cForm.stadiumCapacity,
                        budget: cForm.budget,
                        wageBudget: cForm.wageBudget,
                        cash: cForm.cash,
                        primaryColor: cForm.primaryColor,
                        secondaryColor: cForm.secondaryColor,
                        crestUrl: cForm.crestUrl?.trim() || undefined,
                      });
                      notifySaved('Clube atualizado com sucesso!');
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Salvar Clube
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: STAFF EDITOR */}
      {tab === 'STAFF' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#131C26] border border-slate-800 rounded-xl p-4 space-y-3">
            <label className="space-y-1 block">
              <span className="text-xs text-slate-400">Selecionar Clube</span>
              <select
                value={staffClubId}
                onChange={(e) => {
                  setStaffClubId(e.target.value);
                  setSForm(null);
                }}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({room.leagues[c.leagueId]?.name})
                  </option>
                ))}
              </select>
            </label>

            <div className="divide-y divide-slate-800/70">
              {selectedClubStaff.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSForm(JSON.parse(JSON.stringify(st)) as StaffMember)}
                  className={`w-full py-2.5 px-3 text-left flex items-center justify-between gap-2 transition-colors ${
                    sForm?.id === st.id ? 'bg-emerald-950/40' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-emerald-400">
                      {st.role.replace(/_/g, ' ')}
                    </div>
                    <div className="text-sm font-medium text-white">{st.name}</div>
                  </div>
                  <div className="text-xs font-mono-num text-slate-300">
                    {formatWage(st.wage)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-5">
            {!sForm ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Selecione um membro da comissão técnica ao lado para editar nome, salário anual (R$) e atributos 1–20.
              </div>
            ) : (
              <div className="space-y-4">
                <h3 className="font-display text-xl font-bold text-white">
                  Editando Staff: {sForm.name}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Nome</span>
                    <input
                      type="text"
                      value={sForm.name}
                      onChange={(e) => setSForm({ ...sForm, name: e.target.value })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-slate-400">Salário Anual (R$/ano)</span>
                    <input
                      type="number"
                      step={50000}
                      value={sForm.wage}
                      onChange={(e) => setSForm({ ...sForm, wage: Number(e.target.value) })}
                      className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {(
                    [
                      ['tacticalCoaching', 'Treino Tático'],
                      ['fitnessCoaching', 'Treino Físico'],
                      ['judgingPotential', 'Av. Potencial'],
                      ['judgingAbility', 'Av. Capacidade'],
                      ['motivation', 'Motivação'],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="space-y-1">
                      <span className="text-[11px] text-slate-400 block">{label}</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={sForm.attributes[k]}
                        onChange={(e) =>
                          setSForm({
                            ...sForm,
                            attributes: {
                              ...sForm.attributes,
                              [k]: Math.min(20, Math.max(1, Number(e.target.value))),
                            },
                          })
                        }
                        className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono-num text-white"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateStaff) {
                        onUpdateStaff(selectedStaffClub.id, sForm);
                        notifySaved('Membro da comissão técnica atualizado!');
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Salvar Staff
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LEAGUES & RULES */}
      {tab === 'LEAGUES' && (
        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-6 max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-xl font-bold text-white">
              Editor de Ligas e Regras de Inscrição
            </h3>
            <select
              value={leagueEditId}
              onChange={(e) => {
                const id = e.target.value as LeagueId;
                setLeagueEditId(id);
                const found = room.leagues[id];
                if (found) setLForm(JSON.parse(JSON.stringify(found)) as LeagueInfo);
              }}
              className="bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            >
              {leagues.map((lg) => (
                <option key={lg.id} value={lg.id}>
                  {lg.name} ({lg.country})
                </option>
              ))}
            </select>
          </div>

          {lForm && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Nome da Liga</span>
                  <input
                    type="text"
                    value={lForm.name}
                    onChange={(e) => setLForm({ ...lForm, name: e.target.value })}
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Resumo das Regras</span>
                  <input
                    type="text"
                    value={lForm.registration.summary}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: { ...lForm.registration, summary: e.target.value },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Máximo de Inscritos</span>
                  <input
                    type="number"
                    min={18}
                    max={50}
                    value={lForm.registration.maxRegistered}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          maxRegistered: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Limite de Estrangeiros</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={lForm.registration.maxForeigners}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          maxForeigners: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Mín. Formados no País</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={lForm.registration.minHomegrown ?? 0}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          minHomegrown: Number(e.target.value) || undefined,
                        },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-slate-400">Estrangeiros p/ Jogo (Matchday)</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={lForm.registration.maxMatchForeigners ?? 0}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          maxMatchForeigners: Number(e.target.value) || undefined,
                        },
                      })
                    }
                    className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs pt-1">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(lForm.registration.strictSalaryCap)}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          strictSalaryCap: e.target.checked,
                        },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  Teto Salarial Rígido (estilo LaLiga)
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(lForm.registration.mandatoryReleaseClause)}
                    onChange={(e) =>
                      setLForm({
                        ...lForm,
                        registration: {
                          ...lForm.registration,
                          mandatoryReleaseClause: e.target.checked,
                        },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  Cláusula Rescisória Obrigatória
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (onUpdateLeague) {
                      onUpdateLeague(lForm.id, {
                        name: lForm.name,
                        registration: lForm.registration,
                      });
                      notifySaved('Regras da liga atualizadas!');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Salvar Liga
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CREATE PLAYER */}
      {tab === 'CREATE' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onCreatePlayer({
              name: newName.trim(),
              age: newAge,
              nationality: newNat,
              position: newPos,
              ovr: newOvr,
              pot: newPot,
              clubId: newClubId || null,
              marketValue: newValue,
              wage: newWage,
              releaseClause: newClause,
              contractEndYear: newContractYear,
              agentName: newAgent,
              trait: newTrait || undefined,
            });
            setNewName('');
            notifySaved('Novo jogador adicionado ao banco de dados!');
          }}
          className="bg-[#131C26] border border-slate-800 rounded-xl p-6 max-w-2xl space-y-4"
        >
          <h3 className="font-display text-xl font-bold text-white">
            Criar Novo Jogador no Mundo (R$ Anual)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Nome Completo</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Gabriel Barbosa, Pelé..."
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Nacionalidade</span>
              <input
                type="text"
                value={newNat}
                onChange={(e) => setNewNat(e.target.value)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Posição</span>
              <select
                value={newPos}
                onChange={(e) => setNewPos(e.target.value as Position)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                {(['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as Position[]).map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Clube Inicial</span>
              <select
                value={newClubId}
                onChange={(e) => setNewClubId(e.target.value)}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="">Sem Clube (Mercado Livre)</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Idade</span>
              <input
                type="number"
                min={15}
                max={45}
                value={newAge}
                onChange={(e) => setNewAge(Number(e.target.value))}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Overall / Potencial</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={newOvr}
                  onChange={(e) => setNewOvr(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                />
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={newPot}
                  onChange={(e) => setNewPot(Number(e.target.value))}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Valor de Mercado (R$)</span>
              <input
                type="number"
                step={500000}
                value={newValue}
                onChange={(e) => setNewValue(Number(e.target.value))}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">
                Salário Anual (R$/ano) · ~{formatMonthlyApprox(newWage)}
              </span>
              <input
                type="number"
                step={50000}
                value={newWage}
                onChange={(e) => setNewWage(Number(e.target.value))}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Multa Rescisória (R$)</span>
              <input
                type="number"
                step={1000000}
                value={newClause}
                onChange={(e) => setNewClause(Number(e.target.value))}
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono-num text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">Fim Contrato / Agente</span>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={2026}
                  max={2035}
                  value={newContractYear}
                  onChange={(e) => setNewContractYear(Number(e.target.value))}
                  className="bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono-num text-white"
                />
                <input
                  type="text"
                  value={newAgent}
                  onChange={(e) => setNewAgent(e.target.value)}
                  className="col-span-2 bg-[#0B1117] border border-slate-700 rounded-lg px-2 py-2 text-xs text-white"
                />
              </div>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Característica Especial</span>
            <input
              type="text"
              value={newTrait}
              onChange={(e) => setNewTrait(e.target.value)}
              placeholder="Ex: Artilheiro, Maestro, Muralha..."
              className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            />
          </label>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Adicionar Jogador à Liga
          </button>
        </form>
      )}

      {/* TAB 6: IMPORT / EXPORT + AUTOMATIC CURRENCY & ANNUAL SALARY CONVERTER */}
      {tab === 'IMPORT_EXPORT' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Full Database JSON */}
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-white">
              Exportar / Importar Database Completa (.json)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Exporte todas as 6 ligas, 116 clubes, escudos, base Sub-20/23 e comissão técnica em um único arquivo <code>.json</code> ou restaure uma database personalizada antes de abrir a sala online.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExportFullDatabase}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Exportar Database Completa (.json)
              </button>

              {onReplaceRoom && (
                <>
                  <input
                    ref={fullDbJsonRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const parsed = JSON.parse(await file.text()) as RoomState;
                        if (!parsed?.clubs || !parsed?.players || !parsed?.leagues) {
                          setImportMsg('Arquivo JSON não corresponde a uma database completa válida.');
                          return;
                        }
                        onReplaceRoom(parsed);
                        notifySaved('Database completa importada!');
                      } catch {
                        setImportMsg('Erro ao ler JSON da database completa.');
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fullDbJsonRef.current?.click()}
                    className="px-4 py-2.5 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-sky-400 flex items-center gap-1.5"
                  >
                    <Upload className="w-4 h-4" />
                    Importar Database Completa (.json)
                  </button>
                </>
              )}
            </div>
          </div>

          {/* CSV / JSON Player Importer with € -> R$ & Weekly -> Annual Converter */}
          <div className="bg-[#131C26] border border-slate-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-white">
              Importar Planilha (.csv / .json) com Conversor Automático
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Colunas aceitas: <code>name, age, nationality, position, ovr, pot, club, marketValue, wage, releaseClause, contractEndYear, agentName</code>. Converta automaticamente Euro (€) para Real (R$) e salário semanal/mensal para anual.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Moeda de Origem</span>
                <select
                  value={sourceCurrency}
                  onChange={(e) => setSourceCurrency(e.target.value as 'EUR' | 'BRL')}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="EUR">Euro (€ → R$)</option>
                  <option value="BRL">Já em Real (R$)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Taxa € 1 = R$</span>
                <input
                  type="number"
                  step={0.05}
                  min={1}
                  disabled={sourceCurrency !== 'EUR'}
                  value={fxRateEurToBrl}
                  onChange={(e) => setFxRateEurToBrl(Number(e.target.value) || 6.2)}
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono-num text-white disabled:opacity-50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Salário na Planilha</span>
                <select
                  value={salaryPeriod}
                  onChange={(e) =>
                    setSalaryPeriod(e.target.value as 'WEEKLY' | 'MONTHLY' | 'ANNUAL')
                  }
                  className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="WEEKLY">Semanal (x52 → Anual)</option>
                  <option value="MONTHLY">Mensal (x12 → Anual)</option>
                  <option value="ANNUAL">Já Anual (x1)</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={spreadsheetInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleParseSpreadsheet(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => spreadsheetInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Selecionar Planilha (.csv / .json)
              </button>

              {parsedPreview.length > 0 && onImportPlayers && (
                <button
                  type="button"
                  onClick={() => {
                    onImportPlayers(parsedPreview);
                    setParsedPreview([]);
                    notifySaved(`${parsedPreview.length} jogadores importados em R$ Anual!`);
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Confirmar Importação ({parsedPreview.length})
                </button>
              )}
            </div>

            {importMsg && <div className="text-xs text-emerald-400">{importMsg}</div>}

            {parsedPreview.length > 0 && (
              <div className="max-h-44 overflow-y-auto bg-[#0B1117] border border-slate-800 rounded-lg divide-y divide-slate-800 text-[11px]">
                {parsedPreview.slice(0, 12).map((pl, idx) => (
                  <div key={idx} className="px-3 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-white font-medium truncate">
                      {pl.name} ({pl.position} · {pl.ovr})
                    </span>
                    <span className="font-mono-num text-emerald-400 shrink-0">
                      Val {formatBRL(pl.marketValue)} · Sal {formatWage(pl.wage)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: SYNC REAL LEAGUES & CRESTS (realDataFetcher.ts) + PlaymakerStats */}
      {tab === 'SYNC' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#131C26] border border-slate-800 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-emerald-400" />
                Sincronizar Ligas e Escudos Reais (116 Clubes)
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Busca em lote os escudos oficiais de alta resolução de todos os 20 clubes de cada liga (18 na Bundesliga/Ligue 1) usando{' '}
                <strong className="text-slate-200">GitHub football-logos</strong> e{' '}
                <strong className="text-slate-200">Wikipedia / Wikimedia API</strong> como fontes primárias (sem corte de 10 clubes) + complemento TheSportsDB e garantia de 25 Profissionais + 16 Base Sub-20/23 + 5 Staff em R$ Anual.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={runningRealFetcher}
                onClick={() => void handleRunRealDataSync()}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2"
              >
                <Globe className={`w-4 h-4 ${runningRealFetcher ? 'animate-spin' : ''}`} />
                {runningRealFetcher
                  ? 'Sincronizando Ligas e Escudos...'
                  : 'Sincronizar Ligas e Escudos Reais'}
              </button>

              <button
                type="button"
                onClick={handleExportFullDatabase}
                className="px-4 py-2.5 rounded-lg bg-[#0B1117] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-sky-400 flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Exportar Database Completa (.json)
              </button>

              {isPreGameDraft && onUseDraftForOnline && (
                <button
                  type="button"
                  onClick={onUseDraftForOnline}
                  className="px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Usar esta Database ao Criar Sala Online
                </button>
              )}
            </div>

            {syncProgress && (
              <div className="bg-[#0B1117] border border-slate-800 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-medium">{syncProgress.step}</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    {syncProgress.pct}% ({syncProgress.updatedCrests}/{syncProgress.totalClubs} escudos)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${syncProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            {syncReport && (
              <div className="border border-emerald-500/40 bg-emerald-950/20 p-4 rounded-lg space-y-2 text-xs">
                <div className="font-semibold text-emerald-300">
                  Sincronização concluída: {syncReport.syncedCrests}/{syncReport.totalClubs} clubes com escudos reais carregados!
                </div>
                <div className="text-slate-300">
                  Fontes usadas: {syncReport.sourcesUsed.join(' · ')}
                  {syncReport.enrichedClubs > 0
                    ? ` · ${syncReport.enrichedClubs} elencos completados para 25 Pro + 16 Base + 5 Staff.`
                    : ' · Todos os 116 clubes completos com 25 Pro + 16 Base + 5 Staff.'}
                </div>
              </div>
            )}

            {syncError && (
              <div className="border border-rose-500/40 bg-rose-950/30 text-rose-200 px-4 py-3 rounded-lg text-xs">
                {syncError}
              </div>
            )}
          </div>

          {/* Secondary: Single-Club PlaymakerStats AI Sync (in active room) */}
          <div className="lg:col-span-5 bg-[#131C26] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                Importar Clube Específico via PlaymakerStats
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Opcional: cole um link de equipe/jogador do <strong>playmakerstats.com</strong> na sala ativa para atualizar atletas pontuais.
              </p>
            </div>

            <select
              value={syncClubId}
              onChange={(e) => setSyncClubId(e.target.value)}
              className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="">Buscar e adicionar ao Mercado Livre</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({room.leagues[c.leagueId]?.name})
                </option>
              ))}
            </select>

            <input
              type="url"
              value={playmakerUrl}
              onChange={(e) => setPlaymakerUrl(e.target.value)}
              placeholder="https://www.playmakerstats.com/..."
              className="w-full bg-[#0B1117] border border-slate-700 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
            />

            {!syncClubId && (
              <input
                type="text"
                value={syncQuery}
                onChange={(e) => setSyncQuery(e.target.value)}
                placeholder="Ex: Elenco atual Palmeiras 2026"
                className="w-full bg-[#0B1117] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            )}

            <button
              type="button"
              disabled={syncingAi || isPreGameDraft}
              onClick={async () => {
                setSyncingAi(true);
                setSyncError(null);
                setSyncAiResult(null);
                try {
                  const res = await fetch(`/api/rooms/${room.roomCode}/sync-real-data`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      clubId: syncClubId || undefined,
                      query: syncClubId ? undefined : syncQuery,
                      playmakerUrl: playmakerUrl.trim() || undefined,
                    }),
                  });
                  const data = (await res.json()) as {
                    ok?: boolean;
                    updatedCount?: number;
                    transferWindowInfo?: string;
                    sources?: Array<{ url: string; title?: string }>;
                    error?: string;
                  };
                  if (!res.ok || !data.ok) {
                    setSyncError(data.error || 'Falha ao consultar dados online.');
                  } else {
                    setSyncAiResult({
                      message: `${data.updatedCount ?? 0} jogadores reais sincronizados.`,
                      windowInfo: data.transferWindowInfo,
                      sources: data.sources,
                    });
                  }
                } catch {
                  setSyncError('Erro de conexão ao consultar dados online.');
                } finally {
                  setSyncingAi(false);
                }
              }}
              className="w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-white"
            >
              {isPreGameDraft
                ? 'Disponível dentro da Sala Online'
                : syncingAi
                  ? 'Consultando...'
                  : 'Consultar PlaymakerStats'}
            </button>

            {syncAiResult && (
              <div className="border border-emerald-500/40 bg-emerald-950/20 p-3 rounded-lg space-y-1.5 text-xs">
                <div className="font-semibold text-emerald-300">{syncAiResult.message}</div>
                {syncAiResult.sources &&
                  syncAiResult.sources.slice(0, 3).map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-sky-400 hover:underline truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title || src.url}</span>
                    </a>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
