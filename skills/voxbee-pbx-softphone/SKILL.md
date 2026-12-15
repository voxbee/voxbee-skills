---
name: voxbee-pbx-softphone
description: Telefon în browser (WebRTC, JsSIP + STUN) pentru o extensie Voxbee PBX (FusionPBX) — fie pagina gata făcută softphone.html, fie integrat în aplicația web a clientului (React/Next.js, store useSip.ts). Include creare extensie prin API, apeluri primite/efectuate, hold, mute, DTMF și transfer (SIP REFER) la recepție. Folosește când utilizatorul vrea „telefon în browser”, „softphone”, „să sun din aplicația mea / din CRM”.
---

# Voxbee PBX — softphone în browser

Cod open-source (MIT), în `assets/`:

| Fișier | Ce e |
|---|---|
| `assets/softphone.html` | softphone complet într-un singur fișier (JsSIP din CDN). Îl deschizi și merge. |
| `assets/useSip.ts` | store React (zustand + JsSIP) pentru integrare în aplicația ta: apeluri multiple cu auto-hold, mute, DTMF, transfer REFER, reconectare. |

Codul a rulat în producție în fostul CRM Voxbee (produs închis în octombrie 2026) și se întreține aici.

## Ce îi trebuie

- centrala **Voxbee PBX** (FusionPBX) — [voxbee.ro/customer/cumpara](https://voxbee.ro/customer/cumpara)
- o **extensie** cu parolă (a unui om, nu extensia AI)
- rețeaua lui să permită **WSS pe portul 7443** spre centrală și UDP pentru media (RTP)
- pagina servită prin **HTTPS** sau `http://localhost` (browserul dă microfon doar în context securizat)

| Setare | Valoare |
|---|---|
| Domeniu SIP | domeniul centralei, ex. `firma.<server>.voxbee.ro` (același cu portalul) |
| WebSocket | `wss://<domeniu>:7443` |
| Utilizator / parolă | numărul extensiei / parola extensiei (**nu** parola de portal) |
| STUN | `stun:taxi.voxbee.ro:3478` (STUN Voxbee; cu cel de la Google, în unele rețele apelul pornea mut) |

## Pas 1 — extensia (opțional, prin API)

Dacă omul are deja extensie și parola ei → sari peste. Altfel, cu cheia API (`voxbee-pbx-connect`):

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
EXT_PW=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)
curl -sS -X POST -H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY" -H "Content-Type: application/json" \
  "$API?p=/v1/domains/$D/extensions" \
  -d "{\"extension\":\"1010\",\"password\":\"$EXT_PW\",\"effective_caller_id_name\":\"Receptie browser\",\"description\":\"softphone web\"}" | jq
```

Arată-i parola **o singură dată** și spune-i să o pună în managerul de parole. Nu o scrie în fișiere din repo.
Ca extensia să sune la recepție, adaug-o ca agent în coadă (`POST …/call_centers/agents` cu `extension`, apoi tier pe coadă).

## Pas 2a — pagina gata făcută

```bash
cp assets/softphone.html ./softphone.html
python3 -m http.server 8080   # apoi http://localhost:8080/softphone.html
```

Completezi domeniul, extensia, parola → **Conectează** → „înregistrat — 1010”. Parola nu se salvează (doar domeniul
și extensia, în sessionStorage). Pentru uz zilnic, pagina se pune pe un domeniu HTTPS al firmei.

## Pas 2b — integrat în aplicația web (React / Next.js)

```bash
npm i jssip zustand
cp assets/useSip.ts src/sip/useSip.ts
```

```tsx
"use client";
import { useEffect } from "react";
import { useSip } from "@/sip/useSip";

export function Phone() {
  const { status, calls, makeCall, answer, hangup, transfer, toggleHold, toggleMute, sendDtmf } = useSip();
  useEffect(() => {
    // configul vine de la backend-ul tău (sesiune autentificată) — NU pune parola în cod
    useSip.getState().init({ configUrl: "/api/me/sip", onIncoming: (c) => console.log("sună", c.remoteNumber) });
    return () => useSip.getState().teardown();
  }, []);
  // … UI: status, lista `calls`, butoane care cheamă acțiunile de mai sus
}
```

- În Next.js: montează componenta cu `dynamic(() => import(...), { ssr: false })` — JsSIP folosește `window` la import.
- Endpoint-ul `configUrl` întoarce `{ uri: "sip:1010@<domeniu>", username: "1010", password, wsServer: "wss://<domeniu>:7443", realm: "<domeniu>", extension: "1010" }`
  doar utilizatorului logat căruia îi aparține extensia; `404` = n-are extensie (status `no_account`).
- `transfer(id, "6000")` = transfer orb (REFER) — ex. la coada recepției; `makeCall("0722…")` pune automat în hold
  apelul curent.
- Store-ul pune fluxul audio într-un `<audio id="sip-remote-audio">` creat automat; `getRemoteStream()` îl expune
  pentru vizualizare nivel audio.

## Probleme

| Simptom | Cauză |
|---|---|
| „se conectează…” la nesfârșit | portul 7443 blocat din rețeaua lui, sau certificat invalid pe domeniu (deschide `https://<domeniu>:7443` în browser — trebuie să nu dea eroare de certificat) |
| `înregistrare eșuată: Authentication Error` | parola extensiei greșită (nu e parola de portal) |
| apel conectat dar nu se aude | STUN blocat / rețea strictă: verifică STUN-ul; microfonul refuzat în browser |
| nu primește apeluri | extensia nu e în coada/grupul care sună; tabul trebuie să fie deschis (browserul nu primește apeluri închis) |
| apelul pică la „Hold” | normal să audă muzica de așteptare a centralei; dacă pică, trimite ora exactă la office@voxbee.ro |
