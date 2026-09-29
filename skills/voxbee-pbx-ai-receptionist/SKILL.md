---
name: voxbee-pbx-ai-receptionist
description: Pune un agent AI ElevenLabs (recepționer virtual) pe centrala Voxbee PBX (FusionPBX) — agentul răspunde la telefon și transferă la recepție prin SIP REFER. Creează agentul cu prompt de clinică/birou, importă numărul în ElevenLabs și creează extensia virtuală cu dial_string. Folosește când utilizatorul vrea „robot care răspunde la telefon”, „recepție AI”, „agent vocal pe centrală”.
---

# Voxbee PBX — recepționer AI (ElevenLabs)

## Întâi: direct sau prin centrală?

Întreabă utilizatorul și explică-i diferența:

| | **Direct** (fără centrală) | **Prin centrală** (Voxbee PBX) |
|---|---|---|
| Traseu | număr Voxbee → ElevenLabs | număr → Voxbee PBX → agent AI → înapoi la recepție |
| Pentru cine | doar robotul răspunde, nu există recepție | clinici/birouri cu oameni la recepție |
| Transfer la om | spre un număr de telefon | direct în coada recepției (SIP REFER, fără minute în plus) |
| Program / rollback | nu | da — `voxbee-pbx-ai-mode` comută între recepție și AI |
| Înregistrări, CDR, transcrieri | doar în ElevenLabs | și în centrală |
| Skill-uri | `voxbee-elevenlabs-setup` (SIP trunk Voxbee) | acesta, apoi `voxbee-pbx-ai-mode` |

**Direct** → oprește-te aici și folosește `voxbee-elevenlabs-setup`.
**Prin centrală** → continuă. Are nevoie de centrala **Voxbee PBX** (FusionPBX) de pe
[voxbee.ro/customer/cumpara](https://voxbee.ro/customer/cumpara) și de cheia API (`voxbee-pbx-connect`).

## Inputs

- `ELEVENLABS_API_KEY` — vezi `MANUAL-UI-STEPS.md`
- `VOXBEE_PBX_URL`, `VOXBEE_PBX_API_KEY`, `VOXBEE_PBX_DOMAIN` (`voxbee-pbx-connect`); `domain_name` din `GET /v1/domains`
- **numărul agentului** `AI_NUMBER`: numărul principal al firmei, exact DID-ul alocat, în forma `+40xxxxxxxxx` (ex. `+40300000000`) —
  forma pe care SBC-ul Voxbee o acceptă în `From` pentru ElevenLabs, dacă agentul va suna vreodată în afară
- **extensia AI** `AI_EXT`: o extensie liberă, ex. `2000`
- **coada recepției** `RECEPTION`: ex. `6000` — aici transferă agentul. Nu există la livrare: o creezi cu
  `voxbee-pbx-reception`
- **IP-ul centralei** `PBX_IP`: îl primești în emailul Voxbee cu cheia (sau `dig +short <host din VOXBEE_PBX_URL>`)
- despre firmă: nume, program, servicii, adresă, ce are voie să promită agentul

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
PH=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY" -H "Content-Type: application/json")
EH=(-H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json")
```

## Pas 1 — agentul ElevenLabs, cu transfer la recepție

Propune promptul de mai jos și completează-l cu datele firmei; arată-i-l utilizatorului înainte să-l trimiți.

```text
Ești recepționerul virtual al <FIRMA> (<tip: clinică stomatologică / cabinet medical / birou>), <oraș>.
Program: <L–V 09:00–19:00, S 09:00–14:00>. Adresă: <adresa>.

Ce faci:
- afli pe scurt de ce sună pacientul și îi răspunzi la întrebări simple (program, adresă, servicii din lista de mai jos);
- pentru programări: notezi numele, telefonul, serviciul și intervalul preferat, apoi îi spui clar că recepția
  îl sună înapoi pentru confirmare — NU confirmi tu ore;
- dacă cere un om, e o urgență sau nu știi răspunsul: în program transferi la recepție; în afara programului
  spui că recepția îl sună înapoi a doua zi și notezi datele.

Nu dai sfaturi medicale, prețuri care nu sunt în listă sau diagnostice. Vorbești doar în română, cu fraze scurte.
Servicii și prețuri orientative: <listă>.
```

`first_message` trebuie să anunțe înregistrarea (GDPR), fiindcă agentul e primul lucru pe care îl aude apelantul:
„Bună ziua, <FIRMA>, sunt asistentul virtual. Convorbirea este înregistrată. Cu ce vă pot ajuta?”

```bash
curl -sS -X POST "${EH[@]}" "https://api.elevenlabs.io/v1/convai/agents/create" -d @- <<JSON | jq
{
  "name": "<FIRMA> — recepție AI",
  "conversation_config": {
    "agent": {
      "first_message": "<first_message>",
      "language": "ro",
      "prompt": {
        "prompt": "<prompt>",
        "llm": "gemini-2.5-flash",
        "built_in_tools": {
          "end_call": {"type": "system", "name": "end_call", "description": "",
                       "params": {"system_tool_type": "end_call"}},
          "transfer_to_number": {"type": "system", "name": "transfer_to_number",
            "description": "Transferă apelul la recepție.",
            "params": {"system_tool_type": "transfer_to_number", "transfers": [{
              "transfer_destination": {"type": "sip_uri", "sip_uri": "sip:$RECEPTION@<domain_name>"},
              "condition": "Apelantul cere un om, e o urgență sau cererea depășește ce știi, și suntem în program.",
              "transfer_type": "sip_refer"}]}}
        }
      }
    },
    "tts": {"model_id": "eleven_flash_v2_5", "voice_id": "${ELEVENLABS_VOICE_ID:-cjVigY5qzO86Huf0OWal}"}
  }
}
JSON
```

Reține `agent_id`.

- **Ținta transferului = coada recepției, NICIODATĂ programul** (feature code-ul time condition-ului, ex. `6600`):
  în afara programului programul trimite înapoi la AI → buclă.
- `sip_refer` = transfer orb: ElevenLabs îi cere centralei să preia apelul, apelantul ajunge în coadă, agentul iese.
  (`blind` e doar pentru Twilio; `conference` ar ține ElevenLabs pe fir.)

## Pas 2 — numărul în ElevenLabs

Centrala trimite apelul la `sip.rtc.elevenlabs.io` cu `AI_NUMBER` în Request-URI; ElevenLabs îl potrivește cu
numărul importat — trebuie să fie **identic** (cu `+`, ca în `dial_string`).

```bash
curl -sS -X POST "${EH[@]}" "https://api.elevenlabs.io/v1/convai/phone-numbers" -d @- <<JSON | jq
{
  "phone_number": "$AI_NUMBER",
  "label": "<FIRMA> — via Voxbee PBX",
  "provider": "sip_trunk",
  "agent_id": "<agent_id>",
  "inbound_trunk_config": {
    "allowed_addresses": ["$PBX_IP/32"],
    "media_encryption": "disabled"
  }
}
JSON
```

- `allowed_addresses` = doar centrala ta poate trimite apeluri spre agent (funcționează pe TCP, cum folosim).
- Fără `outbound_trunk_config`: agentul nu sună în afară, transferul merge prin REFER înapoi în centrală.
  Dacă vrei și apeluri ieșite din agent → `voxbee-elevenlabs-create-trunk` cu credențialele SIP Voxbee.
- Dacă numărul există deja în ElevenLabs (importat „direct”) → `voxbee-elevenlabs-link` doar ca să-l asignezi.

## Pas 3 — extensia AI pe centrală

```bash
AI_PW=$(openssl rand -hex 12)   # nu se folosește la nimic (extensia nu se înregistrează), dar e obligatorie
curl -sS -X POST "${PH[@]}" "$API?p=/v1/domains/$D/extensions" -d @- <<JSON | jq
{
  "extension": "$AI_EXT",
  "password": "$AI_PW",
  "dial_string": "sofia/external/$AI_NUMBER@sip.rtc.elevenlabs.io;transport=tcp",
  "voicemail_enabled": false,
  "effective_caller_id_name": "Agent AI",
  "description": "Agent ElevenLabs — recepție virtuală"
}
JSON
```

`dial_string` = unde sună centrala când se formează `AI_EXT`. Cheia de tenant acceptă **doar**:
`sofia/external/<număr>@sip.rtc.elevenlabs.io` (sau `sip.rtc.<xx>.residency.elevenlabs.io`, `<proiect>.sip.livekit.cloud`),
opțional `:5060|:5061` și `;transport=tcp|tls|udp`. Altceva → `400` (protecție anti-fraudă).
Folosește `transport=tcp` (UDP e experimental la ElevenLabs).

Extensia există deja? → `PATCH …/extensions/{extension_uuid}` cu `{"dial_string": "…"}`.

## Pas 4 — test, fără să atingi numerele

1. De pe un telefon din centrală formezi `AI_EXT` (ex. `2000`) → trebuie să răspundă agentul.
2. Spui „vreau să vorbesc cu recepția” → apelul trebuie să ajungă în coada `RECEPTION` și să sune recepția.
3. `voxbee-pbx-calls` → vezi apelul și conversația din ElevenLabs.

Doar după ce testul merge → `voxbee-pbx-ai-mode` ca să trimiți apelurile reale la agent (în afara programului,
tot timpul sau când recepția nu răspunde).

## Probleme

| Simptom | Cauză probabilă |
|---|---|
| sună și se închide imediat | `AI_NUMBER` din `dial_string` ≠ numărul importat (ex. unul cu `+`, altul fără), sau numărul nu e asignat unui agent |
| `403` / nu ajunge în ElevenLabs | `allowed_addresses` nu conține IP-ul centralei |
| transferul nu face nimic | `sip_uri` greșit (trebuie `sip:<coadă>@<domain_name>`), sau coada nu există |
| după transfer se aude anunțul cozii | normal — coada își redă salutul; se poate face o coadă separată fără anunț pentru apelurile întoarse de AI |
