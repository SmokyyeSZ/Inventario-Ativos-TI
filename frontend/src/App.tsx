import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { LoginView } from './components/LoginView';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import {
  ActiveTab,
  Asset,
  AuthUser,
  CveItem,
  NetworkConnection,
  RiskPropagationMetrics,
} from './types';
import {
  initialMetrics,
  fetchCurrentUser,
  logoutOnServer,
  fetchDashboardMetrics,
  fetchAssets,
  createAssetOnServer,
  updateAssetOnServer,
  deleteAssetOnServer,
  linkCveToAssetOnServer,
  scanCvesForAssetOnServer,
  unlinkCveOnServer,
  addConnectionOnServer,
  updateConnectionOnServer,
  deleteConnectionOnServer,
  updateApiBaseUrl,
} from './services/api';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { AssetInventoryTable } from './components/AssetInventoryTable';
import { EquipmentDetails } from './components/EquipmentDetails';
import { AdminTerminalView } from './components/AdminTerminalView';
import { EditAssetModal } from './components/EditAssetModal';
import { LinkCveModal } from './components/LinkCveModal';
import { ConnectTerminalModal } from './components/ConnectTerminalModal';
import { AddAssetModal } from './components/AddAssetModal';
import { ApiConfigModal } from './components/ApiConfigModal';

export const App: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  const getTabFromPath = (pathname: string): ActiveTab => {
    if (pathname === '/inventario') return 'inventory';
    if (pathname === '/equipamentos') return 'details';
    if (pathname === '/terminal') return 'terminal';
    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => getTabFromPath(location.pathname));
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [metrics, setMetrics] = useState<RiskPropagationMetrics>(initialMetrics);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [propagationSpeed, setPropagationSpeed] = useState<number>(initialMetrics.propagationSpeed);
  const [apiUrl, setApiUrl] = useState<string>(
    import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8000/api')
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLinkCveModalOpen, setIsLinkCveModalOpen] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [isAddAssetModalOpen, setIsAddAssetModalOpen] = useState(false);
  const [isApiConfigModalOpen, setIsApiConfigModalOpen] = useState(false);

  const isSuperuser = Boolean(currentUser?.isSuperuser);

  useEffect(() => {
    setActiveTab(getTabFromPath(location.pathname));
  }, [location.pathname]);

  useEffect(() => {
    loadData();
  }, []);

  const clearSessionState = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    setCurrentUser(null);
    setAssets([]);
    setSelectedAsset(null);
    setMetrics(initialMetrics);
    setIsConnectModalOpen(false);
    setErrorMessage('');
  };

  const loadData = async (keepSelectedId?: string) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      if (location.pathname !== '/login' && location.pathname !== '/register') {
        navigate('/login', { replace: true });
      }
      return;
    }

    setIsRefreshing(true);
    setErrorMessage('');
    try {
      const [fetchedUser, fetchedMetrics, fetchedAssets] = await Promise.all([
        fetchCurrentUser(),
        fetchDashboardMetrics(),
        fetchAssets(),
      ]);
      setCurrentUser(fetchedUser);
      setMetrics(fetchedMetrics);
      setAssets(fetchedAssets);
      if (fetchedAssets.length > 0) {
        const targetId = keepSelectedId ?? selectedAsset?.id;
        const found = fetchedAssets.find((a) => String(a.id) === String(targetId));
        setSelectedAsset(found || fetchedAssets[0]);
      } else {
        setSelectedAsset(null);
      }
    } catch (err) {
      if (!localStorage.getItem('accessToken') || (axios.isAxiosError(err) && err.response?.status === 401)) {
        clearSessionState();
        navigate('/login', { replace: true });
      } else {
        setErrorMessage('Não foi possível sincronizar os dados com o servidor Django.');
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    try {
      if (refreshToken) {
        await logoutOnServer(refreshToken);
      }
    } catch {
      // Mesmo se o token já estiver expirado, limpamos a sessão local com segurança
    } finally {
      clearSessionState();
      navigate('/login', { replace: true });
    }
  };

  const handleSelectAsset = (asset: Asset) => {
    setSelectedAsset(asset);
    setActiveTab('details');
    navigate('/equipamentos');
  };

  const handleSaveAsset = async (updatedFields: Partial<Asset>) => {
    if (!selectedAsset) return;
    await updateAssetOnServer(selectedAsset.id, updatedFields);
    await loadData(selectedAsset.id);
  };

  const handleDeleteAsset = async (asset: Asset) => {
    if (!window.confirm(`Tem certeza que deseja apagar o ativo "${asset.nome}"?`)) return;
    await deleteAssetOnServer(asset.id);
    await loadData();
  };

  const handleLinkCve = async (cve: Partial<CveItem> & { id: string; modo?: 'api' | 'manual' }) => {
    if (!selectedAsset) return;
    await linkCveToAssetOnServer(selectedAsset.id, cve);
    await loadData(selectedAsset.id);
  };

  const handleScanCves = async (query: string, limit: number) => {
    if (!selectedAsset) {
      throw new Error('Nenhum ativo selecionado para o Auto-Scan.');
    }
    const result = await scanCvesForAssetOnServer(selectedAsset.id, query, limit);
    await loadData(selectedAsset.id);
    return result;
  };

  const handleUnlinkCve = async (cveId: string) => {
    if (!selectedAsset) return;
    await unlinkCveOnServer(selectedAsset.id, cveId);
    await loadData(selectedAsset.id);
  };

  const handleAddConnection = async (conn: NetworkConnection) => {
    if (!selectedAsset) return;
    await addConnectionOnServer(selectedAsset.id, conn);
    await loadData(selectedAsset.id);
  };

  const handleUpdateConnection = async (connId: string, updated: Partial<NetworkConnection>) => {
    if (!selectedAsset) return;
    await updateConnectionOnServer(selectedAsset.id, connId, updated);
    await loadData(selectedAsset.id);
  };

  const handleDeleteConnection = async (connId: string) => {
    if (!selectedAsset) return;
    await deleteConnectionOnServer(selectedAsset.id, connId);
    await loadData(selectedAsset.id);
  };

  const handleAddAsset = async (newAsset: Partial<Asset>) => {
    const created = await createAssetOnServer(newAsset);
    await loadData(created.id);
  };

  const handleMenuClick = async (tab: ActiveTab) => {
    if (tab === 'dashboard') {
      setActiveTab('dashboard');
      navigate('/dashboard');
    } else if (tab === 'inventory') {
      setActiveTab('inventory');
      navigate('/inventario');
    } else if (tab === 'details') {
      setActiveTab('details');
      navigate('/equipamentos');
    } else if (tab === 'terminal' && isSuperuser) {
      setActiveTab('terminal');
      navigate('/terminal');
    }
  };

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100 flex flex-col font-sans selection:bg-rose-500/30 selection:text-rose-200">
      {!isAuthPage && (
        <Navbar
          activeTab={activeTab}
          onTabChange={handleMenuClick}
          onOpenApiConfig={() => setIsApiConfigModalOpen(true)}
          onRefreshData={() => loadData()}
          onLogout={handleLogout}
          isRefreshing={isRefreshing}
          selectedAssetNome={selectedAsset?.nome}
          currentUser={currentUser}
        />
      )}

      <main className={isAuthPage ? 'flex-1 w-full' : 'flex-1 max-w-[1720px] w-full mx-auto p-4 lg:p-8'}>
        {errorMessage && !isAuthPage ? (
          <div className="flex flex-col items-center justify-center p-12 border border-rose-500/40 bg-[#0b101b] rounded-xl shadow-[0_0_30px_rgba(239,68,68,0.15)] text-center min-h-[50vh]">
            <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mb-4 border border-rose-500/50">
              <span className="text-rose-500 text-3xl">⚠️</span>
            </div>
            <h2 className="text-xl font-bold font-mono text-white mb-2">Conexão com o Servidor Perdida</h2>
            <p className="text-sm font-mono text-rose-400 mb-6">{errorMessage}</p>
            <button
              onClick={() => loadData()}
              className="px-6 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold font-mono text-xs rounded-lg transition-colors cursor-pointer"
            >
              Tentar Reconectar
            </button>
          </div>
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />

            <Route
              path="/dashboard"
              element={
                <DashboardView
                  metrics={metrics}
                  assets={assets}
                  onSelectAsset={handleSelectAsset}
                  selectedAssetId={selectedAsset?.id}
                  propagationSpeed={propagationSpeed}
                  onPropagationSpeedChange={setPropagationSpeed}
                  onGoToInventory={() => handleMenuClick('inventory')}
                />
              }
            />

            <Route
              path="/inventario"
              element={
                <AssetInventoryTable
                  assets={assets}
                  isSuperuser={isSuperuser}
                  onSelectAsset={handleSelectAsset}
                  onEditAsset={(asset) => {
                    setSelectedAsset(asset);
                    setIsEditModalOpen(true);
                  }}
                  onConnectAsset={(asset) => {
                    if (!isSuperuser) return;
                    setSelectedAsset(asset);
                    setIsConnectModalOpen(true);
                  }}
                  onDeleteAsset={handleDeleteAsset}
                  onOpenAddModal={() => setIsAddAssetModalOpen(true)}
                />
              }
            />

            <Route
              path="/equipamentos"
              element={
                selectedAsset ? (
                  <EquipmentDetails
                    asset={selectedAsset}
                    allAssets={assets}
                    isSuperuser={isSuperuser}
                    onSelectAnotherAsset={setSelectedAsset}
                    onOpenEdit={() => setIsEditModalOpen(true)}
                    onOpenLinkCve={() => setIsLinkCveModalOpen(true)}
                    onOpenConnect={() => {
                      if (isSuperuser) setIsConnectModalOpen(true);
                    }}
                    onUnlinkCve={handleUnlinkCve}
                    onAddConnection={handleAddConnection}
                    onUpdateConnection={handleUpdateConnection}
                    onDeleteConnection={handleDeleteConnection}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-500 font-mono mt-10">
                    Nenhum equipamento selecionado ou cadastrado sob sua responsabilidade.
                  </div>
                )
              }
            />

            <Route
              path="/login"
              element={<LoginView initialMode="login" onLoginSuccess={() => loadData()} />}
            />

            <Route
              path="/register"
              element={<LoginView initialMode="register" onLoginSuccess={() => loadData()} />}
            />

            <Route
              path="/terminal"
              element={
                <AdminTerminalView
                  currentUser={currentUser}
                  assets={assets}
                  onMutated={() => loadData(selectedAsset?.id)}
                  onBackToDashboard={() => handleMenuClick('dashboard')}
                />
              }
            />
          </Routes>
        )}
      </main>

      {!isAuthPage && (
        <footer className="border-t border-slate-900 bg-[#05080e] px-4 lg:px-8 py-4 text-xs font-mono text-slate-500">
          <div className="max-w-[1720px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-slate-400 font-semibold">JESTER SECURITY INTELLIGENCE</span>
              <span>·</span>
              <span>REST API Endpoint: {apiUrl}</span>
            </div>
            <div>
              <span>Modelo Espectral: Matriz Adjacente de Markov &amp; Autovalor Máximo (λmax)</span>
            </div>
          </div>
        </footer>
      )}

      {selectedAsset && (
        <>
          {isEditModalOpen && (
            <EditAssetModal
              asset={selectedAsset}
              isOpen={isEditModalOpen}
              onClose={() => setIsEditModalOpen(false)}
              onSave={handleSaveAsset}
            />
          )}

          <LinkCveModal
            assetName={selectedAsset.nome}
            assetOs={selectedAsset.sistemaOperacional}
            isOpen={isLinkCveModalOpen}
            onClose={() => setIsLinkCveModalOpen(false)}
            onLink={handleLinkCve}
            onScan={handleScanCves}
          />

          {isSuperuser && (
            <ConnectTerminalModal
              asset={selectedAsset}
              allAssets={assets}
              isOpen={isConnectModalOpen}
              isSuperuser={isSuperuser}
              onClose={() => setIsConnectModalOpen(false)}
              onMutated={() => loadData(selectedAsset.id)}
            />
          )}
        </>
      )}

      <AddAssetModal
        isOpen={isAddAssetModalOpen}
        onClose={() => setIsAddAssetModalOpen(false)}
        onAdd={handleAddAsset}
      />

      <ApiConfigModal
        isOpen={isApiConfigModalOpen}
        onClose={() => setIsApiConfigModalOpen(false)}
        currentUrl={apiUrl}
        onSaveUrl={(newUrl) => {
          updateApiBaseUrl(newUrl);
          setApiUrl(newUrl);
        }}
      />
    </div>
  );
};

export default App;
