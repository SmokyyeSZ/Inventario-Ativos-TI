import React, { useState, useRef, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  Terminal as TerminalIcon,
  ShieldAlert,
  Send,
  Trash2,
  ShieldCheck,
  ArrowLeft,
  CornerDownLeft,
} from 'lucide-react';
import { Asset, AuthUser } from '../types';
import { executeAdminTerminalCommand } from '../services/api';
import { getTerminalSuggestions, TerminalSuggestion } from '../utils/terminalCommands';

interface AdminTerminalViewProps {
  currentUser: AuthUser | null;
  assets: Asset[];
  onMutated: () => Promise<void> | void;
  onBackToDashboard: () => void;
}

interface LogEntry {
  kind: 'cmd' | 'ok' | 'error' | 'info';
  text: string;
}

const QUICK_COMMANDS = [
  { label: 'help', cmd: 'help' },
  { label: 'status', cmd: 'status' },
  { label: 'users list', cmd: 'users list' },
  { label: 'assets list', cmd: 'assets list' },
  { label: 'cve list', cmd: 'cve list' },
  { label: 'conn list', cmd: 'conn list' },
  { label: 'risk recalc', cmd: 'risk recalc' },
];

const CATEGORY_BADGE: Record<TerminalSuggestion['category'], string> = {
  sistema: 'bg-cyan-950/70 text-cyan-300 border-cyan-700/60',
  usuarios: 'bg-purple-950/70 text-purple-300 border-purple-700/60',
  ativos: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
  cves: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
  rede: 'bg-sky-950/70 text-sky-300 border-sky-700/60',
  dinamico: 'bg-rose-950/70 text-rose-300 border-rose-700/60',
};

function renderHighlighted(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-emerald-300 bg-emerald-500/20 rounded px-0.5 font-bold">
        {text.slice(idx, idx + q.length)}
      </span>
      {text.slice(idx + q.length)}
    </>
  );
}

export const AdminTerminalView: React.FC<AdminTerminalViewProps> = ({
  currentUser,
  assets,
  onMutated,
  onBackToDashboard,
}) => {
  const [command, setCommand] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [selectedSugIdx, setSelectedSugIdx] = useState<number>(0);
  const [hideSuggestions, setHideSuggestions] = useState<boolean>(false);

  const [logs, setLogs] = useState<LogEntry[]>([
    { kind: 'info', text: '======================================================================' },
    { kind: 'ok', text: 'JESTER RISK :: CONSOLE ADMINISTRATIVO ROOT (SUPERUSER ONLY)' },
    { kind: 'info', text: 'Comandos executam mutações REAIS no SQLite + Motor Espectral (I-A)x=b.' },
    { kind: 'info', text: "Digite qualquer trecho de comando e aperte [Tab] para autocompletar (↑/↓ navegam sugestões)." },
    { kind: 'info', text: '======================================================================' },
  ]);

  const terminalEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(
    () => (hideSuggestions ? [] : getTerminalSuggestions(command, assets, 7)),
    [command, assets, hideSuggestions]
  );

  // Texto fantasma inline estilo Fish Shell quando a 1ª sugestão começa exatamente com o digitado
  const inlineGhost = useMemo(() => {
    if (!command || suggestions.length === 0) return '';
    const active = suggestions[selectedSugIdx] || suggestions[0];
    if (active.insertText.toLowerCase().startsWith(command.toLowerCase()) && active.insertText.length > command.length) {
      return active.insertText.slice(command.length);
    }
    return '';
  }, [command, suggestions, selectedSugIdx]);

  useEffect(() => {
    setSelectedSugIdx(0);
  }, [command]);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!currentUser?.isSuperuser) {
    return (
      <div className="max-w-2xl mx-auto mt-12 p-8 bg-[#0b101b] border border-rose-500/40 rounded-xl shadow-[0_0_30px_rgba(239,68,68,0.18)] text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-rose-950/60 border border-rose-500/50 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8 text-rose-400" />
        </div>
        <h1 className="text-xl font-bold font-mono text-white">
          Acesso Negado (403 Forbidden)
        </h1>
        <p className="text-sm font-mono text-slate-300 leading-relaxed">
          O Terminal Administrativo Root é restrito exclusivamente a contas com privilégio de{' '}
          <strong className="text-rose-400">Superusuário Administrador</strong>. Sua conta atual (
          <span className="text-cyan-400">{currentUser?.username || 'analista'}</span>) opera em modo
          de analista com escopo isolado.
        </p>
        <button
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-mono font-semibold rounded-lg cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Dashboard
        </button>
      </div>
    );
  }

  const applySuggestion = (sug: TerminalSuggestion) => {
    setCommand(sug.insertText);
    setHideSuggestions(false);
    setSelectedSugIdx(0);
    inputRef.current?.focus();
  };

  const runCommand = async (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed || isExecuting) return;

    if (trimmed.toLowerCase() === 'clear') {
      setLogs([]);
      setCommand('');
      return;
    }

    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setLogs((prev) => [...prev, { kind: 'cmd', text: `root@${currentUser.username}:~$ ${trimmed}` }]);
    setCommand('');
    setHideSuggestions(false);
    setIsExecuting(true);

    try {
      const res = await executeAdminTerminalCommand(trimmed);
      const entries: LogEntry[] = res.output.map((line) => ({
        kind: !res.ok
          ? 'error'
          : line.startsWith('[OK]') || line.startsWith('[QUARENTENA') || line.startsWith('[AUTO-SCAN')
          ? 'ok'
          : 'info',
        text: line,
      }));
      setLogs((prev) => [...prev, ...entries]);

      if (res.mutated) {
        await onMutated();
      }
    } catch (err) {
      let msg = 'Falha na comunicação com POST /api/admin/terminal/.';
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 403) {
          msg = '403 Forbidden: apenas superusuários podem executar comandos administrativos.';
        } else if (err.response?.data?.erro) {
          msg = String(err.response.data.erro);
        } else if (err.response?.data?.detail) {
          msg = String(err.response.data.detail);
        }
      }
      setLogs((prev) => [...prev, { kind: 'error', text: `[ERRO HTTP] ${msg}` }]);
    } finally {
      setIsExecuting(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      if (suggestions.length > 0) {
        e.preventDefault();
        const chosen = suggestions[selectedSugIdx] || suggestions[0];
        applySuggestion(chosen);
      }
      return;
    }

    if (e.key === 'Escape') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setHideSuggestions(true);
      }
      return;
    }

    // Se houver sugestões abertas enquanto o usuário digita, ↑/↓ navegam nas sugestões
    if (suggestions.length > 0 && command.trim().length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSugIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSugIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
    }

    // Caso contrário, ↑/↓ navegam no histórico de comandos já executados
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const next = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(next);
      setHideSuggestions(true);
      setCommand(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setCommand('');
      } else {
        const next = historyIdx - 1;
        setHistoryIdx(next);
        setHideSuggestions(true);
        setCommand(history[next]);
      }
    }
  };

  return (
    <div className="bg-[#070b13] border border-emerald-500/30 rounded-xl shadow-[0_0_35px_rgba(16,185,129,0.12)] overflow-hidden flex flex-col min-h-[75vh]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800 bg-[#09111f]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-950/60 border border-emerald-500/40 flex items-center justify-center">
            <TerminalIcon className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-base font-bold font-mono text-white flex items-center gap-2">
              Terminal Administrativo Root
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> SUPERUSER: {currentUser.username}
              </span>
            </h1>
            <p className="text-xs font-mono text-slate-400">
              Autocompletar inteligente com <span className="text-emerald-300">[Tab]</span> · busca comandos, ativos reais e CVEs enquanto você digita
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setLogs([])}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-slate-400 hover:text-white bg-[#05080f] border border-slate-800 rounded-lg cursor-pointer transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Limpar Tela
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-6 py-2.5 bg-[#05080f] border-b border-slate-800/80">
        <span className="text-[11px] font-mono text-slate-500 mr-1">Atalhos 1-clique:</span>
        {QUICK_COMMANDS.map((item) => (
          <button
            key={item.cmd}
            type="button"
            disabled={isExecuting}
            onClick={() => runCommand(item.cmd)}
            className="px-2.5 py-1 rounded bg-[#0c1424] hover:bg-emerald-950/60 border border-slate-700 hover:border-emerald-500/40 text-xs font-mono text-cyan-300 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 p-5 overflow-y-auto font-mono text-xs space-y-1 bg-[#04070d] max-h-[56vh]">
        {logs.map((entry, idx) => (
          <div
            key={idx}
            className={`whitespace-pre-wrap break-words leading-relaxed ${
              entry.kind === 'cmd'
                ? 'text-cyan-400 font-bold pt-2'
                : entry.kind === 'error'
                ? 'text-rose-400'
                : entry.kind === 'ok'
                ? 'text-emerald-400'
                : 'text-slate-300'
            }`}
          >
            {entry.text}
          </div>
        ))}
        {isExecuting && (
          <div className="text-amber-400 animate-pulse pt-1">
            [EXECUTANDO NO SERVIDOR DJANGO...]
          </div>
        )}
        <div ref={terminalEndRef} />
      </div>

      {/* Painel Inteligente de Sugestões em Tempo Real (estilo zsh / VS Code) */}
      <div className="relative bg-[#09111f] border-t border-slate-800">
        {suggestions.length > 0 && (
          <div className="absolute bottom-full left-0 right-0 z-20 mx-3 mb-2 rounded-xl bg-[#0b1322]/98 border border-emerald-500/40 shadow-[0_-10px_30px_rgba(0,0,0,0.65)] overflow-hidden backdrop-blur-md">
            <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#070d18] border-b border-slate-800 text-[10px] font-mono text-slate-400">
              <span>Sugestões correspondentes ({suggestions.length})</span>
              <span className="flex items-center gap-2">
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-700">Tab</kbd> autocompletar
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">↑↓</kbd> navegar
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">Esc</kbd> fechar
              </span>
            </div>
            <ul className="max-h-56 overflow-y-auto divide-y divide-slate-800/60">
              {suggestions.map((sug, idx) => {
                const isSelected = idx === selectedSugIdx;
                return (
                  <li
                    key={`${sug.display}-${idx}`}
                    onMouseEnter={() => setSelectedSugIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applySuggestion(sug);
                    }}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs font-mono cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-950/70 text-white'
                        : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`text-[9.5px] uppercase font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                          CATEGORY_BADGE[sug.category]
                        }`}
                      >
                        {sug.category}
                      </span>
                      <span className="truncate font-semibold text-slate-100">
                        {renderHighlighted(sug.display, command)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden md:inline text-[11px] text-slate-400 truncate max-w-[300px]">
                        {sug.description}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                          Tab <CornerDownLeft className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCommand(command);
          }}
          className="p-3.5 flex items-center gap-2.5"
        >
          <span className="font-mono text-xs text-emerald-400 font-bold pl-2 shrink-0">
            root@{currentUser.username}:~$
          </span>

          {/* Input com texto fantasma (ghost completion) sobreposto */}
          <div className="relative flex-1 min-w-0">
            {inlineGhost && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center font-mono text-xs whitespace-pre overflow-hidden"
              >
                <span className="invisible">{command}</span>
                <span className="text-slate-600">{inlineGhost}</span>
              </div>
            )}
            <input
              ref={inputRef}
              type="text"
              value={command}
              onChange={(e) => {
                setCommand(e.target.value);
                setHideSuggestions(false);
              }}
              onKeyDown={handleKeyDown}
              disabled={isExecuting}
              autoComplete="off"
              spellCheck={false}
              placeholder="Digite parte de um comando (ex: iso, patch, user, scan) e aperte Tab..."
              className="relative w-full bg-transparent border-0 text-slate-100 text-xs font-mono focus:outline-none placeholder-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={isExecuting}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-mono font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Executar
          </button>
        </form>
      </div>
    </div>
  );
};
