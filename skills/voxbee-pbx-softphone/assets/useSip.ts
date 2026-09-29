"use client";

// Voxbee Softphone — store React (zustand + JsSIP) pentru o extensie Voxbee PBX (FusionPBX). Licență MIT.
// Portat din softphone-ul Voxbee CRM: apeluri multiple cu auto-hold, mute, DTMF, transfer orb (SIP REFER),
// reconectare WebSocket. JsSIP atinge `window` la import: importă modulul doar client-side
// (în Next.js: dynamic(..., { ssr: false })).
//
//   npm i jssip zustand
//   useSip.getState().init({ config: { uri, username, password, wsServer, realm, extension }, onIncoming })
//
// Configul SIP îl dă backend-ul tău (nu pune parola extensiei în bundle-ul public).
import { create } from "zustand";
import JsSIP from "jssip";

export type CallState = "ringing" | "progress" | "answered" | "held" | "ended";

export interface Call {
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  session: any;
  direction: "incoming" | "outgoing";
  remoteNumber: string;
  displayName?: string;
  /** Numele rezolvat de aplicația ta (contact / pacient), opțional */
  resolvedName?: string;
  state: CallState;
  muted: boolean;
  createdAt: number;
  answeredAt?: number;
  sipCallId?: string;
}

export interface SipConfig {
  uri: string;
  username: string;
  password: string;
  wsServer: string;
  realm: string;
  extension: string;
}

type SipStatus =
  | "idle"
  | "configuring"
  | "connecting"
  | "registered"
  | "unregistered"
  | "error"
  | "no_account";

interface SipState {
  status: SipStatus;
  errorMsg: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ua: any;
  extension: string | null;
  calls: Record<string, Call>;
  selectedCallId: string | null;
  init: (opts: {
    /** config direct SAU URL de unde se ia (GET, JSON SipConfig; 404 = utilizatorul n-are extensie) */
    config?: SipConfig;
    configUrl?: string;
    stunUrl?: string;
    onIncoming: (call: Call) => void;
  }) => Promise<void>;
  teardown: () => void;
  answer: (id: string) => void;
  hangup: (id: string) => void;
  toggleHold: (id: string) => void;
  toggleMute: (id: string) => void;
  sendDtmf: (id: string, tone: string) => void;
  transfer: (id: string, target: string) => boolean;
  makeCall: (destination: string) => void;
  select: (id: string | null) => void;
  patchCall: (id: string, patch: Partial<Call>) => void;
}

// STUN self-hosted Voxbee: cu STUN-ul Google, din unele rețele strângerea ICE rămânea
// agățată → apel mut. Se poate schimba din init({ stunUrl }).
export const DEFAULT_STUN = "stun:taxi.voxbee.ro:3478";

const MEDIA = {
  mediaConstraints: { audio: true, video: false },
  rtcOfferConstraints: { offerToReceiveAudio: true, offerToReceiveVideo: false },
  pcConfig: { iceServers: [{ urls: DEFAULT_STUN }] },
};

const remoteAudio = () => {
  let el = document.getElementById("sip-remote-audio") as HTMLAudioElement | null;
  if (!el) {
    el = document.createElement("audio");
    el.id = "sip-remote-audio";
    el.autoplay = true;
    document.body.appendChild(el);
  }
  return el;
};

/** Stream-ul remote curent (pentru vizualizarea nivelului audio) */
export function getRemoteStream(): MediaStream | null {
  const el = document.getElementById("sip-remote-audio") as HTMLAudioElement | null;
  return (el?.srcObject as MediaStream) ?? null;
}

/** Leagă <audio>-ul unic de fluxul remote al apelului dat (la answer / unhold / după închiderea altuia). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function attachAudio(session: any) {
  const pc = session?.connection as RTCPeerConnection | undefined;
  if (!pc) return;
  const stream = new MediaStream();
  pc.getReceivers().forEach((r) => r.track && stream.addTrack(r.track));
  remoteAudio().srcObject = stream;
}

// Generația curentă a lui init/teardown: un init rămas în `await fetch` după un teardown (React StrictMode,
// remount rapid) nu mai pornește un al doilea UA.
let generation = 0;
let initializing = false;

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

function extractNumber(uri: string): string {
  const m = uri.match(/sip:([^@;]+)/);
  return m ? m[1] : uri;
}

export const useSip = create<SipState>((set, get) => ({
  status: "idle",
  errorMsg: null,
  ua: null,
  extension: null,
  calls: {},
  selectedCallId: null,

  init: async ({ config, configUrl, stunUrl, onIncoming }) => {
    if (get().ua || initializing) return;
    initializing = true;
    const gen = ++generation;
    set({ status: "configuring", errorMsg: null });
    MEDIA.pcConfig = { iceServers: [{ urls: stunUrl ?? DEFAULT_STUN }] };

    let cfg: SipConfig;
    if (config) {
      cfg = config;
    } else {
      try {
        const res = await fetch(configUrl ?? "/api/me/sip", { cache: "no-store" });
        if (res.status === 404) {
          initializing = false;
          if (gen === generation) set({ status: "no_account" });
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        cfg = await res.json();
      } catch {
        initializing = false;
        if (gen === generation) set({ status: "error", errorMsg: "Nu am putut încărca configurația SIP" });
        return;
      }
    }
    initializing = false;
    if (gen !== generation) return; // teardown a rulat între timp

    try {
      const socket = new JsSIP.WebSocketInterface(cfg.wsServer);
      const ua = new JsSIP.UA({
        sockets: [socket],
        uri: cfg.uri,
        password: cfg.password,
        authorization_user: cfg.username,
        register: true,
        realm: cfg.realm ?? undefined,
        // reconectare automată a WS-ului cu backoff (JsSIP built-in)
        connection_recovery_min_interval: 2,
        connection_recovery_max_interval: 30,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);

      ua.on("connecting", () => set({ status: "connecting" }));
      ua.on("registered", () => set({ status: "registered", errorMsg: null }));
      ua.on("unregistered", () => set({ status: "unregistered" }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ua.on("registrationFailed", (e: any) =>
        set({ status: "error", errorMsg: `Înregistrare eșuată: ${e.cause ?? ""}` }),
      );
      ua.on("disconnected", () => {
        // JsSIP reîncearcă singur conexiunea (connection_recovery_*)
        if (get().ua) set({ status: "connecting" });
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ua.on("newRTCSession", (data: any) => {
        const session = data.session;
        const direction = session.direction as "incoming" | "outgoing";
        const callId = makeId();
        const remoteUri = session.remote_identity?.uri?.toString?.() ?? "";
        const call: Call = {
          id: callId,
          session,
          direction,
          remoteNumber: extractNumber(remoteUri),
          displayName: session.remote_identity?.display_name || undefined,
          state: direction === "incoming" ? "ringing" : "progress",
          muted: false,
          createdAt: Date.now(),
          sipCallId: session.request?.call_id,
        };

        set((s) => ({
          calls: { ...s.calls, [callId]: call },
          selectedCallId:
            direction === "outgoing" ? callId : (s.selectedCallId ?? callId),
        }));

        session.on("progress", () => {
          if (direction === "incoming") return;
          get().patchCall(callId, { state: "progress" });
        });
        session.on("accepted", () =>
          get().patchCall(callId, { state: "answered", answeredAt: Date.now() }),
        );
        session.on("confirmed", () => {
          attachAudio(session);
          const pc = session.connection as RTCPeerConnection | undefined;
          pc?.addEventListener("track", () => {
            if (get().calls[callId]?.state === "answered") attachAudio(session);
          });
        });
        const onFinish = () => {
          set((s) => {
            const rest = { ...s.calls };
            delete rest[callId];
            return {
              calls: rest,
              selectedCallId:
                s.selectedCallId === callId
                  ? (Object.keys(rest)[0] ?? null)
                  : s.selectedCallId,
            };
          });
          const active = Object.values(get().calls).find((c) => c.state === "answered");
          if (active) attachAudio(active.session);
          else remoteAudio().srcObject = null;
        };
        session.on("ended", onFinish);
        session.on("failed", onFinish);

        if (direction === "incoming") onIncoming(call);
      });

      ua.start();
      // nu rămâne pe "configuring" — conexiunea WS e în curs
      set({ ua, extension: cfg.extension, status: "connecting" });
    } catch (e: unknown) {
      set({ status: "error", errorMsg: e instanceof Error ? e.message : String(e) });
    }
  },

  teardown: () => {
    generation++;
    initializing = false;
    const ua = get().ua;
    set({ ua: null, status: "idle", calls: {}, selectedCallId: null, extension: null });
    if (ua) {
      try {
        ua.stop();
      } catch {}
    }
  },

  answer: (id) => {
    const state = get();
    const c = state.calls[id];
    if (!c) return;
    set({ selectedCallId: id });
    for (const other of Object.values(state.calls)) {
      if (other.id !== id && other.state === "answered") {
        try {
          other.session.hold();
          get().patchCall(other.id, { state: "held" });
        } catch (e) {
          console.error("auto-hold", e);
        }
      }
    }
    try {
      c.session.answer(MEDIA);
    } catch (e) {
      console.error("answer", e);
    }
  },

  hangup: (id) => {
    const c = get().calls[id];
    if (!c) return;
    try {
      c.session.terminate();
    } catch (e) {
      console.error("hangup", e);
    }
  },

  toggleHold: (id) => {
    const state = get();
    const c = state.calls[id];
    if (!c) return;
    try {
      if (c.state === "held") {
        for (const other of Object.values(state.calls)) {
          if (other.id !== id && other.state === "answered") {
            try {
              other.session.hold();
              get().patchCall(other.id, { state: "held" });
            } catch (e) {
              console.error("auto-hold", e);
            }
          }
        }
        c.session.unhold();
        get().patchCall(id, { state: "answered" });
        attachAudio(c.session);
      } else {
        c.session.hold();
        get().patchCall(id, { state: "held" });
      }
    } catch (e) {
      console.error("hold", e);
    }
  },

  toggleMute: (id) => {
    const c = get().calls[id];
    if (!c) return;
    try {
      if (c.muted) {
        c.session.unmute({ audio: true });
        get().patchCall(id, { muted: false });
      } else {
        c.session.mute({ audio: true });
        get().patchCall(id, { muted: true });
      }
    } catch (e) {
      console.error("mute", e);
    }
  },

  sendDtmf: (id, tone) => {
    const c = get().calls[id];
    if (!c || c.state !== "answered") return;
    try {
      c.session.sendDTMF(tone);
    } catch (e) {
      console.error("dtmf", e);
    }
  },

  // Transfer orb (REFER). Țintă = extensie sau număr; JsSIP completează domeniul
  // din contul înregistrat. La eșec apelul rămâne neatins.
  transfer: (id, target) => {
    const c = get().calls[id];
    if (!c || (c.state !== "answered" && c.state !== "held")) return false;
    const fail = () => {
      set({ errorMsg: "Transferul a eșuat" });
      setTimeout(
        () => set((s) => (s.errorMsg === "Transferul a eșuat" ? { errorMsg: null } : s)),
        6000,
      );
    };
    try {
      c.session.refer(target, {
        eventHandlers: {
          requestFailed: fail,
          failed: fail,
          // 202 Accepted vine garantat înaintea BYE-ului; `accepted` (NOTIFY 200)
          // poate pierde cursa cu el
        },
      });
      return true;
    } catch (e) {
      console.error("transfer", e);
      fail();
      return false;
    }
  },

  makeCall: (destination) => {
    const state = get();
    if (!state.ua) return;
    for (const other of Object.values(state.calls)) {
      if (other.state === "answered") {
        try {
          other.session.hold();
          get().patchCall(other.id, { state: "held" });
        } catch (e) {
          console.error("auto-hold", e);
        }
      }
    }
    const cleaned = destination.replace(/[\s()-]/g, "");
    const target = cleaned.includes("@") ? cleaned : `sip:${cleaned}`;
    try {
      state.ua.call(target, MEDIA);
    } catch (e) {
      console.error("makeCall", e);
    }
  },

  select: (id) => set({ selectedCallId: id }),

  patchCall: (id, patch) =>
    set((s) =>
      s.calls[id] ? { calls: { ...s.calls, [id]: { ...s.calls[id], ...patch } } } : s,
    ),
}));

// hook de debug din consolă — doar în development (expune UA-ul, deci și credențialele)
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as Record<string, unknown>).__sip = useSip;
}
