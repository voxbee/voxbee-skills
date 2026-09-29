---
name: voxbee-elevenlabs-setup
description: Setup end-to-end al unui agent ElevenLabs Conversational AI pe SIP trunk Voxbee — import număr, creează agent, leagă-le. Folosește când utilizatorul vrea config complet rapid.
---

# Voxbee + ElevenLabs — Setup complet

Te ocupi de toate cele 3 acțiuni în ordine:

1. Import numărul Voxbee ca SIP trunk în ElevenLabs (inbound + outbound)
2. Creează un agent cu prompt + voce
3. Atașează numărul la agent

## Inputs

Cere utilizatorului dacă lipsesc:

- `ELEVENLABS_API_KEY` (env var sau direct) — începe cu `sk_`
- `VOXBEE_SIP_USERNAME` + `VOXBEE_SIP_PASSWORD` — din portal Voxbee
- `VOXBEE_DID` — DID-ul alocat, în forma `+40xxxxxxxxx` (ex: `+40300000000`)
- `VOXBEE_SBC_HOST` — default `atena.voxbee.ro`
- Prompt agent + first message — întreabă ce vrea să facă agentul, sau folosește un default demo
- `ELEVENLABS_VOICE_ID` — default `cjVigY5qzO86Huf0OWal` (Hope, multilingual)

Dacă utilizatorul nu știe de unde să ia credențialele Voxbee → arată-i linkul: `https://voxbee.ro/start → Servicii → tab "Conexiune SIP"`.

**Obligatoriu înainte de test:** în același tab, **Schimbă vendor → AI Voice — ElevenLabs** (vezi `MANUAL-UI-STEPS.md` §5).
Altfel numărul sună în continuare la vechea destinație. Are centrală Voxbee PBX / Cloud PBX? → nu folosi acest skill,
ci `voxbee-pbx-ai-receptionist` (FusionPBX) sau `voxbee-3cx-ai-mode` (3CX).

## Pas 1 — Import phone number (SIP trunk)

> **Regula Voxbee pentru caller ID (obligatoriu):** SBC-ul Voxbee ia numărul apelantului **doar din `From`**, iar
> acesta trebuie să fie **exact DID-ul alocat**. Pentru trunk-urile ElevenLabs forma acceptată e **`+40xxxxxxxxx`**
> (cu `+`), iar ElevenLabs pune în `From` exact numărul importat — deci importă-l exact așa. Alt număr sau altă formă
> → apelurile ieșite ale agentului sunt respinse. Număr ascuns: `From` rămâne DID-ul corect, iar ascunderea se face
> doar prin `Privacy: id` — ElevenLabs nu trimite acest header, deci agentul AI nu poate suna cu număr ascuns.

```bash
curl -X POST -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers" \
  -d '{
    "phone_number": "<VOXBEE_DID>",
    "label": "<descriere>",
    "provider": "sip_trunk",
    "inbound_trunk_config": {
      "media_encryption": "disabled",
      "remote_domains": ["<VOXBEE_SBC_HOST>"]
    },
    "outbound_trunk_config": {
      "address": "<VOXBEE_SBC_HOST>",
      "transport": "tcp",
      "media_encryption": "disabled",
      "enabled_codecs": ["PCMA/8000", "PCMU/8000"],
      "credentials": {
        "username": "<VOXBEE_SIP_USERNAME>",
        "password": "<VOXBEE_SIP_PASSWORD>"
      }
    }
  }'
```

Reține `phone_number_id` din răspuns (începe cu `phnum_`).

> **Important**: La `inbound_trunk_config.credentials` NU pui credențiale (apelurile vin de la SBC-ul Voxbee, iar ElevenLabs le potrivește după numărul importat). La `outbound_trunk_config.credentials` DA — ElevenLabs nu se înregistrează (REGISTER), dar răspunde cu user/parolă la provocarea digest a SBC-ului Voxbee pe fiecare INVITE.

## Pas 2 — Creează agent

```bash
curl -X POST -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/agents/create" \
  -d '{
    "name": "<nume agent>",
    "conversation_config": {
      "agent": {
        "first_message": "<ce zice agentul la răspuns>",
        "language": "ro",
        "prompt": {
          "prompt": "<system prompt — descrie rolul agentului>",
          "llm": "gemini-2.5-flash"
        }
      },
      "tts": {
        "model_id": "eleven_flash_v2_5",
        "voice_id": "<ELEVENLABS_VOICE_ID>"
      }
    }
  }'
```

Reține `agent_id` din răspuns (începe cu `agent_`).

> Dacă utilizatorul nu dă prompt, sugerezi un template simplu (recepționer / asistent programări / customer support).

## Pas 3 — Link phone → agent

```bash
curl -X PATCH -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>" \
  -d '{"agent_id": "<agent_id>"}'
```

Răspunsul ar trebui să arate `assigned_agent` cu nume + id.

## Pas 4 — Verificare

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>" | jq
```

Verifică:
- `assigned_agent.agent_id` = id-ul agentului
- `inbound_trunk.remote_domains` = `["atena.voxbee.ro"]`
- `outbound_trunk.address` = SBC-ul Voxbee, `transport` = `tcp` (câmpurile exacte din răspuns pot varia — verifică că există trunk-ul outbound)
- `outbound_trunk.transport` = `tcp`

## Rezultat

Sună numărul `VOXBEE_DID` din orice telefon. Agentul ar trebui să răspundă cu `first_message`-ul configurat.

Trimite-i utilizatorului:
- Telefonul de testat (numărul lor Voxbee)
- ID-urile create (phone + agent) pentru referință
- Link dashboard ElevenLabs: `https://elevenlabs.io/app/agents/conversations` ca să vadă logurile apelului

## Erori comune

- **401 Unauthorized** → API key greșit sau scope insuficient
- **400 Bad Request** la phone-numbers → verifică `phone_number` (`+40xxxxxxxxx`, fără spații) și `label` (obligatoriu)
- **Apelurile ieșite ale agentului sunt respinse** → numărul importat nu e exact DID-ul alocat (`+40xxxxxxxxx`): șterge-l și reimportă-l corect
- **Apel nu sună agentul** → verifică în portal Voxbee că vendor-ul SIP e setat pe `ai-elevenlabs` (din UI: Conexiune SIP → Schimbă vendor)
- **Apel răspunde dar mut** → media_encryption trebuie `disabled`, NU `allowed` (Voxbee nu face SRTP)

## Cleanup dacă vrea să refacă

Skill: `voxbee-elevenlabs-cleanup` șterge phone + agent + tools orfane.
