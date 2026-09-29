---
name: voxbee-pbx-status
description: Starea centralei Voxbee PBX (FusionPBX), doar citire — unde duce fiecare număr, ce face programul acum (recepție sau agent AI), cine e în coadă/online și ultimele apeluri. Folosește când utilizatorul întreabă „unde merg apelurile”, „cine răspunde acum”, „de ce nu sună”, sau înainte/după o comutare cu voxbee-pbx-ai-mode.
---

# Voxbee PBX — status (read-only)

Nu modifică nimic. Cere `VOXBEE_PBX_URL`, `VOXBEE_PBX_API_KEY`, `VOXBEE_PBX_DOMAIN` (dacă lipsesc →
`voxbee-pbx-connect`).

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
H=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY")
```

## 1. Harta apelurilor: număr → program → destinație

```bash
# rutele de intrare (DID); detaliile arată ținta (acțiunea transfer)
for dp in $(curl -sS "${H[@]}" "$API?p=/v1/domains/$D/dialplans" \
            | jq -r '.dialplans[] | select(.dialplan_context=="public") | .dialplan_uuid'); do
  curl -sS "${H[@]}" "$API?p=/v1/domains/$D/dialplans/$dp" \
    | jq -c '{did: .dialplan.dialplan_number // .dialplan_number,
              to: ([.details[]? | select(.dialplan_detail_type=="transfer") | .dialplan_detail_data][0])}'
done
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/time_conditions" | jq '.time_conditions[] | {feature_code, name, enabled, slots, else}'
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/extensions" | jq '.extensions[] | select(.dial_string != null and .dial_string != "") | {extension, dial_string}'
```

Dacă forma JSON a detaliilor diferă, afișează răspunsul brut și caută acțiunea `transfer` (`"<număr> XML <domeniu>"`).

Construiește pentru utilizator un tabel ca:

| Număr | Intră în | În program (L–V 9–19) | În afara programului |
|---|---|---|---|
| 03xx xxx xxx | program `6600` | coada `6000` (recepția) | extensia `2000` = **agent AI** |

La livrare (fără modificări) fiecare număr are ca țintă direct extensia lui (`100`, `101`, …) — nu există program.

Regula de citire:
- ținta unei rute de intrare = feature code-ul unui time condition (ex. `6600`) sau direct o coadă/extensie;
- în time condition, `slots[].when` = intervalele (`wday` 1=duminică … 7=sâmbătă, deci `2-6` = L–V; `hour` `9-19` =
  09:00–19:59), `then` = unde merge în interval, `else` = în rest;
- o extensie cu `dial_string` spre `sip.rtc…elevenlabs.io` e un agent AI.

Dacă un număr duce **direct** la coadă/extensie (nu la un program) → pentru comutare AI îi trebuie întâi
`voxbee-pbx-reception` (coadă + program), apoi emailul de rutare de acolo (rutele nu se pot modifica din cheia lui).

## 2. Acum, live

```bash
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/call_centers/live" | jq
```

Arată: câți apelanți așteaptă în fiecare coadă, ce agenți sunt disponibili (`Available`/`Waiting`) sau în apel.
Coadă cu 0 agenți disponibili în program = apelurile stau pe muzică până la `max_wait_time` și apoi merg pe
`timeout_action` (dacă e setat).

## 3. Ultimele apeluri

```bash
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/cdrs&limit=20&leg=a" \
  | jq '.cdrs[] | {start_stamp, direction, caller_id_number, destination_number, duration, hangup_cause, missed_call, has_transcript}'
```

Filtre utile: `start`/`end` (epoch sau `2026-10-01`), `direction=inbound|outbound|local`, `missed=1`,
`caller=<nr>`, `destination=<nr>`, `queue=<queue_uuid>`. Pentru transcrieri → `voxbee-pbx-calls`.

## Diagnostic rapid

| Simptom | Unde te uiți |
|---|---|
| „Nu sună nimeni” | live: agenți `Logged Out`/0 disponibili; extensiile nu sunt înregistrate pe telefoane |
| „Răspunde robotul și în program” | time condition: `slots[].then` = extensia AI, sau `enabled:false` |
| „Robotul nu răspunde” | extensia AI: `dial_string` corect? numărul e importat în ElevenLabs și asignat unui agent? (`voxbee-elevenlabs-list`) |
| „Nu mai răspunde nimic noaptea” | `else` lipsă → apelul se închide; pune un mesaj sau agentul AI |
