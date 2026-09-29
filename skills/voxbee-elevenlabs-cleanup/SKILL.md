---
name: voxbee-elevenlabs-cleanup
description: Șterge resurse din contul ElevenLabs Conversational AI (phone numbers, agents, tools). Întotdeauna cere confirmare înainte de DELETE. Folosește când utilizatorul vrea să refacă setup-ul de la zero sau să curețe orfani.
---

# Cleanup resurse ElevenLabs

## Reguli de siguranță

**DELETE e ireversibil** pe ElevenLabs. Întotdeauna:

1. Rulează `voxbee-elevenlabs-list` întâi
2. Afișează utilizatorului ce ai de gând să ștergi
3. Cere confirmare explicită ("șterge phone_xxx + agent_yyy + 6 tools, da/nu?")
4. NU șterge dacă o resursă pare activă (calls în ultimele 7 zile) fără confirmare dublă

## Ordine de ștergere

Întotdeauna în această ordine ca să eviți foreign-key errors:

1. **Phone numbers** întâi (unlink-uiește automat agentul atașat)
2. **Agents** după
3. **Tools** la final (orfane fără agenți)

## Phone number

```bash
curl -X DELETE -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/<phone_number_id>"
```

Răspuns succes: HTTP 204 (no body).

## Agent

```bash
curl -X DELETE -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/agents/<agent_id>"
```

Răspuns succes: HTTP 204.

> **Notă**: Conversațiile (transcripts) agentului NU se șterg automat — rămân în istoric. Doar agentul ca atare se șterge.

## Tool

```bash
curl -X DELETE -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/tools/<tool_id>"
```

Răspuns succes: HTTP 204.

## Cleanup complet (toate resursele unui agent)

Dacă utilizatorul zice "șterge tot ce e legat de agent X":

1. List phone numbers → filtrează cele cu `assigned_agent.agent_id == X`
2. DELETE fiecare phone number
3. DELETE agentul X
4. List tools → filtrează cele orfane (NU șterge cele folosite de alți agenți)
5. Cere confirmare explicită pentru tools (greu de știut dacă orfane fără să-i întrebi)

## Output recomandat

Pentru fiecare resursă ștearsă afișează:
```
✓ DELETE phone +40300000000 (phnum_xxx)
✓ DELETE agent "Demo" (agent_xxx)
✓ DELETE tool "book_appointment" (tool_xxx)
```

Și verificare finală cu `voxbee-elevenlabs-list` să confirmi că s-au șters.

## Recuperare

NU există recuperare. Singura cale e să refaci totul cu `voxbee-elevenlabs-setup`.
