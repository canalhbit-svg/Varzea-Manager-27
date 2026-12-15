import type { FmPlayerAttributes } from '../../shared/types';

export function formatBRL(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}R$ ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${Math.round(abs / 1_000)} mil`;
  }
  return `${sign}R$ ${Math.round(abs).toLocaleString('pt-BR')}`;
}

export function formatBRLFull(val: number): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}R$ ${Math.round(Math.abs(val)).toLocaleString('pt-BR')}`;
}

export function formatAnnualWage(annualVal: number): string {
  return `${formatBRL(annualVal)}/ano`;
}

export function formatWage(annualVal: number): string {
  return formatAnnualWage(annualVal);
}

export function formatMonthlyApprox(annualVal: number): string {
  return `${formatBRL(Math.round(annualVal / 12))}/mês`;
}

export const FM_ATTR_LABELS: Record<keyof FmPlayerAttributes, string> = {
  finishing: 'Finalização',
  passing: 'Passe',
  dribbling: 'Drible',
  tackling: 'Desarme',
  vision: 'Visão de Jogo',
  decisions: 'Decisões',
  pace: 'Velocidade',
  stamina: 'Resistência',
  strength: 'Força',
};

export function getAttrBadgeColor(val: number): string {
  if (val >= 16) return 'text-emerald-400';
  if (val >= 12) return 'text-sky-400';
  if (val >= 9) return 'text-amber-400';
  return 'text-slate-400';
}

export function getScoutedAttrDisplay(
  playerId: string,
  attrKey: string,
  realValue: number,
  isScouted: boolean
): { text: string; hidden: boolean } {
  if (isScouted) {
    return { text: String(realValue), hidden: false };
  }
  let hash = 0;
  const key = `${playerId}:${attrKey}`;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const lowOffset = 1 + (Math.abs(hash) % 3);
  const highOffset = 1 + (Math.abs(hash >> 3) % 3);
  const min = Math.max(1, realValue - lowOffset);
  const max = Math.min(20, realValue + highOffset);
  return { text: `${min}-${max}`, hidden: true };
}

export function getOvrColor(ovr: number): string {
  if (ovr >= 85) return 'text-emerald-400';
  if (ovr >= 78) return 'text-sky-400';
  if (ovr >= 72) return 'text-amber-400';
  return 'text-slate-400';
}

export function getStaminaBarColor(stamina: number): string {
  if (stamina >= 75) return 'bg-emerald-500';
  if (stamina >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

export const MENTALITY_LABELS = {
  RETRANCA: 'Defensiva (Retranca)',
  EQUILIBRADA: 'Equilibrada',
  OFENSIVA: 'Ofensiva',
  PRESSAO_TOTAL: 'Pressão Total',
} as const;

export const PASSING_LABELS = {
  CURTO: 'Toque Curto',
  MISTO: 'Misto',
  DIRETO: 'Bola Longa',
} as const;

export const PRESSING_LABELS = {
  BAIXA: 'Linha Baixa',
  MEDIA: 'Pressão Média',
  ALTA: 'Gegenpress (Alta)',
} as const;

export const TRAINING_LABELS = {
  FINALIZACAO: 'Finalização',
  DEFESA: 'Compactação Defensiva',
  FISICO: 'Condicionamento Físico',
  POSSE: 'Posse & Construção',
  TATICO: 'Organização Tática',
  BOLAS_PARADAS: 'Bolas Paradas',
  DESCANSO: 'Regenerativo (Descanso)',
} as const;

export const TRAINING_INTENSITY_LABELS = {
  LEVE: 'Leve (Recuperação)',
  MODERADA: 'Moderada (Equilibrada)',
  INTENSA: 'Intensa (Máximo Ganho)',
} as const;

export const PLAYER_TRAINING_LABELS = {
  PADRAO: 'Segue Treino do Grupo',
  FINALIZACAO: 'Foco: Finalização',
  DEFESA: 'Foco: Marcação',
  FISICO: 'Foco: Físico & Explosão',
  TECNICA: 'Foco: Passe & Drible',
  REGENERATIVO: 'Regenerativo Individual',
} as const;

export const TEMPO_LABELS = {
  LENTO: 'Cadenciado',
  PADRAO: 'Padrão',
  ALTO: 'Ritmo Alto',
} as const;

export const WIDTH_LABELS = {
  FECHADA: 'Compacta',
  EQUILIBRADA: 'Equilibrada',
  ABERTA: 'Bem Aberta',
} as const;

export const LINE_LABELS = {
  RECUADA: 'Linha Baixa',
  MEDIA: 'Linha Média',
  ALTA: 'Linha Alta',
} as const;

export const TACKLING_LABELS = {
  CAUTELOSO: 'Cauteloso',
  PADRAO: 'Padrão',
  AGRESSIVO: 'Desarme Forte',
} as const;

export const ATTACK_FOCUS_LABELS = {
  EQUILIBRADO: 'Equilibrado',
  PONTAS: 'Pelos Lados',
  MEIO: 'Por Dentro',
} as const;

export const PLAYER_ROLE_LABELS = {
  GOLEIRO: 'Goleiro Clássico',
  GOLEIRO_LIBERO: 'Goleiro-Líbero',
  ZAGUEIRO: 'Zagueiro Rebatedor',
  ZAGUEIRO_CONSTRUTOR: 'Zagueiro Construtor',
  LATERAL_DEF: 'Lateral Defensivo',
  ALA_OFENSIVO: 'Ala Ofensivo',
  PRIMEIRO_VOLANTE: '1º Volante (Cão de Guarda)',
  BOX_TO_BOX: 'Segundo Volante (Box-to-Box)',
  ARMADOR: 'Armador Clássico',
  PONTA_INVERTIDO: 'Ponta Invertido',
  ATACANTE_FIXO: 'Centroavante Fixo',
  FALSO_9: 'Falso 9',
} as const;

export const TRANSPORT_LABELS = {
  ONIBUS_LEITO: 'Ônibus Leito',
  VOO_COMERCIAL: 'Voo Comercial',
  VOO_FRETADO: 'Voo Fretado',
} as const;

export const HOTEL_LABELS = {
  STANDARD: 'Hotel Standard',
  EXECUTIVO: 'Hotel Executivo',
  RESORT_CT: 'Resort / CT Exclusivo',
} as const;

export const SCHEDULE_PLAN_LABELS = {
  BATE_VOLTA: 'Bate-Volta no Dia',
  CHEGADA_ANTECIPADA: 'Chegada na Véspera',
  TREINO_LOCAL: 'Treino de Reconhecimento',
  CONCENTRACAO_FECHADA: 'Concentração Fechada (48h)',
} as const;

export function formatDateBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const EXPECTATION_LABELS = {
  TITULO: 'Brigar pelo Título',
  CONTINENTAL: 'Vaga Continental',
  MEIO_TABELA: 'Meio de Tabela',
  PERMANENCIA: 'Permanência na Divisão',
} as const;

let audioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

export function playWhistleSound(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2650, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2900, ctx.currentTime + 0.08);
    osc.frequency.setValueAtTime(2750, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore audio errors
  }
}

export function playGoalChime(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    [440, 554.37, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.07);
      gain.gain.setValueAtTime(0.06, ctx.currentTime + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.07 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.07);
      osc.stop(ctx.currentTime + i * 0.07 + 0.36);
    });
  } catch {
    // Ignore audio errors
  }
}
