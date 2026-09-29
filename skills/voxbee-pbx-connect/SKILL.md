---
name: voxbee-pbx-connect
description: Conectare la centrala Voxbee PBX (FusionPBX) prin API — verifică URL-ul și cheia API, găsește domeniul clientului și arată ce are pe centrală. Folosește-l primul, înaintea oricărui alt skill voxbee-pbx-*, sau când utilizatorul nu are încă cheie API (îi scrie emailul de cerere).
---

# Voxbee PBX — conectare la API

Voxbee PBX e centrala telefonică în cloud a Voxbee, construită pe **FusionPBX** (open-source). Se comandă din
portalul Voxbee: [voxbee.ro/customer/cumpara](https://voxbee.ro/customer/cumpara), pachetul **„Voxbee PBX”**.

> Nu confunda cu **3CX** (centrală comercială, altă platformă, alt API). Dacă utilizatorul are 3CX de la Voxbee,
> folosește skill-urile `voxbee-3cx-*`, nu pe acestea.

## Ce îți trebuie

| Variabilă | Ce e | De unde |
|---|---|---|
| `VOXBEE_PBX_URL` | adresa panoului centralei, ex. `https://firma-ta.<server>.voxbee.ro` | emailul de bun venit Voxbee PBX („panou de administrare”) sau portalul Voxbee → Servicii → Extensii → „Deschide panou FusionPBX” |
| `VOXBEE_PBX_API_KEY` | cheia API a centralei tale | **se cere pe email** de la Voxbee (vezi mai jos) |

Emailul de bun venit conține și cele 10 conturi ale centralei (`admin` pe extensia `100`, `user101`…`user109` pe
`101`–`109`, cu parolele SIP) — cheia API **nu** e în el, se cere separat.

Cheia e de tip **tenant**: vede și modifică doar centrala ta. Nu poate atinge trunk-urile SIP, nu poate muta
numerele publice (DID) și nu poate trimite apeluri decât în centrala ta sau spre platforme AI (ElevenLabs/LiveKit).

### Nu are cheie → scrie-i emailul

Dacă `VOXBEE_PBX_API_KEY` lipsește, NU încerca să continui. Pregătește-i utilizatorului emailul și oprește-te:

```
Către: office@voxbee.ro
Subiect: Cerere cheie API — Voxbee PBX <firma>

Bună ziua,

Vă rog să-mi activați accesul API pentru centrala Voxbee PBX:
- Firma / CUI: <firma>, <CUI>
- Adresa portalului: <VOXBEE_PBX_URL>
- Pentru ce: agent AI ElevenLabs (recepție virtuală) configurat din Claude Code
(Rutarea numerelor pe programul de lucru o cer separat, după ce îl construiesc.)

Mulțumesc,
<nume>, <telefon>
```

Numerele publice se leagă de centrală **doar de Voxbee**. La livrare fiecare număr sună direct pe extensia lui
(primul → `100`, al doilea → `101` …). Pentru recepție comună și agent AI: `voxbee-pbx-reception` construiește coada
și programul, apoi trimiți emailul de rutare din acel skill.

Cheia se ține în `.env` (niciodată în git, niciodată pe WhatsApp/chat): vezi `.env.example`.

## Pas 1 — health

Toate apelurile au forma `"$VOXBEE_PBX_URL/app/voxbee_api/api.php?p=/v1/..."` (parametrul `p`, nu path direct —
path-ul direct dă 404).

```bash
API="$VOXBEE_PBX_URL/app/voxbee_api/api.php"
H=(-H "X-Voxbee-API-Key: $VOXBEE_PBX_API_KEY" -H "Content-Type: application/json")
curl -sS "${H[@]}" "$API?p=/v1/system/health" | jq
```

- `200` → merge.
- `401 unauthorized` → cheie greșită sau lipsă (header-ul e exact `X-Voxbee-API-Key`).
- Deschis din browser dă mereu 401 (browserul nu trimite header-ul) — nu e o problemă de rețea.

## Pas 2 — domeniul tău

```bash
curl -sS "${H[@]}" "$API?p=/v1/domains" | jq '.domains[] | {domain_uuid, domain_name}'
```

Cu cheia de tenant primești un singur domeniu. Salvează `domain_uuid` ca `VOXBEE_PBX_DOMAIN` — îl folosesc toate
celelalte skill-uri: `…?p=/v1/domains/$VOXBEE_PBX_DOMAIN/...`.

## Pas 3 — inventar rapid

Rulează în paralel și prezintă un tabel scurt:

```bash
D=$VOXBEE_PBX_DOMAIN
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/extensions"      | jq '.extensions[] | {extension, effective_caller_id_name, dial_string}'
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/call_centers"    | jq '.call_centers[] | {queue_extension, queue_name, queue_timeout_action, agent_count}'
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/time_conditions" | jq '.time_conditions[] | {dialplan_uuid, name, feature_code, slots, else}'
curl -sS "${H[@]}" "$API?p=/v1/domains/$D/dialplans"       | jq '[.dialplans[] | select(.dialplan_context=="public") | {did: .dialplan_number, name: .dialplan_name}]'
```

Ce să-i spui utilizatorului:
- **extensii** (telefoanele oamenilor; o extensie cu `dial_string` spre `elevenlabs.io` = agent AI);
- **cozi** (recepția: sună mai mulți oameni odată);
- **programe (time conditions)**: ce se întâmplă în program / în afara programului;
- **numere (DID)**: rutele de intrare — le vezi, dar nu le poți modifica (sunt administrate de Voxbee).

## Erori

| Cod | Cauză |
|---|---|
| `403 API key not authorized for this domain` | `domain_uuid` greșit — ia-l din pasul 2 |
| `403 … managed by Voxbee … read-only` | ai încercat să modifici o rută de intrare sau un trunk — se cere pe email |
| `400 validation` | mesajul spune exact câmpul |

## După

- `voxbee-pbx-status` — unde duce fiecare număr, cine e online, ultimele apeluri
- `voxbee-pbx-reception` — coada recepției + programul de lucru (necesar înainte de agentul AI)
- `voxbee-pbx-ai-receptionist` — pune un agent AI ElevenLabs pe centrală
- `voxbee-pbx-softphone` — telefon în browser pentru o extensie
