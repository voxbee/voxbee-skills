---
name: voxbee-elevenlabs-list
description: Listează ce resurse ai în contul ElevenLabs Conversational AI — phone numbers, agents, tools. Folosește când utilizatorul vrea să vadă ce are sau înainte de cleanup.
---

# List resurse ElevenLabs Conversational AI

## Input

- `ELEVENLABS_API_KEY` (env sau cere)

## Phone numbers

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers" | jq
```

Fiecare entry arată:
- `phone_number_id` (pentru link/cleanup)
- `phone_number` (DID-ul, forma `+40xxxxxxxxx`)
- `label`
- `assigned_agent` (id + nume agent atașat, sau null)
- `provider` (`sip_trunk` sau `twilio` etc.)
- `inbound_trunk` / `outbound_trunk` config

## Agents

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/agents" | jq
```

Fiecare entry arată:
- `agent_id`
- `name`
- `created_at_unix_secs`
- `last_7_day_call_count` (util ca să vezi dacă e activ)
- `last_call_time_unix_secs`
- `archived` (true/false)

## Tools (webhooks)

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/tools" | jq
```

Fiecare entry arată:
- `id` (începe cu `tool_`)
- `tool_config.name`
- `tool_config.description`
- `tool_config.api_schema.url` (webhook URL)
- `usage_stats.total_calls`

## Conversations recente

```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/conversations?page_size=10" | jq
```

Util pentru debug — vezi:
- Direction (inbound/outbound)
- Duration
- Status (`done`/`processing`/`failed`)
- `call_successful`
- `termination_reason`

Pentru transcript individual:
```bash
curl -s -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/conversations/<conversation_id>" | jq '.transcript'
```

## Output recomandat

Prezintă utilizatorului tabelar:

```
Phone numbers:
  - +40300000000 → agent "Demo" (phnum_xxx)

Agents:
  - "Demo" (agent_xxx) — 13 calls last 7 days

Tools:
  - book_appointment (tool_xxx) — 7 total calls
  - send_sms (tool_xxx) — 3 total calls
```

Ajută utilizatorul să identifice ce are de șters sau ce poate refolosi.
