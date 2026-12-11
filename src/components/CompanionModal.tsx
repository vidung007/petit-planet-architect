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
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0b1224] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-extrabold text-slate-100">
              Live Second-Screen Companion (Phase 3A)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Live Status Strip */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Wifi
                className={`w-4 h-4 shrink-0 ${
                  companionClients > 0 ? 'text-emerald-400' : 'text-sky-400'
                }`}
              />
              <div className="min-w-0">
                <div className="font-bold text-slate-100 truncate">
                  Streaming: {activePlanTitle}
                </div>
                <div className="text-[11px] text-emerald-300">
                  {companionClients > 0
                    ? `${companionClients} companion screen${companionClients === 1 ? '' : 's'} live-synced!`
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
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer shrink-0"
              title="Refresh LAN info & push current state"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* QR Code + Pair Instructions */}
          <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-4 items-center">
            <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-3 shadow-inner border border-slate-300 mx-auto w-[184px] h-[184px]">
              {info?.qrSvg ? (
                <div
                  className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: info.qrSvg }}
                />
              ) : (
                <div className="text-xs text-slate-500 font-semibold">Generating QR…</div>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                  1. iPhone / iPad (Same Wi-Fi)
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Point your iPhone Camera at the QR code. Tap <strong>Wake</strong> inside the Companion so your screen stays on while you build!
                </p>
              </div>

              <div>
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                  2. Windows Gaming PC Mini-HUD
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Open the LAN URL below on your Windows PC browser and snap it narrow beside <em>Petit Planet</em> (uses <kbd className="px-1 rounded bg-slate-800 text-slate-200">←</kbd> <kbd className="px-1 rounded bg-slate-800 text-slate-200">→</kbd> &amp; <kbd className="px-1 rounded bg-slate-800 text-slate-200">Space</kbd>).
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Zero game-client hooks · 100% browser-only companion
              </div>
            </div>
          </div>

          {/* Network Interface Picker (if Mac has multiple IPs like Wi-Fi + VPN) */}
          {info && info.interfaces.length > 1 && (
            <div className="space-y-1">
              <label
                htmlFor="companion-ip-select"
                className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block"
              >
                Host Network Adapter (Pick Your Home Wi-Fi IP)
              </label>
              <select
                id="companion-ip-select"
                value={selectedIp}
                onChange={(e) => {
                  setSelectedIp(e.target.value);
                  void fetchInfo(e.target.value);
                }}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100"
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
            <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 p-2 text-[11px] text-amber-200">
              Only loopback (`127.0.0.1`) detected—connect your Mac and iPhone/Windows PC to the same Wi-Fi network, then hit refresh above.
            </div>
          )}

          {/* Copyable LAN URL + Pop-Out Button */}
          <div className="space-y-2 pt-1 border-t border-slate-800">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                aria-label="Companion LAN URL"
                value={info?.companionUrl ?? 'Loading…'}
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-sky-200 select-all"
              />
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy URL'}
              </button>
            </div>

            <button
              type="button"
              onClick={handlePopOutHud}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              Pop Out Local Mini-HUD Window (Preview Here)
            </button>

            {/* Phase 3B Opt-In Windows PC Tracing-Paper Overlay Launcher Card */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden mt-2">
              <button
                type="button"
                onClick={() => setShowOverlayCard((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-slate-800/40 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  Windows PC Tracing-Paper Overlay (Phase 3B · Opt-In)
                </span>
                {showOverlayCard ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
              {showOverlayCard && (
                <div className="px-3 pb-3 space-y-2 text-[11px] text-slate-300 border-t border-slate-800/80 pt-2">
                  <p className="text-slate-400 leading-relaxed">
                    Passive visual-only click-through overlay (4-corner homography snapped onto one glowing 16×16 chunk box; never reads memory or sends game input — low-risk opt-in). Copy the <code className="text-sky-300">overlay/</code> folder to your Windows PC and run:
                  </p>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono text-[10px] text-amber-200 truncate">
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
                      className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      {copiedCmd ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Hotkeys: F8 Lock Click-Through · F9 Show/Hide · F6/F7 Opacity · Alt+←/→ Step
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
