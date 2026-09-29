---
name: voxbee-pbx-ai-mode
description: Comută cine răspunde la telefon pe centrala Voxbee PBX (FusionPBX) — agentul AI în afara programului, agentul AI primul (tot timpul), agentul AI când recepția nu răspunde (overflow), sau rollback la recepție. Modifică doar programul (time condition) și coada, cu confirmare și cu salvare a stării de dinainte. Folosește după voxbee-pbx-ai-receptionist.
---

# Voxbee PBX — cine răspunde: recepția sau agentul AI

Premise:
- extensia AI există și testul din `voxbee-pbx-ai-receptionist` (pasul 4) a trecut;
- numerele (DID) intră într-un **program** (time condition, ex. `6600`) — verifică cu `voxbee-pbx-status`.
  La livrare numerele sună direct pe extensii: întâi `voxbee-pbx-reception` (coadă + program + emailul de rutare).

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
H=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY" -H "Content-Type: application/json")
```

Variabile: `TC` = `dialplan_uuid` al programului, `AI_EXT` (ex. `2000`), `RECEPTION` = coada (ex. `6000`).
Fiecare comandă Bash pornește într-un shell nou: redefinește `API`, `D`, `H` (și `TC`, `AI_EXT`) în fiecare bloc.
Cel mai recent snapshot: `SNAP=$(ls -t .voxbee/tc-$TC-*.json | head -1)`.

## Regula de siguranță (obligatoriu)

1. **Snapshot** înainte de orice schimbare:
   ```bash
   mkdir -p .voxbee && ts=$(date +%Y%m%d-%H%M%S)
   curl -sS "${H[@]}" "$API?p=/v1/domains/$D/time_conditions/$TC" > .voxbee/tc-$TC-$ts.json
   curl -sS "${H[@]}" "$API?p=/v1/domains/$D/call_centers"         > .voxbee/queues-$ts.json
   ```
2. Arată **înainte → după** în cuvinte („În afara programului: închide → agentul AI 2000”) și cere „da”.
3. După PATCH: `GET` din nou și confirmă că starea e cea cerută (răspunsul PATCH o conține deja).

Ce NU face skill-ul: nu modifică rutele de intrare, nu șterge programul (dacă numere duc la el, API-ul răspunde 409),
nu schimbă `feature_code`.

## Scenariul A — agentul AI în afara programului (cel mai folosit)

În program răspunde recepția, în rest agentul AI.

```bash
curl -sS -X PATCH "${H[@]}" "$API?p=/v1/domains/$D/time_conditions/$TC" \
  -d "{\"else\": {\"transfer\": \"$AI_EXT\"}}" | jq '{fields, slots, else, sync}'
```

Sloturile (orele) rămân neatinse. Prompt-ul agentului trebuie să știe că noaptea nu transferă la recepție
(vezi promptul din `voxbee-pbx-ai-receptionist`).

## Scenariul B — agentul AI răspunde primul, tot timpul

Toate sloturile și `else` → AI. Agentul transferă la recepție prin REFER când e nevoie.
Construiește `slots` din snapshot, păstrând exact `when` și schimbând doar `then`.
Programele create din interfața FusionPBX pot avea mai multe acțiuni pe slot; PATCH-ul pe `slots` le reduce
la una — dacă snapshot-ul arată ceva neobișnuit (`then` gol sau alte aplicații decât transfer/hangup/lua),
oprește-te și propune scenariul A (atinge doar `else`), care e sigur pe orice program.

```bash
SNAP=$(ls -t .voxbee/tc-$TC-*.json | head -1)
SLOTS=$(jq --arg ai "$AI_EXT" '[.slots[] | {when, then: {transfer: $ai}}]' "$SNAP")
curl -sS -X PATCH "${H[@]}" "$API?p=/v1/domains/$D/time_conditions/$TC" \
  -d "{\"slots\": $SLOTS, \"else\": {\"transfer\": \"$AI_EXT\"}}" | jq '{slots, else}'
```

## Scenariul C — overflow: agentul AI când recepția nu răspunde

Programul rămâne cum e (în program → coada). Coada, după `max_wait_time` secunde fără răspuns, trimite la AI:

```bash
Q=<call_center_queue_uuid al cozii RECEPTION>   # din .voxbee/queues-$ts.json
curl -sS -X PATCH "${H[@]}" "$API?p=/v1/domains/$D/call_centers/$Q" \
  -d "{\"max_wait_time\": 45, \"max_wait_time_with_no_agent\": 10, \"timeout_action\": \"transfer:$AI_EXT XML <domain_name>\"}" | jq
```

- `max_wait_time` = cât așteaptă apelantul în coadă înainte să treacă la AI (30–60 s e rezonabil);
- `max_wait_time_with_no_agent` = dacă nu e nimeni logat în coadă, după câte secunde trece la AI;
- `timeout_action` acceptă cu cheia de tenant doar `transfer:<ext> [XML <domeniul tău>]`, `hangup:` sau `playback:<fișier>`.

**Buclă!** Dacă agentul transferă înapoi în **aceeași** coadă, un apel neprins ajunge iar la AI. E acceptabil
(pacientul nu rămâne fără răspuns), dar spune-i utilizatorului; alternativ, o coadă separată pentru apelurile
întoarse de AI, fără `timeout_action` spre AI.

A și C se pot combina: noaptea AI, ziua recepția cu overflow la AI.

## Scenariul D — rollback

Restaurează exact snapshot-ul (sloturile, `else`, coada):

```bash
SNAP=$(ls -t .voxbee/tc-$TC-*.json | tail -1)   # cel MAI VECHI = starea de dinainte de prima comutare
curl -sS -X PATCH "${H[@]}" "$API?p=/v1/domains/$D/time_conditions/$TC" -d "$(jq '{
  slots: [.slots[] | {when, then: ((.then // "hangup:") | capture("^(?<app>[^:]+):(?<data>.*)$")
          | if .app == "transfer" then {transfer: (.data | split(" ")[0])}
            elif .app == "hangup" then {hangup: .data}
            elif .app == "lua" and (.data | startswith("streamfile.lua ")) then {sound: (.data | ltrimstr("streamfile.lua "))}
            else {application: .app, data: .data} end)}],
  else: (if .else == null then null else (.else | capture("^(?<app>[^:]+):(?<data>.*)$")
          | if .app == "transfer" then {transfer: (.data | split(" ")[0])}
            elif .app == "hangup" then {hangup: .data}
            elif .app == "lua" and (.data | startswith("streamfile.lua ")) then {sound: (.data | ltrimstr("streamfile.lua "))}
            else {application: .app, data: .data} end) end)
}' $SNAP)" | jq '{slots, else}'
```

Coada (dacă ai făcut C): `PATCH …/call_centers/$Q` cu `max_wait_time`, `max_wait_time_with_no_agent` și
`timeout_action` din `.voxbee/queues-<timestamp>.json` (`queue_max_wait_time`, …, `queue_timeout_action`;
`""` dacă era gol).

Fără snapshot: rollback minim = `{"else": {"transfer": "<RECEPTION>"}}` sau mesajul de închis de dinainte —
întreabă utilizatorul ce era.

## Verificare după orice scenariu

`voxbee-pbx-status` (harta apelurilor) + un apel de test pe numărul public, în intervalul potrivit.
Schimbarea e activă imediat (centrala reîncarcă dialplanul).
