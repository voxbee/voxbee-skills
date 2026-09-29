---
name: voxbee-3cx-calls
description: Istoricul apelurilor de pe centrala 3CX găzduită de Voxbee (XAPI v20) — apeluri, înregistrări, transcrieri și rezumate 3CX — plus conversațiile agentului AI din ElevenLabs. Folosește când utilizatorul întreabă „cine a sunat”, „apeluri pierdute”, „ce a vorbit robotul” pe 3CX.
---

# Voxbee 3CX — apeluri, înregistrări, transcrieri

> Status: **beta**. Ce vezi depinde de drepturile extensiei de API pe grupul tău.

```bash
X=(-H "Authorization: Bearer $TOKEN")   # token din voxbee-3cx-connect
```

## 1. Înregistrări (cu transcriere și rezumat, dacă sunt activate)

```bash
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/Recordings?\$top=50&\$orderby=StartTime%20desc&\$select=Id,StartTime,EndTime,FromCallerNumber,FromDisplayName,ToCallerNumber,ToDisplayName,ToDidNumber,IsTranscribed,Summary,SentimentScore" \
  | jq '.value'

# textul transcris al uneia
curl -sS "${X[@]}" "$TCX_URL/xapi/v1/Recordings($REC_ID)?\$select=Transcription,Summary" | jq

# fișierul audio
curl -sS "${X[@]}" -o apel.wav "$TCX_URL/xapi/v1/Recordings/Pbx.DownloadRecording(recId=$REC_ID)"
```

- `IsTranscribed: false` = transcrierea nu e activată pe centrală — se cere pe email la office@voxbee.ro.
- Filtre OData: `&$filter=StartTime ge 2026-10-01T00:00:00Z`.

## 2. Registrul de apeluri

Raportul 3CX `ReportCallLogData/Pbx.GetCallLogData(...)` are mulți parametri obligatorii; construiește URL-ul după
formularul din swagger-ul centralei (`$TCX_URL/xapi/v1/swagger.yaml` sau documentația 3CX v20) și testează întâi
pe o zi. Dacă întoarce gol sau `403` cu extensia de API, raportul nu e disponibil pe grupul tău — folosește
înregistrările (secțiunea 1) sau cere raportul la Voxbee.

## 3. Conversațiile agentului AI

Agentul ElevenLabs are propriul istoric — la fel ca pe Voxbee PBX:

```bash
EH=(-H "xi-api-key: $ELEVENLABS_API_KEY")
curl -sS "${EH[@]}" "https://api.elevenlabs.io/v1/convai/conversations?agent_id=<agent_id>&page_size=50" \
  | jq '.conversations[] | {conversation_id, start_time_unix_secs, call_duration_secs, call_successful, transcript_summary}'
curl -sS "${EH[@]}" "https://api.elevenlabs.io/v1/convai/conversations/<conversation_id>" \
  | jq '{from: .metadata.phone_call.external_number, summary: .analysis.transcript_summary,
         data: .analysis.data_collection_results, transcript: [.transcript[] | "\(.role): \(.message)"]}'
```

Legătura cu 3CX: apelul redirecționat apare în 3CX spre `AI_NUMBER`. În ElevenLabs,
`metadata.phone_call.external_number` **nu** e numărul apelantului (la redirecționare caller ID-ul nu trece) —
potrivește după oră (±1 min), iar numărul pacientului îl iei din `analysis.data_collection_results.telefon`
(câmpul pe care agentul îl cere în conversație).

## Livrabil tipic

CSV „raportul zilei”: ora, apelantul, cine a răspuns (recepție / AI / pierdut), durata, rezumatul; pierdutele
primele, pentru sunat înapoi. Înregistrările sunt date personale — nu le trimite pe chat.
