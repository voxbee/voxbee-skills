---
name: voxbee-3cx-ai-mode
description: Pune agentul AI ElevenLabs pe centrala 3CX găzduită de Voxbee — în afara programului, primul (tot timpul) sau când recepția nu răspunde (overflow), plus rollback. Redirecționează spre numărul agentului AI prin reguli de intrare și cozi (PATCH, cu snapshot și confirmare). Folosește după voxbee-3cx-connect.
---

# Voxbee 3CX — cine răspunde: recepția sau agentul AI

> Status: **beta** — flux în validare la Voxbee; testează pe un număr de test înainte de numerele reale.

## Cum funcționează pe 3CX

3CX nu are o destinație „agent AI”. Agentul ElevenLabs primește **un număr Voxbee al lui** (`AI_NUMBER`), iar
3CX redirecționează apelul spre acel număr (`To: "External"`) pe trunk-ul Voxbee. Pentru transfer înapoi la
om, agentul sună **numărul recepției** (un DID care intră în coada recepției).

```
apel → 3CX (regula de intrare / coada) ─External→ AI_NUMBER → ElevenLabs
                                                      └─ transfer ─→ RECEPTION_NUMBER → coada 3CX
```

Cost: redirecționarea folosește 2 canale și minute ieșite pe trunk-ul Voxbee cât vorbește agentul.

**Caller ID:** la redirecționare, agentul **nu** vede numărul apelantului (vede numărul firmei). Deci:
- în prompt, agentul trebuie să **ceară numărul de telefon** al apelantului („La ce număr vă putem suna înapoi?”)
  și să-l repete pentru confirmare;
- în ElevenLabs, `metadata.phone_call.external_number` nu e pacientul — numărul lui e doar în datele colectate.
Pe Voxbee PBX (FusionPBX) problema nu există: acolo agentul primește numărul real al apelantului.
Pentru transfer fără minute în plus (SIP REFER în centrală) → centrala **Voxbee PBX** (`voxbee-pbx-*`).

## Premise

1. `voxbee-3cx-connect` făcut: token, inventar, **snapshot** în `.voxbee/`.
2. **Numărul agentului (`AI_NUMBER`) vine dintr-un pachet SIP Trunk separat** (ex. SIP Trunk Lite din portal):
   pachetele Cloud PBX nu pot fi trecute pe ElevenLabs, iar numerele lor aparțin centralei. Pe acel SIP Trunk:
   portal → Conexiune SIP → **Schimbă vendor → AI Voice — ElevenLabs**, apoi `voxbee-elevenlabs-setup` cu
   credențialele lui (inclusiv `outbound_trunk_config`, ca agentul să poată transfera).
3. **Destinația recepției**: la livrare toate numerele sună pe extensia owner. Pentru recepție cu mai mulți oameni,
   creează în 3CX o coadă sau un grup de apel și mută regulile pe el (din 3CX sau cu PATCH ca mai jos, `To: "Queue"`).
4. Transferul agentului: în `voxbee-elevenlabs-create-agent`, adaugă `transfer_to_number` cu
   `{"transfer_destination": {"type": "phone", "phone_number": "<RECEPTION_NUMBER>"}, "transfer_type": "conference",
   "condition": "Apelantul cere un om și suntem în program."}`.
5. Prompt-ul agentului cere și confirmă numărul de telefon al apelantului (vezi Caller ID mai sus); în
   ElevenLabs → agent → Analysis → Data collection, adaugă câmpul `telefon`.
6. Test: suni direct pe `AI_NUMBER` de pe mobil → răspunde agentul → „vreau un om” → sună recepția.

`AI_NUMBER` se importă în ElevenLabs exact ca DID alocat, în forma `+40xxxxxxxxx` (regula de caller ID a SBC-ului
Voxbee pentru ElevenLabs). În 3CX, destinația `External` se scrie cum le formează centrala spre trunk (ex. `0300000000` — ia forma din
regulile de ieșire existente / din snapshot).

## Regula de siguranță

- Doar `PATCH /InboundRules({Id})` și `PATCH /Queues({Id})` / `PATCH /RingGroups({Id})`. **Niciodată** `/Trunks`.
- Trimite doar câmpurile schimbate. Arată **înainte → după** și cere „da”.
- După PATCH, `GET` din nou și confirmă.

```bash
X=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")
AI='{"To":"External","External":"'"$AI_NUMBER"'"}'
```

## Scenariul A — AI în afara programului

Doar destinațiile de „în afara programului” și „sărbători”; cea de program rămâne recepția.

```bash
curl -sS -X PATCH "${X[@]}" "$TCX_URL/xapi/v1/InboundRules($RULE_ID)" -d "{
  \"AlterDestinationDuringOutOfOfficeHours\": true,
  \"AlterDestinationDuringHolidays\": true,
  \"OutOfOfficeHoursDestination\": $AI,
  \"HolidaysDestination\": $AI
}" -w "%{http_code}\n"
```

Programul: dacă regula folosește programul firmei (`Hours.Type: "OfficeHours"`), se ia din setările 3CX ale
grupului. Program propriu pe regulă:
`"Hours": {"Type": "SpecificHours", "IgnoreHolidays": false, "Periods": [{"DayOfWeek": "Monday", "Start": "09:00:00", "Stop": "19:00:00"}, …]}`.

Repetă pentru fiecare regulă (număr) cerută de utilizator.

## Scenariul B — AI primul, tot timpul

```bash
curl -sS -X PATCH "${X[@]}" "$TCX_URL/xapi/v1/InboundRules($RULE_ID)" -d "{
  \"OfficeHoursDestination\": $AI, \"OutOfOfficeHoursDestination\": $AI, \"HolidaysDestination\": $AI
}" -w "%{http_code}\n"
```

**Buclă:** `RECEPTION_NUMBER` NU are voie să fie un număr pe care l-ai trimis la AI în scenariul B — altfel
transferul se întoarce la agent. Îți trebuie un al doilea număr pe centrală, care intră direct în recepție
(Cloud PBX Lite are un singur număr — Pro are 2, Max 3; numere suplimentare se cer la Voxbee).

## Scenariul C — overflow: recepția nu răspunde → AI

```bash
curl -sS -X PATCH "${X[@]}" "$TCX_URL/xapi/v1/Queues($QUEUE_ID)" -d "{
  \"MasterTimeout\": 45,
  \"ForwardNoAnswer\": $AI
}" -w "%{http_code}\n"
```

`MasterTimeout` = secunde în coadă până la redirecționare. Pentru ring group: `PATCH /RingGroups({Id})` cu
`ForwardNoAnswer`. Buclă: transferul agentului spre aceeași coadă → un apel neprins ajunge iar la AI (acceptabil,
dar spune-i utilizatorului).

## Scenariul D — rollback

Din snapshot-ul din `.voxbee/`, pune înapoi exact valorile vechi:

```bash
SNAP=.voxbee/3cx-dids-<timestamp>.json
jq --argjson id "$RULE_ID" '[.value[] | .RoutingRule | select(.Id == $id)][0]
  | {OfficeHoursDestination, OutOfOfficeHoursDestination, HolidaysDestination,
     AlterDestinationDuringOutOfOfficeHours, AlterDestinationDuringHolidays, Hours}' "$SNAP" > .voxbee/restore-$RULE_ID.json
curl -sS -X PATCH "${X[@]}" "$TCX_URL/xapi/v1/InboundRules($RULE_ID)" -d @.voxbee/restore-$RULE_ID.json -w "%{http_code}\n"
```

La cozi: `MasterTimeout` și `ForwardNoAnswer` din `.voxbee/3cx-queues-<timestamp>.json`.
Dacă structura din snapshot diferă (ex. regula nu e sub `RoutingRule`), arată JSON-ul și construiește body-ul manual,
cu confirmare.

## Verificare

`voxbee-3cx-connect` pasul 2 (inventarul) + apel de test pe numărul public în intervalul potrivit.
