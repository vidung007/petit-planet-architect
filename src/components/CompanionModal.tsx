import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Layers,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';

interface LanInterfaceInfo {
  name: string;
  address: string;
}

interface CompanionInfoResponse {
  port: number;
  interfaces: LanInterfaceInfo[];
  selectedIp: string;
  companionUrl: string;
  hudUrl: string;
  qrSvg: string;
  hasLiveState: boolean;
  connectedClients: number;
  companionClients: number;
}

interface CompanionModalProps {
  open: boolean;
  onClose: () => void;
  companionClients: number;
  activePlanTitle: string;
  onForceResync: () => void;
}

export const CompanionModal: React.FC<CompanionModalProps> = ({
  open,
  onClose,
  companionClients,
  activePlanTitle,
  onForceResync,
}) => {
  const [info, setInfo] = useState<CompanionInfoResponse | null>(null);
  const [selectedIp, setSelectedIp] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showOverlayCard, setShowOverlayCard] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const fetchInfo = async (ipOverride?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = ipOverride ? `?ip=${encodeURIComponent(ipOverride)}` : '';
      const resp = await fetch(`/api/companion/info${qs}`);
      const data = (await resp.json()) as CompanionInfoResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not load Companion pairing info.');
      setInfo(data);
      setSelectedIp(data.selectedIp);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    onForceResync();
    void fetchInfo();
  }, [open]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    if (!info?.companionUrl) return;
    try {
      await navigator.clipboard.writeText(info.companionUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handlePopOutHud = () => {
    const url = `${window.location.origin}/?companion=1&hud=1`;
    window.open(url, 'petit-planet-companion-hud', 'width=440,height=840,noopener');
  };

  const isLoopbackOnly = !info?.interfaces || info.interfaces.length === 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/[0.1] bg-[#111113] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Second-Screen Companion &amp; Overlay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Live Status Strip */}
          <div className="rounded-lg border border-white/[0.08] bg-[#141417] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wifi
                className={`w-4 h-4 shrink-0 ${
                  companionClients > 0 ? 'text-emerald-400' : 'text-zinc-400'
                }`}
              />
              <div className="min-w-0">
                <div className="font-medium text-zinc-100 truncate">
                  Streaming: {activePlanTitle}
                </div>
                <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      companionClients > 0 ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                  {companionClients > 0
                    ? `${companionClients} companion screen${companionClients === 1 ? '' : 's'} synced`
                    : 'Ready to pair · Real-time bidirectional step sync'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onForceResync();
                void fetchInfo(selectedIp || undefined);
              }}
              className="p-1.5 rounded-md bg-[#161619] hover:bg-[#26262b] border border-white/[0.08] text-zinc-300 transition cursor-pointer shrink-0"
              title="Refresh LAN info & push current state"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* QR Code + Pair Instructions */}
          <div className="grid grid-cols-1 sm:grid-cols-[184px_1fr] gap-4 items-center">
            <div className="flex flex-col items-center justify-center rounded-xl bg-white p-3 border border-white/20 mx-auto w-[180px] h-[180px]">
              {info?.qrSvg ? (
                <div
                  className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: info.qrSvg }}
                />
              ) : (
                <div className="text-xs text-zinc-500 font-medium">Generating QR…</div>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="font-medium text-zinc-100 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-zinc-400" />
                  1. iPhone / iPad (Same Wi-Fi)
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  Scan the QR code with Camera. Tap <strong className="text-zinc-200 font-medium">Wake</strong> inside the Companion so your screen stays on while building.
                </p>
              </div>

              <div>
                <div className="font-medium text-zinc-100 flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-zinc-400" />
                  2. Windows PC Mini-HUD
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  Open the LAN URL on your PC browser beside <em>Petit Planet</em> (<kbd className="px-1 py-0.5 rounded bg-[#161619] border border-white/[0.1] text-zinc-200 font-mono text-[10px]">←</kbd>{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#161619] border border-white/[0.1] text-zinc-200 font-mono text-[10px]">→</kbd>{' '}
                  <kbd className="px-1 py-0.5 rounded bg-[#161619] border border-white/[0.1] text-zinc-200 font-mono text-[10px]">Space</kbd>).
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Zero game-client hooks · Browser-only companion
              </div>
            </div>
          </div>

          {/* Network Interface Picker */}
          {info && info.interfaces.length > 1 && (
            <div className="space-y-1">
              <label
                htmlFor="companion-ip-select"
                className="text-[11px] font-medium text-zinc-400 block"
              >
                Host network adapter
              </label>
              <select
                id="companion-ip-select"
                value={selectedIp}
                onChange={(e) => {
                  setSelectedIp(e.target.value);
                  void fetchInfo(e.target.value);
                }}
                className="w-full rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-white/30 focus:outline-none"
              >
                {info.interfaces.map((iface) => (
                  <option key={`${iface.name}-${iface.address}`} value={iface.address}>
                    {iface.address} ({iface.name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isLoopbackOnly && info && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
              Only loopback (<code className="font-mono">127.0.0.1</code>) detected—connect your Mac and phone/PC to the same Wi-Fi network, then refresh.
            </div>
          )}

          {/* Copyable LAN URL + Pop-Out Button */}
          <div className="space-y-2 pt-3 border-t border-white/[0.08]">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                aria-label="Companion LAN URL"
                value={info?.companionUrl ?? 'Loading…'}
                className="flex-1 rounded-lg bg-[#09090b] border border-white/[0.1] px-3 py-2 text-xs font-mono text-zinc-200 select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="px-3 py-2 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy URL'}
              </button>
            </div>

            <button
              type="button"
              onClick={handlePopOutHud}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
              Pop out local Mini-HUD window
            </button>

            {/* Opt-In PC Tracing-Paper Overlay Launcher Card */}
            <div className="rounded-lg border border-white/[0.08] bg-[#141417] overflow-hidden mt-2">
              <button
                type="button"
                onClick={() => setShowOverlayCard((v) => !v)}
                className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-200 hover:bg-white/[0.03] transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-zinc-400" />
                  PC Tracing-Paper Overlay (Opt-In)
                </span>
                {showOverlayCard ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>
              {showOverlayCard && (
                <div className="px-3 pb-3 space-y-2 text-[11px] text-zinc-400 border-t border-white/[0.06] pt-2.5">
                  <p className="leading-relaxed">
                    Passive visual-only click-through overlay (4-corner homography snapped onto one 16×16 chunk box; never reads memory or sends game input). Copy <code className="text-zinc-200 font-mono">overlay/</code> to your PC and run:
                  </p>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 rounded-md bg-[#09090b] border border-white/[0.08] px-2.5 py-1.5 font-mono text-[10px] text-zinc-200 truncate">
                      run_overlay.bat http://{info?.selectedIp ?? '127.0.0.1'}:{info?.port ?? 5173}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        const cmd = `run_overlay.bat http://${info?.selectedIp ?? '127.0.0.1'}:${info?.port ?? 5173}`;
                        try {
                          await navigator.clipboard.writeText(cmd);
                          setCopiedCmd(true);
                          setTimeout(() => setCopiedCmd(false), 1800);
                        } catch {
                          // ignore
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[#161619] hover:bg-[#26262b] text-zinc-200 border border-white/[0.08] text-[10px] font-medium shrink-0 transition cursor-pointer"
                    >
                      {copiedCmd ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    Hotkeys: F8 Lock · F9 Hide · F6/F7 Opacity · Alt+←/→ Step
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
