# CLAUDE.md — voxbee-skills

Skill-uri **publice** Claude Code pentru clienții Voxbee (repo public + articol pe voxbee.ro = material de lead-gen,
NU infrastructură internă). Trei familii, fiecare în `skills/<nume>/SKILL.md`:

- `voxbee-elevenlabs-*` — agent ElevenLabs direct pe SIP trunk Voxbee.
- `voxbee-pbx-*` — centrala **Voxbee PBX** (FusionPBX) prin `voxbee_api` (sursa: `../voxbee-fusionpbx-api`, privat):
  agent AI prin extensie cu `dial_string` + REFER la coadă, comutare pe time condition, CDR/transcrieri,
  softphone (`voxbee-pbx-softphone/assets`, portat din fostul FreeCRM, acum arhivat în `../_arhiva/voxbee-freecrm/src/sip`).
- `voxbee-3cx-*` — 3CX găzduit (XAPI v20), **beta**: redirecționare External spre numărul agentului.

Reguli:
- Repo-ul e PUBLIC: zero secrete, zero IP-uri/hostname-uri interne de servere, zero nume de clienți, zero DID-uri reale.
  Exemplele folosesc placeholdere (`firma-ta.server.voxbee.ro`, `+40300000000`). Înainte de push: gitleaks + trufflehog
  + căutare după hostname-urile serverelor și numele clienților.
- Caller ID pe SBC-ul Voxbee: doar din `From`, exact DID-ul alocat; regula generală e `40xxxxxxxxx` fără `+`, dar
  pe trunk-urile ElevenLabs (excepție) se acceptă `+40xxxxxxxxx` — numerele se importă în ElevenLabs cu `+`.
  Ascuns = `Privacy: id` cu `From` corect (ElevenLabs nu-l poate trimite).
- Accesul API la centrale se cere pe email (office@voxbee.ro); skill-urile nu presupun niciodată cheia master.
- Un endpoint citat aici trebuie să existe deployat în `voxbee_api`; când se schimbă API-ul, se actualizează skill-ul.
- ElevenLabs: re-verifică endpoint-urile în docs înainte de modificări (reverificat 29.09.2026).
- Testele pe numere de test Voxbee, niciodată pe DID-ul unui client. Pași neautomatizabili: `MANUAL-UI-STEPS.md`.
