---
name: voxbee-elevenlabs-test-call
description: Inițiază un outbound test call de la agent ElevenLabs către un număr extern. Folosește când utilizatorul vrea să testeze că outbound trunk-ul funcționează după setup.
---

# Test call outbound

## Pre-condiții

- Phone number + agent setate (vezi `voxbee-elevenlabs-setup`)
- Outbound trunk config OK (cu credentials Voxbee)
- Vendor SIP pe portalul Voxbee setat pe `ai-elevenlabs`

## Inputs

- `ELEVENLABS_API_KEY`
- `agent_id` (agentul care sună)
- `agent_phone_number_id` (numărul de pe care sună — phone_number_id-ul ElevenLabs)
- `to_number` — destinatarul (E.164 cu `+`)

## Acțiune

```bash
curl -X POST -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/sip-trunk/outbound-call" \
  -d '{
    "agent_id": "<agent_id>",
    "agent_phone_number_id": "<agent_phone_number_id>",
    "to_number": "<to_number>"
  }'
```

## Răspuns

```json
{
  "success": true,
  "message": "Call initiated",
  "conversation_id": "conv_xxxxx",
  "sip_call_id": "..."
}
```

Notează `conversation_id` ca să poți vedea transcript-ul după apel.

## Verificare după

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/conversations/<conversation_id>" | jq '.transcript'
```

## Erori comune

- **402 / billing** → contul ElevenLabs nu are credit pentru outbound, sau e pe free tier limitat
- **400 invalid to_number** → trebuie E.164 cu `+`
- **Apelul e respins de Voxbee** → numărul agentului (From) nu e exact DID-ul alocat (`+40xxxxxxxxx`) — vezi `voxbee-elevenlabs-create-trunk`
- **Call failed la conectare** → outbound credentials greșite (refă `voxbee-elevenlabs-create-trunk` cu user/parola SIP corecte din portal)
- **Apel sună dar agentul nu vorbește** → media_encryption pe outbound trebuie `disabled`, NU `allowed`

## Referință

[ElevenLabs API — Outbound Call SIP Trunk](https://elevenlabs.io/docs/api-reference/sip-trunk/outbound-call)
