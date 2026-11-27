import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, ShieldCheck, AlertTriangle } from 'lucide-react';
import { loginOnServer, registerOnServer } from '../services/api';
import { JesterLogo } from './JesterLogo';

interface LoginViewProps {
  initialMode?: 'login' | 'register';
  onLoginSuccess?: () => Promise<void> | void;
}

export const LoginView: React.FC<LoginViewProps> = ({ initialMode = 'login', onLoginSuccess }) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const extractApiError = (err: unknown, fallback: string): string => {
    if (axios.isAxiosError(err) && err.response?.data) {
      const data = err.response.data as Record<string, unknown>;
      const messages: string[] = [];
      for (const value of Object.values(data)) {
        if (Array.isArray(value)) {
          value.forEach((v) => {
            if (typeof v === 'string') messages.push(v);
          });
        } else if (typeof value === 'string') {
          messages.push(value);
        }
      }
      if (messages.length > 0) return messages.join(' ');
    }
    return fallback;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const data = await loginOnServer(username.trim(), password);
      localStorage.setItem('accessToken', data.access);
      localStorage.setItem('refreshToken', data.refresh);
      if (onLoginSuccess) {
        await onLoginSuccess();
      }
      navigate('/dashboard');
    } catch {
      setError('Usuário ou senha incorretos, ou servidor indisponível.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== passwordConfirm) {
      setError('As senhas digitadas não conferem.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await registerOnServer({
        username: username.trim(),
        email: email.trim(),
        password,
        passwordConfirm,
      });
      localStorage.setItem('accessToken', data.access);
      localStorage.setItem('refreshToken', data.refresh);
      if (onLoginSuccess) {
        await onLoginSuccess();
      }
      navigate('/dashboard');
    } catch (err) {
      setError(
        extractApiError(
          err,
          'Não foi possível criar a conta. Verifique os requisitos de usuário e senha.'
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b12] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0b101b] border border-cyan-500/30 rounded-xl shadow-[0_0_35px_rgba(6,182,212,0.18)] p-8">
        <div className="flex flex-col items-center mb-6">
          <JesterLogo size={46} />
          <h1 className="mt-3 text-xl font-extrabold tracking-wider text-white font-mono">
            JESTER <span className="text-rose-500">RISK</span>
          </h1>
          <p className="text-[11px] font-mono text-slate-400 tracking-widest uppercase mt-0.5">
            Security Intelligence &amp; Spectral SOC
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#060911] border border-slate-800 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-rose-950/80 text-rose-300 border border-rose-500/40 shadow-[0_0_12px_rgba(239,68,68,0.2)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Criar Conta
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs font-mono text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1.5">Usuário</label>
              <input
                type="text"
                placeholder="Digite seu usuário"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1.5">Senha</label>
              <input
                type="password"
                placeholder="Digite sua senha"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white font-semibold text-sm rounded-lg shadow-[0_0_15px_rgba(6,182,212,0.3)] cursor-pointer transition-all"
            >
              {isLoading ? 'Autenticando...' : 'Entrar no Sistema'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">Nome de Usuário</label>
              <input
                type="text"
                placeholder="Ex: analista_redes (sem espaços)"
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">E-mail (Opcional)</label>
              <input
                type="email"
                placeholder="analista@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">Senha Forte (mín. 8 caracteres)</label>
              <input
                type="password"
                placeholder="Use letras, números e símbolos"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1">Confirmar Senha</label>
              <input
                type="password"
                placeholder="Repita a senha"
                required
                minLength={8}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className="w-full px-4 py-2 bg-[#060911] border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-[#060911] border border-slate-800 flex items-center gap-2 text-[11px] font-mono text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Senha protegida por hash PBKDF2-SHA256. Contas novas acessam apenas ativos vinculados ao seu usuário.
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-semibold text-sm rounded-lg shadow-[0_0_15px_rgba(239,68,68,0.3)] cursor-pointer transition-all"
            >
              {isLoading ? 'Criando Conta...' : 'Criar Conta e Entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
