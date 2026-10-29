# Voxbee Skills pentru Claude Code

Skill-uri pentru [Claude Code](https://docs.claude.com/claude-code) care configurează telefonia Voxbee și agenți
vocali AI [ElevenLabs](https://elevenlabs.io): recepție virtuală pentru clinici și birouri, program de lucru,
softphone în browser, istoric apeluri și transcrieri. Tu îi spui lui Claude ce vrei, iar el face apelurile API.

## Ce ai și ce folosești

| Ai de la Voxbee | Skill-uri | Ce poți face |
|---|---|---|
| **SIP Trunk** Prepay / Lite / Pro / Max (doar numere) | `voxbee-elevenlabs-*` | numărul tău răspunde direct cu un agent AI ElevenLabs (portal → Conexiune SIP → vendor ElevenLabs) |
| **Voxbee PBX** — centrală în cloud pe FusionPBX (open-source) | `voxbee-pbx-*` | recepție cu coadă și program; agent AI în afara programului, primul sau când nu răspunde recepția; transfer la recepție prin SIP REFER; softphone în browser; apeluri, înregistrări, transcrieri |
| **Cloud PBX** Lite / Pro / Max (3CX) | `voxbee-3cx-*` (beta) | aceleași scenarii AI pe 3CX, prin redirecționare spre numărul agentului (număr dintr-un SIP Trunk separat, trecut pe ElevenLabs) |

Comenzi: centrala Voxbee PBX și pachetele 3CX din [portalul Voxbee](https://voxbee.ro/customer/cumpara);
SIP trunk: [voxbee.ro/sip-trunk](https://voxbee.ro/sip-trunk).

### Agentul AI: direct sau prin centrală

```
Direct:          apelant → număr Voxbee → ElevenLabs (agentul)
Prin centrală:   apelant → număr Voxbee → Voxbee PBX → program de lucru ─┬→ coada recepției (oameni)
                                                                          └→ extensia AI → ElevenLabs
                                                     agentul „vreau un om” → SIP REFER → coada recepției
```

Prin centrală, recepția rămâne cum e, agentul preia doar ce vrei tu (noaptea, la aglomerație sau tot), iar
transferul la om nu consumă minute în plus.

## Skill-uri

| Skill | Ce face |
|---|---|
| **ElevenLabs (direct pe SIP trunk)** | |
| `voxbee-elevenlabs-setup` | end-to-end: import număr + agent + legare |
| `voxbee-elevenlabs-create-trunk` | import număr Voxbee ca SIP trunk în ElevenLabs |
| `voxbee-elevenlabs-create-agent` | agent cu prompt, voce, limbă |
| `voxbee-elevenlabs-link` | leagă un număr de un agent |
| `voxbee-elevenlabs-list` | numere, agenți, tools |
| `voxbee-elevenlabs-cleanup` | șterge resurse (cu confirmare) |
| `voxbee-elevenlabs-test-call` | apel de test ieșit |
| **Voxbee PBX (FusionPBX)** | |
| `voxbee-pbx-connect` | cheie API, domeniu, inventar; emailul de cerere a cheii |
| `voxbee-pbx-status` | unde duce fiecare număr, cine e online, ultimele apeluri (doar citire) |
| `voxbee-pbx-reception` | coada recepției + programul de lucru + mesaj de „închis” (la livrare fiecare număr sună pe extensia lui) |
| `voxbee-pbx-ai-receptionist` | agent ElevenLabs + extensia AI (`dial_string`) + transfer REFER la recepție |
| `voxbee-pbx-ai-mode` | AI în afara programului / primul / la overflow / rollback |
| `voxbee-pbx-calls` | CDR, înregistrări, transcrieri + rezumat, conversațiile agentului |
| `voxbee-pbx-softphone` | telefon WebRTC în browser (JsSIP + STUN), pagină gata sau integrat în aplicația ta |
| **3CX (beta)** | |
| `voxbee-3cx-connect` | acces XAPI, inventar, snapshot |
| `voxbee-3cx-ai-mode` | AI în afara programului / primul / la overflow / rollback |
| `voxbee-3cx-calls` | înregistrări, transcrieri, conversațiile agentului |

## Instalare

```bash
git clone https://github.com/voxbee/voxbee-skills.git
mkdir -p ~/.claude/skills
cp -r voxbee-skills/skills/* ~/.claude/skills/
cp voxbee-skills/.env.example .env   # în proiectul tău; completează doar ce folosești
```

Apoi, în Claude Code: *„Pune un recepționer AI pe centrala Voxbee, care răspunde în afara programului.”*
Claude alege skill-urile, îți cere ce lipsește și îți arată fiecare modificare înainte s-o facă.

## Acces API

- **ElevenLabs**: cheie din contul tău — [MANUAL-UI-STEPS.md](MANUAL-UI-STEPS.md).
- **Voxbee PBX / 3CX**: accesul API la centrală **se cere pe email la [office@voxbee.ro](mailto:office@voxbee.ro)**
  (skill-urile `*-connect` îți scriu emailul). Cheia primită vede doar centrala ta; trunk-urile și rutarea
  numerelor publice rămân administrate de Voxbee.
- Cheile stau în `.env`, niciodată în git sau pe chat.

## Siguranță

- Orice modificare pe centrală: snapshot în `.voxbee/`, „înainte → după”, confirmare, apoi verificare.
- Rollback pentru fiecare scenariu.
- Testează pe un număr de test înainte de numerele reale.

## Resurse

- [ElevenLabs — SIP trunking](https://elevenlabs.io/docs/eleven-agents/phone-numbers/sip-trunking) ·
  [API](https://elevenlabs.io/docs/api-reference/agents/create)
- [FusionPBX](https://www.fusionpbx.com/) · [JsSIP](https://jssip.net/) · [3CX XAPI](https://www.3cx.com/docs/configuration-rest-api/)

## Suport

Voxbee: [office@voxbee.ro](mailto:office@voxbee.ro) · ElevenLabs: [help.elevenlabs.io](https://help.elevenlabs.io/)

## Licență

[MIT](LICENSE)

## Proiecte vecine și legături (29.10.2026)
Public (GitHub). Cheamă API-urile `../voxbee-fusionpbx-api` (recepție AI, program, softphone, apeluri) și ElevenLabs; 3CX = beta. Nu conține secrete; exemplele folosesc chei de tenant predate din `../clients/*`.
