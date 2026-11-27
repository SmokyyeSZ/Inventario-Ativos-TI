import React, { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import { X, Terminal as TerminalIcon, Send, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Asset } from '../types';
import { executeAdminTerminalCommand, testConnectionPing } from '../services/api';
import { getTerminalSuggestions, TerminalSuggestion } from '../utils/terminalCommands';

interface ConnectTerminalModalProps {
  asset: Asset;
  allAssets?: Asset[];
  isOpen: boolean;
  isSuperuser: boolean;
  onClose: () => void;
  onMutated: () => Promise<void> | void;
}

interface LogLine {
  kind: 'cmd' | 'ok' | 'error' | 'info';
  text: string;
}

export const ConnectTerminalModal: React.FC<ConnectTerminalModalProps> = ({
  asset,
  allAssets = [],
  isOpen,
  isSuperuser,
  onClose,
  onMutated,
}) => {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [command, setCommand] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [selectedSugIdx, setSelectedSugIdx] = useState(0);
  const [hideSuggestions, setHideSuggestions] = useState(false);
  const [pingStats, setPingStats] = useState<{ latencyMs: number | null; openPorts: number[] }>({
    latencyMs: null,
    openPorts: [],
  });
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const assetList = useMemo(
    () => (allAssets.length > 0 ? allAssets : [asset]),
    [allAssets, asset]
  );

  const suggestions = useMemo(
    () => (hideSuggestions ? [] : getTerminalSuggestions(command, assetList, 5)),
    [command, assetList, hideSuggestions]
  );

  const inlineGhost = useMemo(() => {
    if (!command || suggestions.length === 0) return '';
    const active = suggestions[selectedSugIdx] || suggestions[0];
    if (
      active.insertText.toLowerCase().startsWith(command.toLowerCase()) &&
      active.insertText.length > command.length
    ) {
      return active.insertText.slice(command.length);
    }
    return '';
  }, [command, suggestions, selectedSugIdx]);

  useEffect(() => {
    setSelectedSugIdx(0);
  }, [command]);

  useEffect(() => {
    if (!isOpen) return;

    if (!isSuperuser) {
      setLogs([
        {
          kind: 'error',
          text: '[403 FORBIDDEN] Acesso ao Terminal Administrativo restrito a Superusuários.',
        },
      ]);
      return;
    }

    setLogs([
      {
        kind: 'ok',
        text: `[ROOT-CONSOLE] Sessão administrativa real vinculada ao ativo #${asset.id} (${asset.nome} | ${asset.ip || 'sem IP'})`,
      },
      {
        kind: 'info',
        text: `[ATRIBUTOS] Tipo: ${asset.tipo} (x${(asset.fatorExposicao ?? 1.0).toFixed(1)}) | SO: ${asset.sistemaOperacional || '-'} | Status: ${asset.status}`,
      },
      {
        kind: 'info',
        text: `[RISCO ATUAL] Risco Final: ${asset.riscoFinal.toFixed(2)} | CVEs: ${asset.cves.length} | Conexões: ${asset.conexoes.length}`,
      },
      {
        kind: 'info',
        text: '[PROMPT] Digite parte de um comando e aperte [Tab] para autocompletar, ou use os atalhos acima.',
      },
    ]);

    testConnectionPing(asset.id)
      .then((res) => {
        setPingStats({ latencyMs: res.latencyMs, openPorts: res.openPorts });
      })
      .catch(() => {
        setPingStats({ latencyMs: null, openPorts: [] });
      });
  }, [isOpen, isSuperuser, asset.id]);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!isOpen) return null;

  const applySuggestion = (sug: TerminalSuggestion) => {
    setCommand(sug.insertText);
    setHideSuggestions(false);
    setSelectedSugIdx(0);
    inputRef.current?.focus();
  };

  const runRealCommand = async (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed || isExecuting) return;

    if (trimmed.toLowerCase() === 'clear') {
      setLogs([]);
      setCommand('');
      return;
    }

    setLogs((prev) => [...prev, { kind: 'cmd', text: `root@${asset.nome}:~$ ${trimmed}` }]);
    setCommand('');
    setHideSuggestions(false);
    setIsExecuting(true);

    try {
      const res = await executeAdminTerminalCommand(trimmed, asset.id);
      const entries: LogLine[] = res.output.map((line) => ({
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
        testConnectionPing(asset.id)
          .then((p) => setPingStats({ latencyMs: p.latencyMs, openPorts: p.openPorts }))
          .catch(() => undefined);
      }
    } catch (err) {
      let msg = 'Falha ao executar comando no servidor Django.';
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 403) {
          msg = '403 Forbidden: operação permitida apenas para Superusuários Administradores.';
        } else if (err.response?.data?.erro) {
          msg = String(err.response.data.erro);
        }
      }
      setLogs((prev) => [...prev, { kind: 'error', text: `[ERRO] ${msg}` }]);
    } finally {
      setIsExecuting(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && suggestions.length > 0) {
      e.preventDefault();
      applySuggestion(suggestions[selectedSugIdx] || suggestions[0]);
      return;
    }
    if (e.key === 'Escape' && suggestions.length > 0) {
      e.preventDefault();
      setHideSuggestions(true);
      return;
    }
    if (suggestions.length > 0 && command.trim().length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSugIdx((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSugIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="relative w-full max-w-3xl bg-[#070b13] border border-emerald-500/40 rounded-xl shadow-[0_0_35px_rgba(16,185,129,0.2)] flex flex-col max-h-[85vh] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-800 bg-[#0a1120]">
          <div className="flex items-center gap-3">
            <TerminalIcon className="w-5 h-5 text-emerald-400" />
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white font-mono">{asset.nome}</span>
              <span className="text-xs font-mono text-cyan-400">({asset.ip || 'sem IP'})</span>
              {isSuperuser ? (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Root Conectado
                </span>
              ) : (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" /> Acesso Restrito
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSuperuser && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-2.5 bg-[#05080f] border-b border-slate-800/80 text-xs font-mono text-slate-400">
            <div className="flex items-center gap-4">
              <span>
                Latência ORM:{' '}
                <strong className="text-cyan-300 tabular-nums">
                  {pingStats.latencyMs !== null ? `${pingStats.latencyMs} ms` : '--'}
                </strong>
              </span>
              <span>
                Portas Ativas:{' '}
                <strong className="text-slate-200">
                  {pingStats.openPorts.length > 0 ? pingStats.openPorts.join(', ') : 'Nenhuma'}
                </strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => runRealCommand(`ping ${asset.id}`)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 transition-colors text-xs cursor-pointer"
              >
                Ping Real
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => runRealCommand(`cve list ${asset.id}`)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 transition-colors text-xs cursor-pointer"
              >
                Listar CVEs
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => runRealCommand(`conn list ${asset.id}`)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-xs cursor-pointer"
              >
                Conexões
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => runRealCommand(`asset isolate ${asset.id}`)}
                className="px-2.5 py-1 rounded bg-rose-950/70 hover:bg-rose-900/70 text-rose-300 border border-rose-700/60 transition-colors text-xs cursor-pointer"
              >
                Isolar Nó
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => runRealCommand(`asset restore ${asset.id}`)}
                className="px-2.5 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-700/60 transition-colors text-xs cursor-pointer"
              >
                Restaurar
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 p-5 overflow-y-auto font-mono text-xs space-y-1 bg-[#05080f] min-h-[280px]">
          {logs.map((log, index) => (
            <div
              key={index}
              className={`whitespace-pre-wrap break-words ${
                log.kind === 'cmd'
                  ? 'text-cyan-400 font-semibold pt-2'
                  : log.kind === 'error'
                  ? 'text-rose-400'
                  : log.kind === 'ok'
                  ? 'text-emerald-400'
                  : 'text-slate-300'
              }`}
            >
              {log.text}
            </div>
          ))}
          {isExecuting && (
            <div className="text-amber-400 animate-pulse">[EXECUTANDO NO BACKEND DJANGO...]</div>
          )}
          <div ref={terminalEndRef} />
        </div>

        {isSuperuser && (
          <div className="relative bg-[#0a1120] border-t border-slate-800">
            {suggestions.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 z-20 mx-3 mb-1.5 rounded-lg bg-[#0b1322]/98 border border-emerald-500/40 shadow-2xl overflow-hidden">
                <ul className="max-h-40 overflow-y-auto divide-y divide-slate-800/60">
                  {suggestions.map((sug, idx) => (
                    <li
                      key={`${sug.display}-${idx}`}
                      onMouseEnter={() => setSelectedSugIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applySuggestion(sug);
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-mono cursor-pointer ${
                        idx === selectedSugIdx
                          ? 'bg-emerald-950/70 text-emerald-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="truncate">{sug.display}</span>
                      <span className="text-[10px] text-slate-400 truncate max-w-[240px]">
                        {sug.description}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runRealCommand(command);
              }}
              className="p-3 flex items-center gap-2"
            >
              <span className="font-mono text-xs text-emerald-400 pl-2 shrink-0">
                root@{asset.nome}:~$
              </span>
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
                  placeholder="Digite comando e aperte Tab para autocompletar..."
                  className="relative w-full bg-transparent border-0 text-slate-100 text-xs font-mono focus:outline-none placeholder-slate-500"
                />
              </div>
              <button
                type="submit"
                disabled={isExecuting}
                className="p-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
