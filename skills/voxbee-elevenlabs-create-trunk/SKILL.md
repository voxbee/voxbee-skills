---
name: voxbee-elevenlabs-create-trunk
description: Importă un număr de telefon Voxbee în ElevenLabs ca SIP trunk (inbound + outbound config). Folosește când utilizatorul are deja un agent și vrea doar să adauge un număr.
---

# Import număr Voxbee ca SIP trunk în ElevenLabs

## Inputs

- `ELEVENLABS_API_KEY` (env sau cere)
- `VOXBEE_DID` — DID-ul alocat, în forma `+40xxxxxxxxx` (ex: `+40300000000`)
- `VOXBEE_SBC_HOST` — default `atena.voxbee.ro`
- `VOXBEE_SIP_USERNAME` — din portal Voxbee
- `VOXBEE_SIP_PASSWORD` — din portal Voxbee
- Label opțional — descriere lizibilă (ex: `"Receptie cabinet"`)

Dacă utilizatorul nu știe de unde să ia username/password → instruiește-l să meargă la `https://voxbee.ro/start → Servicii → tab "Conexiune SIP"`.
În același tab, vendor-ul trebuie să fie **AI Voice — ElevenLabs** (`MANUAL-UI-STEPS.md` §5) — altfel apelurile nu ajung la agent.

## Acțiune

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
    "label": "<label>",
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

## Răspuns așteptat

```json
{ "phone_number_id": "phnum_xxxxx" }
```

Pune `phone_number_id` în output ca să-l poată folosi mai departe.

## Setări critice (NU le schimba)

| Câmp | Valoare | De ce |
|---|---|---|
| `inbound_trunk_config.media_encryption` | `disabled` | Voxbee SBC nu face SRTP |
| `inbound_trunk_config.remote_domains` | `["atena.voxbee.ro"]` | Numele SBC-ului Voxbee |
| `outbound_trunk_config.transport` | `tcp` | Voxbee gateway așteaptă TCP pentru AI vendors |
| `outbound_trunk_config.media_encryption` | `disabled` | Idem |
| `outbound_trunk_config.enabled_codecs` | `PCMA/8000`, `PCMU/8000` | G.711, ce oferă SBC-ul Voxbee |
| `outbound_trunk_config.credentials` | (username + password) | ElevenLabs nu face REGISTER; răspunde cu ele la digest pe INVITE |
| `label` | obligatoriu | API-ul îl cere |

## Erori comune

- **400 phone_number invalid** → `+40xxxxxxxxx`, fără spații; `label` e obligatoriu
- **400 phone_number already exists** → există deja, vezi `voxbee-elevenlabs-list` și `voxbee-elevenlabs-cleanup`
- **403 forbidden** → API key fără scope corect

## După

- Folosește `voxbee-elevenlabs-create-agent` ca să faci agentul
- Folosește `voxbee-elevenlabs-link` ca să-l atașezi la număr

## Referință

[Voxbee blog — config manual ElevenLabs din UI](https://voxbee.ro/blog/elevenlabs-sip-trunk-voxbee)
[ElevenLabs API — Phone Numbers](https://elevenlabs.io/docs/api-reference/phone-numbers/create)
