import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  Cloud,
  Cpu,
  Crosshair,
  Database,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Network,
  RotateCcw,
  Scan,
  Server,
  Shield,
  Sparkles,
} from 'lucide-react';
import { Asset } from '../types';

interface NetworkTopologyGraphProps {
  assets: Asset[];
  onSelectAsset: (asset: Asset) => void;
  selectedAssetId?: string;
  propagationSpeed: number;
  onPropagationSpeedChange: (val: number) => void;
}

interface RawLink {
  id: string;
  source: string;
  target: string;
  weight: number;
  direcao: 'Inbound' | 'Outbound' | 'Bidirecional';
  riskFlow: boolean;
}

interface AssetNodeData extends Record<string, unknown> {
  asset: Asset;
  activeCvesCount: number;
  riskRole: 'origin' | 'propagated' | 'safe';
  isDimmed: boolean;
  isFocused: boolean;
  onInspect: (asset: Asset) => void;
}

interface RiskEdgeData extends Record<string, unknown> {
  weight: number;
  direcao: 'Inbound' | 'Outbound' | 'Bidirecional';
  riskFlow: boolean;
  propagationSpeed: number;
  isDimmed: boolean;
  isHighlighted: boolean;
}

type AssetFlowNode = Node<AssetNodeData, 'assetNode'>;
type RiskFlowEdge = Edge<RiskEdgeData, 'riskEdge'>;

function getAssetTypeIcon(tipo: string) {
  switch (tipo) {
    case 'Database':
      return <Database className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
    case 'Firewall':
      return <Shield className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
    case 'Gateway':
      return <Network className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    case 'Cloud Endpoint':
      return <Cloud className="w-3.5 h-3.5 text-sky-300 shrink-0" />;
    case 'Workstation':
      return <Monitor className="w-3.5 h-3.5 text-slate-300 shrink-0" />;
    default:
      return <Server className="w-3.5 h-3.5 text-rose-300 shrink-0" />;
  }
}

function getMinimapNodeColor(node: Node): string {
  const data = node.data as AssetNodeData | undefined;
  const risk = Number(data?.asset?.riscoFinal ?? 0);
  if (data?.riskRole === 'origin' || risk >= 9.0) return '#ef4444';
  if (data?.riskRole === 'propagated' || risk >= 4.0) return '#f59e0b';
  return '#0ea5e9';
}

const AssetTopologyNode = memo(({ data }: NodeProps<AssetFlowNode>) => {
  const { asset, activeCvesCount, riskRole, isDimmed, isFocused, onInspect } = data;
  const risk = Number(asset.riscoFinal ?? 0);

  const cardTheme =
    riskRole === 'origin'
      ? {
          border: isFocused
            ? 'border-rose-400 ring-2 ring-rose-500/60 shadow-[0_0_24px_rgba(239,68,68,0.45)]'
            : 'border-rose-500/75 shadow-[0_0_18px_rgba(239,68,68,0.22)]',
          bg: 'bg-[#17090e]',
          scoreColor: 'text-rose-400',
          badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
          badgeText: `ORIGEM · ${activeCvesCount} CVE${activeCvesCount > 1 ? 's' : ''}`,
          dotClass: 'bg-rose-500 animate-pulse',
        }
      : riskRole === 'propagated'
      ? {
          border: isFocused
            ? 'border-amber-400 ring-2 ring-amber-500/60 shadow-[0_0_22px_rgba(245,158,11,0.45)]'
            : 'border-amber-500/65 border-dashed shadow-[0_0_14px_rgba(245,158,11,0.18)]',
          bg: 'bg-[#161007]',
          scoreColor: 'text-amber-400',
          badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
          badgeText: 'PROPAGADO',
          dotClass: 'bg-amber-400',
        }
      : {
          border: isFocused
            ? 'border-cyan-400 ring-2 ring-cyan-500/60 shadow-[0_0_20px_rgba(6,182,212,0.4)]'
            : 'border-cyan-700/65 shadow-[0_0_10px_rgba(6,182,212,0.12)]',
          bg: 'bg-[#08121f]',
          scoreColor: 'text-cyan-300',
          badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
          badgeText: 'SEGURO',
          dotClass: 'bg-emerald-400',
        };

  const hiddenHandle = '!w-2 !h-2 !opacity-0 !border-0 !bg-transparent pointer-events-none';

  return (
    <div
      className={`relative w-[206px] rounded-xl border px-3 py-2.5 transition-all duration-200 select-none ${cardTheme.bg} ${cardTheme.border}`}
      style={{ opacity: isDimmed ? 0.2 : 1 }}
    >
      {/* Handles nas 4 direções para conexão limpa pelo lado mais próximo */}
      <Handle id="t-top" type="target" position={Position.Top} className={hiddenHandle} />
      <Handle id="s-top" type="source" position={Position.Top} className={hiddenHandle} />
      <Handle id="t-bottom" type="target" position={Position.Bottom} className={hiddenHandle} />
      <Handle id="s-bottom" type="source" position={Position.Bottom} className={hiddenHandle} />
      <Handle id="t-left" type="target" position={Position.Left} className={hiddenHandle} />
      <Handle id="s-left" type="source" position={Position.Left} className={hiddenHandle} />
      <Handle id="t-right" type="target" position={Position.Right} className={hiddenHandle} />
      <Handle id="s-right" type="source" position={Position.Right} className={hiddenHandle} />

      <div className="flex items-center justify-between gap-1.5 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          {getAssetTypeIcon(asset.tipo)}
          <span
            title={asset.nome}
            className="text-[12px] font-mono font-bold text-white truncate tracking-wide"
          >
            {asset.nome}
          </span>
        </div>

        <button
          type="button"
          title="Inspecionar Equipamento (ou dê duplo clique no card)"
          onClick={(e) => {
            e.stopPropagation();
            onInspect(asset);
          }}
          className="p-1 rounded bg-slate-800/80 hover:bg-cyan-600 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2">
        <span className="truncate max-w-[118px]">{asset.departamento}</span>
        <span className="text-slate-500 shrink-0">{asset.ip || 'sem IP'}</span>
      </div>

      <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80">
        <span
          className={`inline-flex items-center gap-1.5 text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border ${cardTheme.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${cardTheme.dotClass}`} />
          {cardTheme.badgeText}
        </span>

        <span className={`text-xs font-mono font-extrabold tabular-nums ${cardTheme.scoreColor}`}>
          {risk.toFixed(1)}
        </span>
      </div>
    </div>
  );
});
AssetTopologyNode.displayName = 'AssetTopologyNode';

const RiskPropagationEdge = memo((props: EdgeProps<RiskFlowEdge>) => {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerEnd,
    markerStart,
    data,
  } = props;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.25,
  });

  const [reversePath] = getBezierPath({
    sourceX: targetX,
    sourceY: targetY,
    sourcePosition: targetPosition,
    targetX: sourceX,
    targetY: sourceY,
    targetPosition: sourcePosition,
    curvature: 0.25,
  });

  const weight = data?.weight ?? 0.1;
  const direcao = data?.direcao ?? 'Bidirecional';
  const riskFlow = Boolean(data?.riskFlow);
  const speed = data?.propagationSpeed ?? 0.85;
  const isDimmed = Boolean(data?.isDimmed);
  const isHighlighted = Boolean(data?.isHighlighted);

  const strokeColor = riskFlow ? '#ef4444' : '#38bdf8';
  const animDuration = `${Math.max(1.8 / speed, 0.55)}s`;
  const dirSymbol = direcao === 'Outbound' ? '→' : direcao === 'Inbound' ? '←' : '↔';

  return (
    <g style={{ opacity: isDimmed ? 0.14 : 1, transition: 'opacity 180ms ease' }}>
      {riskFlow && (
        <path
          d={edgePath}
          fill="none"
          stroke="#ef4444"
          strokeWidth={isHighlighted ? 7 : 5}
          strokeOpacity={0.14}
        />
      )}

      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={isHighlighted ? 2.8 : riskFlow ? 2.1 : 1.6}
        strokeDasharray={riskFlow ? '6 4' : undefined}
        markerEnd={markerEnd}
        markerStart={markerStart}
      />

      {/* Partículas animadas acompanhando o sentido real da propagação */}
      {(direcao === 'Outbound' || direcao === 'Bidirecional') && (
        <circle r={isHighlighted ? 4.2 : 3.4} fill={riskFlow ? '#f87171' : '#38bdf8'}>
          <animateMotion path={edgePath} dur={animDuration} repeatCount="indefinite" />
        </circle>
      )}

      {(direcao === 'Inbound' || direcao === 'Bidirecional') && (
        <circle r={isHighlighted ? 4.2 : 3.4} fill={riskFlow ? '#fb923c' : '#38bdf8'}>
          <animateMotion
            path={reversePath}
            dur={animDuration}
            begin={direcao === 'Bidirecional' ? `${Math.max(0.9 / speed, 0.28)}s` : '0s'}
            repeatCount="indefinite"
          />
        </circle>
      )}

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            opacity: isDimmed ? 0.15 : 1,
            pointerEvents: 'none',
          }}
          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold tabular-nums border ${
            riskFlow
              ? 'bg-[#1a0b10]/95 text-rose-300 border-rose-500/45'
              : 'bg-[#07111e]/95 text-cyan-300 border-cyan-500/40'
          }`}
        >
          {weight.toFixed(2)} {dirSymbol}
        </div>
      </EdgeLabelRenderer>
    </g>
  );
});
RiskPropagationEdge.displayName = 'RiskPropagationEdge';

const NODE_TYPES = { assetNode: AssetTopologyNode };
const EDGE_TYPES = { riskEdge: RiskPropagationEdge };

const CARD_W = 206;
const CARD_H = 96;

/**
 * Layout 1 (Padrão): Clusters por Sub-rede com BFS + Fruchterman–Reingold calibrado para cards legíveis.
 */
function computeClusterLayout(
  visibleAssets: Asset[],
  links: RawLink[]
): { positions: Map<string, { x: number; y: number }>; componentCount: number } {
  const positions = new Map<string, { x: number; y: number }>();
  if (visibleAssets.length === 0) return { positions, componentCount: 0 };

  const visibleIds = new Set(visibleAssets.map((a) => String(a.id)));
  const assetById = new Map(visibleAssets.map((a) => [String(a.id), a]));

  const adj = new Map<string, Set<string>>();
  for (const id of visibleIds) adj.set(id, new Set());
  for (const l of links) {
    if (visibleIds.has(l.source) && visibleIds.has(l.target) && l.source !== l.target) {
      adj.get(l.source)!.add(l.target);
      adj.get(l.target)!.add(l.source);
    }
  }

  const visited = new Set<string>();
  const connectedComps: string[][] = [];
  const isolatedIds: string[] = [];

  const sortedIds = [...visibleIds].sort((a, b) => {
    const degDiff = (adj.get(b)?.size ?? 0) - (adj.get(a)?.size ?? 0);
    if (degDiff !== 0) return degDiff;
    const riskDiff =
      Number(assetById.get(b)?.riscoFinal ?? 0) - Number(assetById.get(a)?.riscoFinal ?? 0);
    if (riskDiff !== 0) return riskDiff;
    return a.localeCompare(b);
  });

  for (const startId of sortedIds) {
    if (visited.has(startId)) continue;
    if ((adj.get(startId)?.size ?? 0) === 0) {
      visited.add(startId);
      isolatedIds.push(startId);
      continue;
    }
    const comp: string[] = [];
    const queue = [startId];
    visited.add(startId);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const nxt of [...(adj.get(curr) || [])].sort()) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    connectedComps.push(comp);
  }

  connectedComps.sort((a, b) => b.length - a.length);

  interface SolvedComp {
    coords: Map<string, { x: number; y: number }>;
    width: number;
    height: number;
  }

  const solveComp = (compIds: string[]): SolvedComp => {
    const n = compIds.length;
    const pos = new Map<string, { x: number; y: number }>();

    if (n === 1) {
      pos.set(compIds[0], { x: 0, y: 0 });
      return { coords: pos, width: CARD_W, height: CARD_H };
    }
    if (n === 2) {
      pos.set(compIds[0], { x: 0, y: 0 });
      pos.set(compIds[1], { x: 310, y: 0 });
      return { coords: pos, width: 310 + CARD_W, height: CARD_H };
    }

    // Inicialização em camadas BFS para minimizar cruzamentos já no frame 0
    const rootId = compIds[0];
    const depth = new Map<string, number>([[rootId, 0]]);
    const bfsQ = [rootId];
    while (bfsQ.length > 0) {
      const u = bfsQ.shift()!;
      const d = depth.get(u)!;
      for (const v of adj.get(u) || []) {
        if (!depth.has(v)) {
          depth.set(v, d + 1);
          bfsQ.push(v);
        }
      }
    }

    const layers = new Map<number, string[]>();
    for (const id of compIds) {
      const d = depth.get(id) ?? 1;
      if (!layers.has(d)) layers.set(d, []);
      layers.get(d)!.push(id);
    }

    const k = 285;
    for (const [layerIdx, ids] of layers.entries()) {
      if (layerIdx === 0) {
        pos.set(ids[0], { x: 0, y: 0 });
      } else {
        const radius = layerIdx * 260;
        ids.forEach((id, idx) => {
          const angle = -Math.PI / 2 + (2 * Math.PI * idx) / ids.length + layerIdx * 0.35;
          pos.set(id, {
            x: Math.cos(angle) * radius * 1.15,
            y: Math.sin(angle) * radius * 0.85,
          });
        });
      }
    }

    const compSet = new Set(compIds);
    const compEdges: [string, string][] = [];
    const seen = new Set<string>();
    for (const u of compIds) {
      for (const v of adj.get(u) || []) {
        if (!compSet.has(v)) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) continue;
        seen.add(key);
        compEdges.push([u, v]);
      }
    }

    const iterations = 260;
    let temp = Math.max(240, Math.sqrt(n) * 140);
    const cooling = temp / (iterations + 1);
    const disp = new Map<string, { dx: number; dy: number }>();

    for (let iter = 0; iter < iterations; iter++) {
      for (const id of compIds) disp.set(id, { dx: 0, dy: 0 });

      for (let i = 0; i < n; i++) {
        const u = compIds[i];
        const pu = pos.get(u)!;
        const du = disp.get(u)!;
        for (let j = i + 1; j < n; j++) {
          const v = compIds[j];
          const pv = pos.get(v)!;
          const dv = disp.get(v)!;

          let dx = pu.x - pv.x;
          let dy = pu.y - pv.y;
          let dist = Math.hypot(dx, dy);
          if (dist < 0.01) {
            dx = ((i + 1) % 3) - 1 + 0.4;
            dy = ((j + 1) % 3) - 1 - 0.3;
            dist = Math.hypot(dx, dy);
          }
          const force = (k * k) / dist;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          du.dx += fx;
          du.dy += fy;
          dv.dx -= fx;
          dv.dy -= fy;
        }
      }

      for (const [u, v] of compEdges) {
        const pu = pos.get(u)!;
        const pv = pos.get(v)!;
        const dx = pu.x - pv.x;
        const dy = pu.y - pv.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const force = (dist * dist) / k;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp.get(u)!.dx -= fx;
        disp.get(u)!.dy -= fy;
        disp.get(v)!.dx += fx;
        disp.get(v)!.dy += fy;
      }

      for (const id of compIds) {
        const p = pos.get(id)!;
        const d = disp.get(id)!;
        d.dx -= p.x * 0.018;
        d.dy -= p.y * 0.032;
        const dLen = Math.hypot(d.dx, d.dy) || 0.01;
        const step = Math.min(dLen, temp);
        p.x += (d.dx / dLen) * step;
        p.y += (d.dy / dLen) * step;
      }

      temp = Math.max(0.5, temp - cooling);
    }

    // Separação retangular/elíptica rigorosa para cards 206x96px nunca encostarem
    const minRx = CARD_W + 64;
    const minRy = CARD_H + 54;
    for (let pass = 0; pass < 45; pass++) {
      let moved = false;
      for (let i = 0; i < n; i++) {
        const pu = pos.get(compIds[i])!;
        for (let j = i + 1; j < n; j++) {
          const pv = pos.get(compIds[j])!;
          const dx = pu.x - pv.x;
          const dy = pu.y - pv.y;
          const nx = dx / minRx;
          const ny = dy / minRy;
          const ellip = Math.hypot(nx, ny);
          if (ellip < 1.0) {
            moved = true;
            const safe = ellip < 0.001 ? 0.001 : ellip;
            const push = (1.0 - ellip) * 0.55;
            const px = (nx / safe) * push * minRx;
            const py = (ny / safe) * push * minRy;
            pu.x += px;
            pu.y += py;
            pv.x -= px;
            pv.y -= py;
          }
        }
      }
      if (!moved) break;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pos.values()) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    for (const p of pos.values()) {
      p.x -= minX;
      p.y -= minY;
    }

    return {
      coords: pos,
      width: maxX - minX + CARD_W,
      height: maxY - minY + CARD_H,
    };
  };

  const solved = connectedComps.map(solveComp);
  const maxShelfW = Math.max(1750, solved.length > 0 ? solved[0].width + 720 : 1750);
  const gapX = 140;
  const gapY = 120;

  let cursorX = 40;
  let cursorY = 40;
  let rowH = 0;

  for (const sc of solved) {
    if (cursorX > 40 && cursorX + sc.width > maxShelfW) {
      cursorX = 40;
      cursorY += rowH + gapY;
      rowH = 0;
    }
    for (const [id, p] of sc.coords.entries()) {
      positions.set(id, {
        x: Math.round(cursorX + p.x),
        y: Math.round(cursorY + p.y),
      });
    }
    cursorX += sc.width + gapX;
    rowH = Math.max(rowH, sc.height);
  }

  // Nós isolados (quando usuário seleciona "Todos (50)") em grade organizada abaixo
  if (isolatedIds.length > 0) {
    const startY = solved.length > 0 ? cursorY + rowH + 140 : 60;
    const cols = 6;
    isolatedIds.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      positions.set(id, {
        x: 40 + col * (CARD_W + 46),
        y: startY + row * (CARD_H + 40),
      });
    });
  }

  return { positions, componentCount: connectedComps.length };
}

/**
 * Layout 2 (Alternativo): Camadas Arquiteturais Esquerda → Direita
 * (Firewall -> Gateway -> Servidor/Cloud -> Database -> Workstation) com ordenação baricêntrica (Sugiyama).
 */
function computeLayeredLayout(
  visibleAssets: Asset[],
  links: RawLink[]
): { positions: Map<string, { x: number; y: number }>; componentCount: number } {
  const positions = new Map<string, { x: number; y: number }>();
  if (visibleAssets.length === 0) return { positions, componentCount: 0 };

  const tierOf = (tipo: string): number => {
    if (tipo === 'Firewall') return 0;
    if (tipo === 'Gateway') return 1;
    if (tipo === 'Internal Server' || tipo === 'Servidor' || tipo === 'Cloud Endpoint') return 2;
    if (tipo === 'Database') return 3;
    return 4;
  };

  const columns: Asset[][] = [[], [], [], [], []];
  for (const a of visibleAssets) {
    columns[tierOf(a.tipo)].push(a);
  }
  columns.forEach((col) =>
    col.sort((a, b) => Number(b.riscoFinal ?? 0) - Number(a.riscoFinal ?? 0))
  );

  // Adjacência para baricentro
  const adj = new Map<string, Set<string>>();
  for (const a of visibleAssets) adj.set(String(a.id), new Set());
  for (const l of links) {
    adj.get(l.source)?.add(l.target);
    adj.get(l.target)?.add(l.source);
  }

  const indexInCol = () => {
    const map = new Map<string, number>();
    columns.forEach((col) => col.forEach((a, i) => map.set(String(a.id), i)));
    return map;
  };

  // 4 passadas de baricentro (Sugiyama) para alinhar nós conectados na mesma altura Y
  for (let pass = 0; pass < 4; pass++) {
    const yIdx = indexInCol();
    for (let c = 1; c < columns.length; c++) {
      columns[c].sort((a, b) => {
        const avg = (asset: Asset) => {
          const ns = [...(adj.get(String(asset.id)) || [])].filter((id) => yIdx.has(id));
          if (ns.length === 0) return 999;
          return ns.reduce((acc, id) => acc + (yIdx.get(id) ?? 0), 0) / ns.length;
        };
        return avg(a) - avg(b);
      });
    }
  }

  const colSpacingX = CARD_W + 145;
  const rowSpacingY = CARD_H + 46;
  const maxRows = Math.max(...columns.map((c) => c.length), 1);

  let nonEmptyCols = 0;
  columns.forEach((col) => {
    if (col.length === 0) return;
    const colHeight = (col.length - 1) * rowSpacingY;
    const totalMaxH = (maxRows - 1) * rowSpacingY;
    const offsetY = Math.round((totalMaxH - colHeight) / 2);

    col.forEach((asset, rIdx) => {
      positions.set(String(asset.id), {
        x: 40 + nonEmptyCols * colSpacingX,
        y: 40 + offsetY + rIdx * rowSpacingY,
      });
    });
    nonEmptyCols++;
  });

  return { positions, componentCount: nonEmptyCols };
}

function chooseClosestHandles(
  sPos: { x: number; y: number },
  tPos: { x: number; y: number }
): { sourceHandle: string; targetHandle: string } {
  const dx = tPos.x - sPos.x;
  const dy = tPos.y - sPos.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceHandle: 's-right', targetHandle: 't-left' }
      : { sourceHandle: 's-left', targetHandle: 't-right' };
  }
  return dy >= 0
    ? { sourceHandle: 's-bottom', targetHandle: 't-top' }
    : { sourceHandle: 's-top', targetHandle: 't-bottom' };
}

const NetworkTopologyCanvasInner: React.FC<NetworkTopologyGraphProps> = ({
  assets,
  onSelectAsset,
  selectedAssetId,
  propagationSpeed,
  onPropagationSpeedChange,
}) => {
  const { fitView, setCenter } = useReactFlow();

  const [layoutMode, setLayoutMode] = useState<'clusters' | 'layers'>('clusters');
  const [viewFilter, setViewFilter] = useState<'auto' | 'connected' | 'all'>('auto');
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);

  const hasAutoCenteredRef = useRef(false);

  // Fechar modo Tela Cheia com Esc
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  // 1. Extrai vizinhos, conexões ativas e ativos visíveis
  const { neighborMap, rawLinks, connectedAssets, visibleAssets, effectiveFilter } = useMemo(() => {
    const nMap = new Map<string, Set<string>>();
    const assetRiskMap = new Map<string, number>();

    for (const a of assets) {
      const id = String(a.id);
      assetRiskMap.set(id, Number(a.riscoFinal ?? 0));
      if (!nMap.has(id)) nMap.set(id, new Set());
    }

    const seenConnIds = new Set<string>();
    const links: RawLink[] = [];

    for (const asset of assets) {
      for (const conn of asset.conexoes || []) {
        const connKey = String(conn.id || `${conn.origemId}-${conn.destinoId}`);
        if (seenConnIds.has(connKey)) continue;
        seenConnIds.add(connKey);
        if (conn.status === 'Bloqueada') continue;

        const srcId = String(conn.origemId ?? asset.id);
        const dstId = String(conn.destinoId);
        if (!nMap.has(srcId)) nMap.set(srcId, new Set());
        if (!nMap.has(dstId)) nMap.set(dstId, new Set());
        nMap.get(srcId)!.add(dstId);
        nMap.get(dstId)!.add(srcId);

        const srcRisk = assetRiskMap.get(srcId) ?? 0;
        const dstRisk = assetRiskMap.get(dstId) ?? 0;
        const weight = Number(conn.pesoPropagacao ?? 0.1);
        const direcao = conn.direcao || 'Bidirecional';

        links.push({
          id: `edge-${connKey}`,
          source: srcId,
          target: dstId,
          weight,
          direcao,
          riskFlow:
            srcRisk >= 7.0 ||
            dstRisk >= 7.0 ||
            ((srcRisk > 0 || dstRisk > 0) && weight >= 0.25) ||
            weight >= 0.45,
        });
      }
    }

    const connAssets = assets.filter((a) => (nMap.get(String(a.id))?.size ?? 0) > 0);
    const effFilter: 'connected' | 'all' =
      viewFilter === 'auto'
        ? assets.length > 16 && connAssets.length >= 2
          ? 'connected'
          : 'all'
        : viewFilter;

    const visAssets =
      effFilter === 'connected' && connAssets.length > 0 ? connAssets : assets;

    return {
      neighborMap: nMap,
      rawLinks: links,
      connectedAssets: connAssets,
      visibleAssets: visAssets,
      effectiveFilter: effFilter,
    };
  }, [assets, viewFilter]);

  // 2. Calcula coordenadas do layout selecionado
  const { positions, componentCount } = useMemo(() => {
    return layoutMode === 'clusters'
      ? computeClusterLayout(visibleAssets, rawLinks)
      : computeLayeredLayout(visibleAssets, rawLinks);
  }, [visibleAssets, rawLinks, layoutMode, layoutVersion]);

  // 3. Gera nodes e edges do React Flow
  const [nodes, setNodes, onNodesChange] = useNodesState<AssetFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<RiskFlowEdge>([]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  useEffect(() => {
    const visibleIds = new Set(visibleAssets.map((a) => String(a.id)));
    const activeFocus = focusedNodeId && visibleIds.has(focusedNodeId) ? focusedNodeId : null;
    const focusNeighbors = activeFocus ? neighborMap.get(activeFocus) : undefined;

    const matchingIds = normalizedSearch
      ? new Set(
          visibleAssets
            .filter(
              (a) =>
                a.nome.toLowerCase().includes(normalizedSearch) ||
                a.departamento.toLowerCase().includes(normalizedSearch) ||
                a.tipo.toLowerCase().includes(normalizedSearch) ||
                (a.ip || '').includes(normalizedSearch)
            )
            .map((a) => String(a.id))
        )
      : null;

    const nextNodes: AssetFlowNode[] = visibleAssets.map((asset) => {
      const id = String(asset.id);
      const pos = positions.get(id) || { x: 0, y: 0 };
      const activeCvesCount = (asset.cves || []).filter(
        (c) => String(c.status).toLowerCase() !== 'corrigido'
      ).length;
      const riskRole: AssetNodeData['riskRole'] =
        activeCvesCount > 0 ? 'origin' : Number(asset.riscoFinal ?? 0) > 0.05 ? 'propagated' : 'safe';

      const dimmedByFocus =
        Boolean(activeFocus) && id !== activeFocus && !focusNeighbors?.has(id);
      const dimmedBySearch = Boolean(matchingIds) && !matchingIds!.has(id);

      return {
        id,
        type: 'assetNode',
        position: pos,
        data: {
          asset,
          activeCvesCount,
          riskRole,
          isDimmed: dimmedByFocus || dimmedBySearch,
          isFocused: id === activeFocus || id === String(selectedAssetId ?? ''),
          onInspect: onSelectAsset,
        },
      };
    });

    const nextEdges: RiskFlowEdge[] = rawLinks
      .filter((l) => visibleIds.has(l.source) && visibleIds.has(l.target))
      .map((l) => {
        const sPos = positions.get(l.source) || { x: 0, y: 0 };
        const tPos = positions.get(l.target) || { x: 0, y: 0 };
        const { sourceHandle, targetHandle } = chooseClosestHandles(sPos, tPos);

        const isHighlighted =
          Boolean(activeFocus) && (l.source === activeFocus || l.target === activeFocus);
        const dimmedByFocus = Boolean(activeFocus) && !isHighlighted;
        const dimmedBySearch =
          Boolean(matchingIds) && !(matchingIds!.has(l.source) || matchingIds!.has(l.target));

        const arrowColor = l.riskFlow ? '#ef4444' : '#38bdf8';

        return {
          id: l.id,
          type: 'riskEdge',
          source: l.source,
          target: l.target,
          sourceHandle,
          targetHandle,
          markerEnd:
            l.direcao === 'Outbound' || l.direcao === 'Bidirecional'
              ? { type: MarkerType.ArrowClosed, color: arrowColor, width: 16, height: 16 }
              : undefined,
          markerStart:
            l.direcao === 'Inbound' || l.direcao === 'Bidirecional'
              ? { type: MarkerType.ArrowClosed, color: arrowColor, width: 16, height: 16 }
              : undefined,
          data: {
            weight: l.weight,
            direcao: l.direcao,
            riskFlow: l.riskFlow,
            propagationSpeed,
            isDimmed: dimmedByFocus || dimmedBySearch,
            isHighlighted,
          },
        };
      });

    setNodes(nextNodes);
    setEdges(nextEdges);
  }, [
    visibleAssets,
    rawLinks,
    positions,
    focusedNodeId,
    selectedAssetId,
    normalizedSearch,
    propagationSpeed,
    neighborMap,
    onSelectAsset,
    setNodes,
    setEdges,
  ]);

  // Foca automaticamente no nó mais crítico em zoom legível no carregamento inicial (ou fitView se poucos nós)
  const focusMostCritical = useCallback(() => {
    if (visibleAssets.length === 0) return;
    if (visibleAssets.length <= 8) {
      fitView({ padding: 0.2, duration: 400 });
      return;
    }
    const topAsset = [...visibleAssets].sort(
      (a, b) => Number(b.riscoFinal ?? 0) - Number(a.riscoFinal ?? 0)
    )[0];
    const pos = positions.get(String(topAsset.id));
    if (pos) {
      setCenter(pos.x + CARD_W / 2, pos.y + CARD_H / 2, { zoom: 0.78, duration: 450 });
    }
  }, [visibleAssets, positions, fitView, setCenter]);

  useEffect(() => {
    if (visibleAssets.length === 0) return;
    const timer = setTimeout(() => {
      if (!hasAutoCenteredRef.current) {
        hasAutoCenteredRef.current = true;
        focusMostCritical();
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [visibleAssets.length, focusMostCritical]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedSearch) return;
    const found = visibleAssets.find(
      (a) =>
        a.nome.toLowerCase().includes(normalizedSearch) ||
        (a.ip || '').includes(normalizedSearch) ||
        a.departamento.toLowerCase().includes(normalizedSearch)
    );
    if (found) {
      const id = String(found.id);
      setFocusedNodeId(id);
      const pos = positions.get(id);
      if (pos) {
        setCenter(pos.x + CARD_W / 2, pos.y + CARD_H / 2, { zoom: 1.05, duration: 450 });
      }
    }
  };

  const handleResetLayout = () => {
    setFocusedNodeId(null);
    setSearchQuery('');
    setLayoutVersion((v) => v + 1);
    setTimeout(() => focusMostCritical(), 100);
  };

  const containerClass = isFullscreen
    ? 'fixed inset-3 z-50 flex flex-col bg-[#070b13] border border-cyan-500/50 rounded-xl overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.9)]'
    : 'relative flex flex-col h-full bg-[#070b13] border border-slate-800 rounded-xl overflow-hidden shadow-lg';

  return (
    <div className={containerClass}>
      {/* Barra Superior de Controles Profissionais */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-b border-slate-800/80 bg-[#090e1a]">
        <div>
          <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#ef4444]"></span>
            Topologia Interativa de Propagação (React Flow)
          </h2>
          <p className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
            Arraste o fundo ou os nós · Scroll para zoom · 1 clique foca rotas · 2 cliques abre o ativo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Alternância de Auto-Layout: Clusters vs Camadas */}
          <div className="flex items-center p-0.5 bg-[#05080f] border border-slate-700 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setLayoutMode('clusters');
                setTimeout(() => focusMostCritical(), 100);
              }}
              className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                layoutMode === 'clusters'
                  ? 'bg-cyan-950/90 text-cyan-300 border border-cyan-500/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Clusters
            </button>
            <button
              type="button"
              onClick={() => {
                setLayoutMode('layers');
                setTimeout(() => fitView({ padding: 0.14, duration: 400 }), 100);
              }}
              className={`flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                layoutMode === 'layers'
                  ? 'bg-amber-950/90 text-amber-300 border border-amber-500/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3 h-3" />
              Camadas
            </button>
          </div>

          {assets.length > 14 && connectedAssets.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setViewFilter(effectiveFilter === 'connected' ? 'all' : 'connected');
                setTimeout(() => fitView({ padding: 0.14, duration: 400 }), 120);
              }}
              className="px-2.5 py-1 text-[11px] font-mono rounded-md bg-[#05080f] hover:bg-slate-800 border border-cyan-500/40 text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {effectiveFilter === 'connected'
                ? `Conectados (${connectedAssets.length}/${assets.length}) · Ver Todos`
                : `Todos (${assets.length}) · Focar Conectados`}
            </button>
          )}

          <form onSubmit={handleSearchSubmit} className="flex items-center">
            <input
              type="text"
              placeholder="Buscar ativo + Enter..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-36 sm:w-44 px-2.5 py-1 text-xs bg-[#05080f] border border-slate-700 rounded-md font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </form>

          <button
            type="button"
            onClick={focusMostCritical}
            title="Focar câmera no ativo mais crítico (zoom confortável)"
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-rose-300 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 rounded-md transition-colors cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Crítico</span>
          </button>

          <button
            type="button"
            onClick={() => fitView({ padding: 0.14, duration: 400 })}
            title="Enquadrar toda a rede na tela"
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-slate-300 bg-[#05080f] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <Scan className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden xl:inline">Enquadrar</span>
          </button>

          <button
            type="button"
            onClick={handleResetLayout}
            title="Reorganizar posições e limpar foco"
            className="p-1.5 text-slate-400 hover:text-white bg-[#05080f] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsFullscreen((prev) => !prev);
              setTimeout(() => fitView({ padding: 0.14, duration: 350 }), 120);
            }}
            title={isFullscreen ? 'Sair da Tela Cheia (Esc)' : 'Expandir Grafo em Tela Cheia'}
            className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-semibold text-white bg-cyan-700 hover:bg-cyan-600 rounded-md transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Fechar' : 'Tela Cheia'}</span>
          </button>
        </div>
      </div>

      {/* Canvas Interativo React Flow */}
      <div
        className={`jester-flow relative flex-1 w-full bg-[#05080f] ${
          isFullscreen ? 'min-h-0' : 'min-h-[480px]'
        }`}
      >
        {visibleAssets.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500">
            Nenhum ativo cadastrado para renderizar a topologia de rede.
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_event, node) => {
              setFocusedNodeId((prev) => (prev === node.id ? null : node.id));
            }}
            onNodeDoubleClick={(_event, node) => {
              const asset = (node.data as AssetNodeData)?.asset;
              if (asset) onSelectAsset(asset);
            }}
            onPaneClick={() => setFocusedNodeId(null)}
            minZoom={0.22}
            maxZoom={2.0}
            nodesConnectable={false}
            elementsSelectable={true}
            panOnDrag={true}
            zoomOnScroll={true}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.2}
              color="#1e293b"
            />
            <Controls position="bottom-left" showInteractive={false} />
            <MiniMap
              position="bottom-right"
              nodeColor={getMinimapNodeColor}
              maskColor="rgba(5, 8, 15, 0.72)"
              pannable
              zoomable
              style={{ width: 170, height: 112 }}
            />
          </ReactFlow>
        )}
      </div>

      {/* Legenda Visual "De onde vem -> Para onde vai" + Controle de Velocidade */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-800/80 bg-[#090e1a] text-[11px] font-mono text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_#ef4444]" />
            Origem (CVE ativa)
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-dashed border-amber-200" />
            Contágio Propagado
          </span>
          <span className="flex items-center gap-1.5 text-cyan-300">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            Seguro
          </span>
          <span className="text-slate-500 hidden md:inline">|</span>
          <span className="text-[10px] text-slate-400 bg-[#05080f] px-2 py-0.5 rounded border border-slate-800 flex items-center gap-1.5">
            <Cpu className="w-3 h-3 text-rose-500" />
            {nodes.length} nós · {edges.length} rotas · {componentCount}{' '}
            {layoutMode === 'clusters' ? 'sub-rede(s)' : 'camada(s)'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-slate-400 whitespace-nowrap">
            Fluxo (α={propagationSpeed.toFixed(2)}):
          </span>
          <input
            type="range"
            min="0.1"
            max="1.5"
            step="0.05"
            value={propagationSpeed}
            onChange={(e) => onPropagationSpeedChange(parseFloat(e.target.value))}
            className="w-24 accent-rose-500 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};

export const NetworkTopologyGraph: React.FC<NetworkTopologyGraphProps> = (props) => (
  <ReactFlowProvider>
    <NetworkTopologyCanvasInner {...props} />
  </ReactFlowProvider>
);
