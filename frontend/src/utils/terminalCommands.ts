import { Asset } from '../types';

export interface TerminalSuggestion {
  /** Texto inserido no input ao pressionar Tab ou clicar */
  insertText: string;
  /** Assinatura exibida no menu (com argumentos ilustrativos) */
  display: string;
  /** Descrição curta em português */
  description: string;
  /** Categoria para badge visual */
  category: 'sistema' | 'usuarios' | 'ativos' | 'cves' | 'rede' | 'dinamico';
}

export const TERMINAL_COMMAND_CATALOG: TerminalSuggestion[] = [
  { insertText: 'help', display: 'help', description: 'Lista todos os comandos administrativos reais', category: 'sistema' },
  { insertText: 'status', display: 'status', description: 'Telemetria global real (ativos, CVEs, contas e λmax)', category: 'sistema' },
  { insertText: 'whoami', display: 'whoami', description: 'Exibe o superusuário autenticado', category: 'sistema' },
  { insertText: 'risk recalc', display: 'risk recalc', description: 'Força recálculo do sistema linear (I - A)·x = b', category: 'sistema' },
  { insertText: 'clear', display: 'clear', description: 'Limpa a saída do terminal', category: 'sistema' },

  { insertText: 'users list', display: 'users list', description: 'Lista todas as contas e níveis de acesso', category: 'usuarios' },
  { insertText: 'users create ', display: 'users create <user> <senha> --admin', description: 'Cria novo Superusuário Admin (hash PBKDF2)', category: 'usuarios' },
  { insertText: 'users promote ', display: 'users promote <user>', description: 'Promove conta existente para Superusuário', category: 'usuarios' },
  { insertText: 'users demote ', display: 'users demote <user>', description: 'Rebaixa Superusuário para Analista comum', category: 'usuarios' },
  { insertText: 'users delete ', display: 'users delete <user>', description: 'Remove uma conta do banco de dados', category: 'usuarios' },

  { insertText: 'assets list', display: 'assets list', description: 'Lista todos os ativos de todos os usuários', category: 'ativos' },
  { insertText: 'asset show ', display: 'asset show <ativo>', description: 'Detalhes completos de um equipamento', category: 'ativos' },
  { insertText: 'asset create ', display: 'asset create <nome> <tipo> <ip> --dept="TI" --os="Ubuntu 24.04"', description: 'Cria novo ativo polimórfico no inventário', category: 'ativos' },
  { insertText: 'asset update ', display: 'asset update <ativo> --tipo=Servidor --dept="Core"', description: 'Atualiza atributos reais de um ativo', category: 'ativos' },
  { insertText: 'asset delete ', display: 'asset delete <ativo>', description: 'Remove ativo em cascata e recalcula risco', category: 'ativos' },
  { insertText: 'asset isolate ', display: 'asset isolate <ativo>', description: 'QUARENTENA REAL: bloqueia conexões e isola o nó', category: 'ativos' },
  { insertText: 'asset restore ', display: 'asset restore <ativo>', description: 'Remove quarentena e reativa conexões (valida det ≠ 0)', category: 'ativos' },

  { insertText: 'cve list', display: 'cve list [ativo]', description: 'Lista CVEs cadastradas com CVSS e status', category: 'cves' },
  { insertText: 'cve patch ', display: 'cve patch <CVE-CODE>', description: "Marca CVE como 'Corrigido' e recalcula risco", category: 'cves' },
  { insertText: 'cve reopen ', display: 'cve reopen <CVE-CODE>', description: "Reabre CVE para 'Ativa' e recalcula risco", category: 'cves' },
  { insertText: 'cve link ', display: 'cve link <ativo> <CVE-CODE> [--manual --cvss=9.8]', description: 'Vincula CVE via NIST NVD ou manualmente', category: 'cves' },
  { insertText: 'cve unlink ', display: 'cve unlink <ativo> <CVE-CODE>', description: 'Desvincula CVE de um equipamento', category: 'cves' },
  { insertText: 'cve scan ', display: 'cve scan <ativo> --query="Apache 2.4.49" --limit=5', description: 'Auto-Scan real no NIST NVD v2.0 por SO/Versão', category: 'cves' },

  { insertText: 'conn list', display: 'conn list [ativo]', description: 'Lista conexões de rede registradas no grafo', category: 'rede' },
  { insertText: 'conn block ', display: 'conn block <conn_id>', description: 'Bloqueia conexão específica e recalcula risco', category: 'rede' },
  { insertText: 'conn unblock ', display: 'conn unblock <conn_id>', description: 'Desbloqueia conexão (rollback se matriz singular)', category: 'rede' },
  { insertText: 'ping ', display: 'ping <ativo>', description: 'Mede latência ORM real e lista portas ativas', category: 'rede' },
];

const ASSET_ARG_PREFIXES = [
  'asset isolate ',
  'asset restore ',
  'asset show ',
  'asset update ',
  'asset delete ',
  'cve list ',
  'cve scan ',
  'cve link ',
  'cve unlink ',
  'conn list ',
  'ping ',
  'isolate ',
  'restore ',
];

const CVE_ARG_PREFIXES = ['cve patch ', 'cve fix ', 'cve reopen '];

/**
 * Retorna sugestões inteligentes em tempo real:
 * 1. Se o usuário já digitou o prefixo de um comando que aceita ativo ou CVE,
 *    sugere nomes REAIS de ativos ou códigos REAIS de CVEs do sistema.
 * 2. Filtra comandos do catálogo que COMEÇAM OU CONTÊM a sequência de letras digitada,
 *    priorizando correspondências de prefixo e depois substring.
 */
export function getTerminalSuggestions(
  rawInput: string,
  assets: Asset[] = [],
  maxItems = 7
): TerminalSuggestion[] {
  const input = rawInput.trimStart();
  const lower = input.toLowerCase();

  if (!lower) return [];

  // 1. Autocompletar dinâmico de códigos CVE reais (cve patch / cve reopen)
  for (const prefix of CVE_ARG_PREFIXES) {
    if (lower.startsWith(prefix)) {
      const arg = lower.slice(prefix.length).trim();
      const uniqueCves = new Map<string, { score: number; status: string }>();
      for (const a of assets) {
        for (const c of a.cves || []) {
          if (!uniqueCves.has(c.id)) {
            uniqueCves.set(c.id, { score: c.cvss, status: c.status });
          }
        }
      }
      const matches: TerminalSuggestion[] = [];
      for (const [code, meta] of uniqueCves.entries()) {
        if (!arg || code.toLowerCase().includes(arg)) {
          const full = `${prefix}${code}`;
          matches.push({
            insertText: full,
            display: full,
            description: `CVSS ${meta.score.toFixed(1)} · Status atual: ${meta.status}`,
            category: 'dinamico',
          });
        }
      }
      if (matches.length > 0) {
        return matches.slice(0, maxItems);
      }
    }
  }

  // 2. Autocompletar dinâmico de nomes REAIS de ativos do inventário
  for (const prefix of ASSET_ARG_PREFIXES) {
    if (lower.startsWith(prefix)) {
      const argRest = input.slice(prefix.length);
      // Só autocompleta enquanto estiver digitando o 1º argumento (nome do ativo)
      if (!argRest.includes(' ')) {
        const argLower = argRest.toLowerCase();
        const matches = assets
          .filter(
            (a) =>
              !argLower ||
              a.nome.toLowerCase().includes(argLower) ||
              (a.ip || '').includes(argLower)
          )
          .sort((a, b) => {
            const aStarts = a.nome.toLowerCase().startsWith(argLower) ? 0 : 1;
            const bStarts = b.nome.toLowerCase().startsWith(argLower) ? 0 : 1;
            if (aStarts !== bStarts) return aStarts - bStarts;
            return b.riscoFinal - a.riscoFinal;
          })
          .slice(0, maxItems)
          .map((a) => {
            const needsTrailingSpace = prefix === 'cve link ' || prefix === 'cve unlink ' || prefix === 'asset update ';
            const full = `${prefix}${a.nome}${needsTrailingSpace ? ' ' : ''}`;
            return {
              insertText: full,
              display: `${prefix}${a.nome}`,
              description: `${a.tipo} · ${a.ip || 'sem IP'} · Risco ${a.riscoFinal.toFixed(1)}`,
              category: 'dinamico' as const,
            };
          });

        if (matches.length > 0) {
          return matches;
        }
      }
    }
  }

  // 3. Busca por prefixo ou sequência de letras (substring) no catálogo de comandos
  const scored: { item: TerminalSuggestion; rank: number }[] = [];
  for (const item of TERMINAL_COMMAND_CATALOG) {
    const dispLower = item.display.toLowerCase();
    const insLower = item.insertText.toLowerCase();
    const descLower = item.description.toLowerCase();

    if (insLower === lower || dispLower === lower) {
      scored.push({ item, rank: 0 });
    } else if (insLower.startsWith(lower) || dispLower.startsWith(lower)) {
      scored.push({ item, rank: 1 });
    } else if (dispLower.includes(lower)) {
      scored.push({ item, rank: 2 });
    } else if (descLower.includes(lower)) {
      scored.push({ item, rank: 3 });
    }
  }

  scored.sort((a, b) => a.rank - b.rank || a.item.display.length - b.item.display.length);
  return scored.slice(0, maxItems).map((s) => s.item);
}
