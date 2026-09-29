---
name: voxbee-pbx-reception
description: Construiește recepția pe centrala Voxbee PBX (FusionPBX) — coada recepției (sună mai mulți oameni odată) și programul de lucru (time condition), cu mesaj de „închis” — prin API. Pas obligatoriu înainte de agentul AI (voxbee-pbx-ai-mode), fiindcă la livrare fiecare număr sună direct pe extensia lui. Folosește când utilizatorul vrea „să sune toată recepția”, „program de lucru”, „mesaj în afara programului”.
---

# Voxbee PBX — recepție: coadă + program de lucru

## Ce ai la livrare

Centrala Voxbee PBX vine cu:
- **10 extensii**: `100` (utilizatorul `admin`, administratorul) și `101`–`109` (`user101`…`user109`), cu parolele din
  emailul de bun venit;
- **fiecare număr (DID) sună direct pe extensia lui**, în ordine: primul număr → `100`, al doilea → `101` …
  (numerele peste 10 → `100`);
- **fără coadă, fără program de lucru**, înregistrarea apelurilor oprită.

Ca să poți pune recepția și, apoi, agentul AI, construiești două lucruri (cu cheia API — `voxbee-pbx-connect`):

```
număr ─→ program 6600 ─┬─ în program ──→ coada 6000 „Recepție” (sună extensiile alese)
                       └─ în rest ─────→ mesaj „închis” / agent AI (mai târziu)
```

Numerele nu le poți muta tu pe program: la final trimiți un email și Voxbee le leagă.

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
H=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY" -H "Content-Type: application/json")
```

Fiecare comandă Bash pornește într-un shell nou: redefinește variabilele în fiecare bloc.
Întreabă utilizatorul: ce extensii sunt la recepție, programul exact, ce aude apelantul în afara programului.

## Pas 1 — agenții recepției

Un agent de coadă per extensie de recepție (ex. `101`, `102`, `103`):

```bash
for ext in 101 102 103; do
  curl -sS -X POST "${H[@]}" "$API?p=/v1/domains/$D/call_centers/agents" \
    -d "{\"name\": \"receptie-$ext\", \"extension\": \"$ext\", \"call_timeout\": 25}" \
    | jq -c '{call_center_agent_uuid, agent_name, agent_contact}'
done
```

Reține fiecare `call_center_agent_uuid`.

## Pas 2 — coada „Recepție”

```bash
curl -sS -X POST "${H[@]}" "$API?p=/v1/domains/$D/call_centers" -d '{
  "extension": "6000",
  "name": "Receptie",
  "strategy": "ring-all",
  "max_wait_time": 0,
  "tiers": [{"agent_uuid": "<uuid 101>"}, {"agent_uuid": "<uuid 102>"}, {"agent_uuid": "<uuid 103>"}]
}' | jq -c '{call_center_queue_uuid, queue_extension, queue_strategy}'
```

- `ring-all` = sună toate telefoanele recepției odată (potrivit pentru clinici/birouri);
- `max_wait_time: 0` = apelantul așteaptă până răspunde cineva; overflow spre AI se pune mai târziu (`voxbee-pbx-ai-mode`, scenariul C);
- opțional `greeting` = anunț la intrare (fișier încărcat la pasul 3), ex. „Bună ziua, ați sunat la …, convorbirea este înregistrată”.

Test: de pe o extensie formezi `6000` → trebuie să sune toate extensiile recepției.

## Pas 3 (opțional) — mesajul de „închis”

Fișier WAV mono 8 kHz, încărcat în centrală:

```bash
curl -sS -X POST "${H[@]}" "$API?p=/v1/domains/$D/recordings" \
  -d "{\"filename\": \"inchis.wav\", \"content_base64\": \"$(base64 < inchis.wav | tr -d '\n')\"}" | jq -c .
```

Conversie din orice format: `ffmpeg -i mesaj.mp3 -ac 1 -ar 8000 inchis.wav`.

## Pas 4 — programul de lucru

```bash
curl -sS -X POST "${H[@]}" "$API?p=/v1/domains/$D/time_conditions" -d '{
  "name": "Program",
  "feature_code": "6600",
  "slots": [
    {"when": {"wday": "2-6", "time-of-day": "09:00-19:00"}, "then": {"transfer": "6000"}},
    {"when": {"wday": "7",   "time-of-day": "09:00-14:00"}, "then": {"transfer": "6000"}}
  ],
  "else": {"sound": "inchis.wav"}
}' | jq -c '{dialplan_uuid, feature_code, slots, else}'
```

- `wday`: 1 = duminică, 2 = luni … 7 = sâmbătă (deci `2-6` = L–V);
- `time-of-day` `HH:MM-HH:MM`; alternativ `hour` `9-18` = 09:00–18:59;
- fără mesaj: `"else": {"hangup": true}` — nerecomandat, apelantul aude doar că se închide;
- sărbători: slot suplimentar cu `date-time` (ex. `"2026-12-25 00:00:00~2026-12-26 23:59:59"`) și `then` = mesaj.

Reține `dialplan_uuid` (îl folosește `voxbee-pbx-ai-mode`). Test: de pe o extensie formezi `6600`.

## Pas 5 — cere legarea numerelor de program

```
Către: office@voxbee.ro
Subiect: Rutare numere pe programul de lucru — <domeniul centralei>

Bună ziua,
Vă rog să rutați numerele <lista DID sau „toate”> ale centralei <domeniul centralei> către programul 6600
(time condition „Program”), cu înregistrarea apelurilor <pornită / oprită>.
Mulțumesc, <nume>
```

Până răspunde Voxbee, numerele sună în continuare pe extensiile lor. După rutare: `voxbee-pbx-status` ca să verifici
harta, apoi `voxbee-pbx-ai-receptionist` + `voxbee-pbx-ai-mode` pentru agentul AI.

## Erori

| Mesaj | Cauză |
|---|---|
| `409` la time condition | există deja un program pe `6600` — vezi `GET …/time_conditions` și folosește-l, sau alt `feature_code` |
| `409` la agent | extensia e deja agent în centrală — refolosește-l (`GET …/call_centers/agents`) |
| `400 … only transfer … hangup or playback` | ai încercat o acțiune nepermisă cheii tale |
