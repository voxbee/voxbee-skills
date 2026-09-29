---
name: voxbee-3cx-connect
description: Conectare la centrala 3CX găzduită de Voxbee prin 3CX XAPI (v20) — autentificare, inventar (numere, reguli de intrare, cozi, grupuri) și snapshot pentru rollback. Folosește-l primul, înaintea skill-urilor voxbee-3cx-*, sau când utilizatorul nu are încă acces API (îi scrie emailul de cerere).
---

# Voxbee 3CX — conectare la XAPI

Acest skill e pentru clienții cu **centrală 3CX** de la Voxbee (Cloud PBX Lite / Pro / Max,
[voxbee.ro/3cx](https://voxbee.ro/3cx)). Dacă centrala e **Voxbee PBX** (FusionPBX) → `voxbee-pbx-connect`.

> Status: **beta**. Fluxul AI pe 3CX e în validare la Voxbee. Rulează întâi pe un număr de test și raportează
> orice diferență la office@voxbee.ro.

## Ce ai la livrare

- un **utilizator owner** (administratorul grupului tău) pe o extensie `20xxx`, cu login în 3CX Web Client
  (`https://<server>.3cx.ro:<port>/webclient/`) — din emailul de bun venit Cloud PBX;
- **toate numerele (DID) sună pe extensia owner**; cozile, grupurile de apel și celelalte extensii le creezi tu în 3CX;
- trunk-ul Voxbee (administrat de Voxbee — nu-l modifica).

## Ce îți trebuie

| Variabilă | Ce e |
|---|---|
| `TCX_URL` | adresa centralei 3CX, ex. `https://<server>.3cx.ro:<port>` (cea din browser, fără `/#/...`) |
| `TCX_USER` | extensia de API (admin pe grupul tău) |
| `TCX_PASS` | parola de acces a acelei extensii |

Accesul API **se cere pe email** — Voxbee îți creează o extensie separată, doar pentru API, cu drepturi pe
grupul tău (nu folosi contul tău de administrator de zi cu zi):

```
Către: office@voxbee.ro
Subiect: Cerere acces API — 3CX <firma>

Bună ziua,

Vă rog acces API (XAPI) pentru centrala 3CX a firmei <firma> (CUI <CUI>), pentru un agent AI ElevenLabs
configurat din Claude Code (recepție virtuală, în afara programului / când nu răspunde recepția).
Am nevoie și de un număr (DID) pentru agentul AI.

Mulțumesc,
<nume>, <telefon>
```

Credențialele stau în `.env` (niciodată în git sau pe chat).

## Pas 1 — token

```bash
TOKEN=$(curl -sS -X POST "$TCX_URL/webclient/api/Login/GetAccessToken" -H "Content-Type: application/json" \
  -d "{\"SecurityCode\":\"\",\"Username\":\"$TCX_USER\",\"Password\":\"$TCX_PASS\"}" | jq -r '.Token.access_token')
[ -n "$TOKEN" ] && [ "$TOKEN" != null ] && echo "OK" || echo "autentificare eșuată"
X=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")
```

Token-ul expiră după ~60 de minute; la `401` îl ceri din nou (o singură dată).

## Pas 2 — inventar

```bash
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/DidNumbers?\$expand=RoutingRule" | jq
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/Queues?\$select=Id,Number,Name,ForwardNoAnswer,MasterTimeout" | jq '.value'
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/RingGroups?\$select=Id,Number,Name,ForwardNoAnswer" | jq '.value'
```

Prezintă un tabel: număr (DID) → regula de intrare (`Id`, `RuleName`) → `OfficeHoursDestination`,
`OutOfOfficeHoursDestination`, `HolidaysDestination` (fiecare are `To`: `Queue`/`RingGroup`/`Extension`/`IVR`/
`External`/`VoiceMail`…, plus `Number` sau `External`) și programul (`Hours.Type`: `OfficeHours`, `SpecificHours`…).

Dacă forma răspunsului diferă (versiune 3CX), afișează JSON-ul brut și adaptează — nu ghici câmpuri.

## Pas 3 — snapshot (obligatoriu înainte de orice modificare)

```bash
mkdir -p .voxbee && ts=$(date +%Y%m%d-%H%M%S)
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/DidNumbers?\$expand=RoutingRule" > .voxbee/3cx-dids-$ts.json
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/Queues"     > .voxbee/3cx-queues-$ts.json
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/RingGroups" > .voxbee/3cx-ringgroups-$ts.json
```

`voxbee-3cx-ai-mode` citește de aici pentru rollback.

## Ce nu faci niciodată pe 3CX

- **nu** modifici trunk-urile (`/Trunks`) — un `PATCH` cu `RoutingRules` înlocuiește TOATE regulile de intrare,
  iar ștergerea unui trunk șterge și rutele; trunk-ul Voxbee e administrat de Voxbee;
- **nu** creezi trunk-uri noi spre alți furnizori;
- **nu** redirecționezi spre numere internaționale sau cu tarif special.

## După

- `voxbee-3cx-ai-mode` — agentul AI în afara programului / primul / la overflow, cu rollback
- `voxbee-3cx-calls` — istoric apeluri, înregistrări, transcrieri
