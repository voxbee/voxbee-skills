---
name: voxbee-pbx-calls
description: Apelurile de pe centrala Voxbee PBX (FusionPBX) și ce a vorbit agentul AI — listă de apeluri (CDR), înregistrări, transcrieri + rezumat din centrală și conversațiile agentului din ElevenLabs (transcript, rezumat, date colectate). Folosește când utilizatorul întreabă „ce a vorbit robotul”, „cine a sunat azi”, „vreau programările preluate de AI”, „apeluri pierdute”.
---

# Voxbee PBX — apeluri, înregistrări, transcrieri

Două surse, complementare:

| Sursă | Ce are | Pentru |
|---|---|---|
| **Centrala** (Voxbee API) | toate apelurile (recepție + AI), înregistrări, transcriere Whisper + rezumat (dacă e activată) | istoric complet, apeluri pierdute, ce s-a vorbit la recepție |
| **ElevenLabs** | doar ce a vorbit agentul AI: transcript pe replici, rezumat, `data_collection_results` | programările/cererile preluate de AI |

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"; D=$VOXBEE_PBX_DOMAIN
H=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY")
EH=(-H "xi-api-key: $ELEVENLABS_API_KEY")
```

## 1. Apelurile din centrală

```bash
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/cdrs&start=$(date +%F)&leg=a&limit=100" \
  | jq '.cdrs[] | {xml_cdr_uuid, start_stamp, direction, caller_id_number, destination_number,
                   duration, missed_call, hangup_cause, has_transcript}'
```

Filtre: `start`, `end` (epoch sau `YYYY-MM-DD[ HH:MM:SS]`), `direction=inbound|outbound|local`, `missed=1`,
`caller=`, `destination=`, `queue=<queue_uuid>`, `agent=<extensie>`, `limit` (paginare cu `offset`).
Apelurile preluate de AI: `destination=<AI_EXT>` (ex. `2000`).

Numărare corectă: un apel prin coadă poate avea mai multe rânduri (câte unul per picior); `leg=a` păstrează doar
piciorul apelantului.

## 2. Înregistrare

```bash
curl -sS "${H[@]}" -o apel.mp3 "$API?p=/v1/domains/$D/cdrs/<xml_cdr_uuid>/recording"
```

Există doar dacă apelul a fost înregistrat (înregistrarea pe numere/extensii o activează Voxbee sau tu, pe extensii,
cu `user_record`). Înregistrările sunt date personale: nu le trimite pe chat, nu le urca în servicii terțe fără acord.

## 3. Transcriere + rezumat din centrală

```bash
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/cdrs/<xml_cdr_uuid>/transcript" | jq '{summary, text}'
```

- `404 no transcript for this call` = transcrierea nu e activată pe centrala ta sau apelul nu are înregistrare.
- Activarea se cere pe email la office@voxbee.ro („transcriere + rezumat pentru apeluri”). Apare ~1 minut după
  terminarea apelului. Doar apelurile cu `has_transcript: true` au transcriere.

## 4. Conversațiile agentului AI (ElevenLabs)

```bash
# lista (filtrată pe agent, ultimele 24h)
curl -sS "${EH[@]}" "https://api.elevenlabs.io/v1/convai/conversations?agent_id=<agent_id>&page_size=50&call_start_after_unix=$(( $(date +%s) - 86400 ))" \
  | jq '.conversations[] | {conversation_id, start_time_unix_secs, call_duration_secs, call_successful, call_summary_title, transcript_summary}'

# una, cu tot transcriptul
curl -sS "${EH[@]}" "https://api.elevenlabs.io/v1/convai/conversations/<conversation_id>" \
  | jq '{from: .metadata.phone_call.external_number, summary: .analysis.transcript_summary,
         data: .analysis.data_collection_results,
         transcript: [.transcript[] | "\(.role): \(.message)"]}'

# audio
curl -sS "${EH[@]}" -o conversatie.mp3 "https://api.elevenlabs.io/v1/convai/conversations/<conversation_id>/audio"
```

Paginare: `has_more` + `next_cursor` → `&cursor=<next_cursor>`.

**Programările preluate de AI**: dacă agentul are configurat „Data collection” (în ElevenLabs → agent → Analysis:
câmpuri `nume`, `telefon`, `serviciu`, `interval_preferat`), ele vin gata extrase în `analysis.data_collection_results`.
Fă-i utilizatorului un tabel / CSV cu ele pentru recepție.

## 5. Legătura dintre cele două

Apelul din centrală (`destination_number = AI_EXT`, `start_stamp`) și conversația ElevenLabs
(`metadata.phone_call.external_number`, `start_time_unix_secs`) se potrivesc după numărul apelantului și ora de start
(±1 min). Transferurile la recepție apar în centrală ca apel continuat în coadă după REFER.

## Livrabil tipic

„Raportul zilei”: CSV cu ora, numărul, cine a răspuns (recepție/AI/pierdut), durata, rezumatul (din centrală sau
ElevenLabs) și, pentru AI, datele colectate. Apelurile pierdute (`missed=1`) în capul listei, ca să fie sunate înapoi.
