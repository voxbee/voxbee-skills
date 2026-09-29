---
name: voxbee-elevenlabs-create-agent
description: Creează un agent ElevenLabs Conversational AI cu prompt, voce și limbă specificate. Folosește când utilizatorul vrea doar agent (fără phone) sau vrea să creeze al doilea agent.
---

# Creare agent ElevenLabs

## Inputs

- `ELEVENLABS_API_KEY` (env sau cere)
- `name` — nume agent (intern, vede doar în dashboard)
- `first_message` — ce zice agentul la răspuns (prima frază pe care o aude apelantul)
- `prompt` — system prompt care descrie rolul agentului
- `language` — default `ro`, accepta orice ISO code (`en`, `de`, `fr`, etc.)
- `voice_id` — default `cjVigY5qzO86Huf0OWal` (Hope, multilingual). Vezi MANUAL-UI-STEPS.md §3 pentru cum alegi alta
- `llm` — default `gemini-2.5-flash`. Alternative: `gpt-4o-mini`, `claude-haiku-4-5`, `gemini-2.0-flash`
- `tts_model` — default `eleven_flash_v2_5` (low latency)

Dacă utilizatorul nu știe ce prompt să scrie, sugerează template-uri:

### Template — Recepționer cabinet medical

```
Ești recepționer virtual pentru cabinetul medical [NUME]. Sarcinile tale:
- Programezi pacienți pe baza disponibilității
- Reprogramezi sau anulezi programări existente
- Răspunzi la întrebări despre orar, locație, prețuri
- Transferi apelul la un om dacă cererea e complexă

Ton: profesional, calm, empatic. Vorbește numai în română.
```

### Template — Asistent customer support

```
Ești asistent customer support pentru [FIRMA]. Sarcinile tale:
- Răspunzi la întrebări despre produse / servicii din knowledge base
- Înregistrezi reclamații (verifici numele și telefonul apelantului)
- Escaladezi la un om când cererea depășește competența ta

Ton: prietenos, eficient. Răspunde scurt — maxim 2 fraze odată.
```

### Template — Demo agent

```
Ești un agent demo pentru a arăta că setup-ul SIP funcționează.
Salută utilizatorul cu entuziasm, explică pe scurt că poți răspunde la apeluri
și recunoaște onest că trebuie antrenat cu un prompt potrivit business-ului lui.
Vorbește scurt și prietenos.
```

## Acțiune

```bash
curl -X POST -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/agents/create" \
  -d '{
    "name": "<name>",
    "conversation_config": {
      "agent": {
        "first_message": "<first_message>",
        "language": "<language>",
        "prompt": {
          "prompt": "<prompt>",
          "llm": "<llm>"
        }
      },
      "tts": {
        "model_id": "<tts_model>",
        "voice_id": "<voice_id>"
      }
    }
  }'
```

## Opțional — închidere apel și transfer la un om

În `conversation_config.agent.prompt` adaugă `built_in_tools`:

```json
"built_in_tools": {
  "end_call": {"type": "system", "name": "end_call", "description": "", "params": {"system_tool_type": "end_call"}},
  "transfer_to_number": {"type": "system", "name": "transfer_to_number", "description": "Transferă la un om.",
    "params": {"system_tool_type": "transfer_to_number", "transfers": [{
      "transfer_destination": {"type": "phone", "phone_number": "+40300000001"},
      "condition": "Apelantul cere un om.",
      "transfer_type": "conference"}]}}
}
```

- spre un **număr de telefon**: `"type": "phone"`, `transfer_type` `conference` (numărul trebuie să aibă `outbound_trunk_config`);
- spre o **coadă din centrala Voxbee PBX**: `"type": "sip_uri"`, `"sip_uri": "sip:6000@<domeniul centralei>"`,
  `transfer_type` `sip_refer` — vezi `voxbee-pbx-ai-receptionist`;
- `blind` merge doar cu Twilio, nu pe SIP trunk.

## Răspuns așteptat

```json
{
  "agent_id": "agent_xxxxx",
  "main_branch_id": "agtbrch_xxxxx",
  "initial_version_id": "agtvrsn_xxxxx"
}
```

Output-ul important este `agent_id`.

## După

- Folosește `voxbee-elevenlabs-link` ca să atașezi un phone number la agentul ăsta
- Testează din UI: [elevenlabs.io/app/agents](https://elevenlabs.io/app/agents/agents) → click pe agent → buton **Test agent**

## Note

- LLM-ul `gemini-2.5-flash` are cel mai bun raport cost/quality pe Conversational AI ElevenLabs (verificat 2026)
- `eleven_flash_v2_5` are latency ~75ms — recomandat pentru apeluri telefonice
- Pentru voci custom (cloned), vezi MANUAL-UI-STEPS.md §3
- Knowledge Base + Tools se atașează separat după create (vezi MANUAL-UI-STEPS.md §6-7)

## Referință

[ElevenLabs API — Create Agent](https://elevenlabs.io/docs/api-reference/agents/create)
