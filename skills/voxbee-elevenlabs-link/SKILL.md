---
name: voxbee-elevenlabs-link
description: Atașează un phone number ElevenLabs existent la un agent. Folosește când utilizatorul a creat separat phone + agent și vrea să le lege, sau când vrea să mute un număr la alt agent.
---

# Link phone number → agent

## Inputs

- `ELEVENLABS_API_KEY` (env sau cere)
- `phone_number_id` — începe cu `phnum_`. Dacă nu îl știe, rulează întâi `voxbee-elevenlabs-list`
- `agent_id` — începe cu `agent_`. Idem dacă nu îl știe

## Acțiune

```bash
curl -X PATCH -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>" \
  -d '{"agent_id": "<agent_id>"}'
```

## Verificare

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>" | jq '.assigned_agent'
```

Răspuns așteptat:
```json
{
  "agent_id": "agent_xxxxx",
  "agent_name": "Numele agentului",
  "environment": null,
  "branch_id": null
}
```

## Dezatașare

Ca să scoți un agent de pe un număr (numărul rămâne dar fără handler):

```bash
curl -X PATCH -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>" \
  -d '{"agent_id": null}'
```

## Note

- Un phone number poate fi atașat la UN singur agent simultan
- Un agent poate avea N phone numbers atașate
- Switch-ul e instant — următorul apel merge la noul agent

## Referință

[ElevenLabs API — Update Phone Number](https://elevenlabs.io/docs/api-reference/phone-numbers/update)
