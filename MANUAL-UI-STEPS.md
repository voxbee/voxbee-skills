# Pași manuali în UI ElevenLabs

Aceste lucruri trebuie făcute o singură dată în interfața web ElevenLabs — nu pot fi automatizate prin API. După ce le faci, restul (import număr, creare agent) se face automat prin skills.

## 1. Cont ElevenLabs

1. Mergi la [elevenlabs.io/sign-up](https://elevenlabs.io/sign-up)
2. Înregistrează-te cu email + parolă sau Google
3. Confirmă email-ul

Conversational AI vine gratuit cu fiecare cont nou (free tier limitat). Pentru producție vei avea nevoie de un plan plătit — vezi [elevenlabs.io/pricing](https://elevenlabs.io/pricing).

## 2. API key

1. După login, click pe avatar dreapta sus → **My account** → **API keys**
2. Click **Create API key**
3. Alege scope **Workspace** (full access) sau scope specific dacă vrei
4. Copiază cheia — începe cu `sk_...`
5. **Salveaz-o sigur** — ElevenLabs nu o afișează din nou

Setezi cheia ca env var:

```bash
export ELEVENLABS_API_KEY="sk_..."
```

Sau o pui în `~/.zshrc` / `~/.bashrc` pentru persistență.

## 3. Voice — alegere voce pentru agent

ElevenLabs are sute de voci. Pentru română recomandăm:
- Multilingual voices (suport RO solid)
- Voci clonate / custom dacă vrei brand consistent

### Cum obții `voice_id`:

1. Mergi la [elevenlabs.io/app/voice-library](https://elevenlabs.io/app/voice-library)
2. Filtrează după limbă **Romanian** sau **Multilingual**
3. Click pe o voce care îți place → ascultă sample
4. Click **Add to VoiceLab** (sau **Use this voice**)
5. Vocea apare la **My Voices** → click → vezi **Voice ID** (string lung)
6. Copy `voice_id` și folosește-l în skill (sau lasă default pentru voce standard)

> **Default folosit de skills**: `cjVigY5qzO86Huf0OWal` (Hope — multilingual, voce caldă feminină)

## 4. Credențiale SIP Voxbee

Skills-urile au nevoie de credențialele tale Voxbee. Le iei din portalul Voxbee:

1. Login la [voxbee.ro/start](https://voxbee.ro/start)
2. Mergi la **Servicii** → click pe serviciul SIP trunk activ
3. Tab **Conexiune SIP** — vezi:
   - **ADRESĂ SBC** (ex: `atena.voxbee.ro:5060`)
   - **PROTOCOL** (TCP recomandat pentru ElevenLabs)
   - **USERNAME** (string 20 chars)
   - **PASSWORD** (click "Ascunde" / "Vezi" pentru reveal)
   - **CALLER ID** (numărul tău principal alocat)

Pune-le ca env vars sau dă-le ca input când rulezi skill-ul.

```bash
export VOXBEE_SBC_HOST="atena.voxbee.ro"
export VOXBEE_SIP_USERNAME="abc123..."
export VOXBEE_SIP_PASSWORD="xyz456..."
export VOXBEE_DID="+40300000000"
```

## 5. Vendor SIP pe portalul Voxbee — obligatoriu pentru agentul direct

Fără pasul ăsta apelurile pe numărul tău NU ajung la ElevenLabs (merg în continuare spre centrala/telefonul tău).
Schimbi vendor-ul din portalul Voxbee:

1. Portal Voxbee → **Servicii** → serviciul tău → tab **Conexiune SIP**
2. Sus, cardul **Vendor activ** → buton **Schimbă vendor**
3. Alege **AI Voice — ElevenLabs**
4. Apasă **Aplică schimbarea**

Switch-ul se aplică instant în routing-ul SBC: apelurile pe număr merg la ElevenLabs, iar agentul poate suna în
afară cu aceleași credențiale SIP (pe care le pui în `outbound_trunk_config`); protocolul afișat devine TCP.
Opțiunea există doar la pachetele **SIP Trunk** (Prepay / Lite / Pro / Max). Pe pachetele cu centrală (Voxbee PBX /
Cloud PBX) nu apare — acolo agentul se pune prin centrală
(`voxbee-pbx-ai-receptionist` sau `voxbee-3cx-ai-mode`).

> Detalii blog: [voxbee.ro/blog/elevenlabs-sip-trunk-voxbee](https://voxbee.ro/blog/elevenlabs-sip-trunk-voxbee)

## 6. (Opțional) Knowledge Base pentru agent

Dacă vrei agentul să răspundă pe baza unor documente (PDF, text, URL-uri):

1. ElevenLabs → **Conversational AI** → **Knowledge Base**
2. **+ Create** → încarcă PDF / paste text / URL crawl
3. Notează `knowledge_base_id` afișat
4. La crearea agentului, atașezi knowledge base id-ul în config

API-ul pentru upload de fișiere e disponibil dar mai ușor faci din UI prima dată.

## 7. (Opțional) Tools / Webhooks

Dacă agentul trebuie să facă acțiuni (programări, SMS-uri, query DB, etc.):

1. ElevenLabs → **Conversational AI** → **Tools**
2. **+ Create tool** → tip **Webhook**
3. Pune URL-ul tău (ex: n8n, Make.com, endpoint propriu)
4. Definește schema input → output
5. Notează `tool_id`
6. La crearea agentului, atașezi `tool_ids` în config

## 8. Test apel

După ce ai pornit toate skill-urile (import număr + creare agent + link), sună numărul tău din orice telefon. Ar trebui să auzi `first_message`-ul agentului.

Pentru debug:
- Logs apeluri: ElevenLabs → **Conversational AI** → **Conversations**
- Transcripts: click pe orice conversație
- Audio playback: același loc
