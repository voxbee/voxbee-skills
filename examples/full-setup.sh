#!/usr/bin/env bash
#
# Demo script: setup end-to-end ElevenLabs + Voxbee SIP trunk în bash pur.
# Util pentru a vedea exact ce face skill-ul voxbee-elevenlabs-setup.
#
# Pre-conditie: env vars setate (vezi ../.env.example)
#
# Rulare: ./full-setup.sh

set -euo pipefail

# ─── Verificare env vars ────────────────────────────────────────
: "${ELEVENLABS_API_KEY:?lipsește ELEVENLABS_API_KEY}"
: "${VOXBEE_DID:?lipsește VOXBEE_DID (ex: +40300000000)}"
: "${VOXBEE_SIP_USERNAME:?lipsește VOXBEE_SIP_USERNAME}"
: "${VOXBEE_SIP_PASSWORD:?lipsește VOXBEE_SIP_PASSWORD}"

VOXBEE_SBC_HOST="${VOXBEE_SBC_HOST:-atena.voxbee.ro}"
VOICE_ID="${ELEVENLABS_VOICE_ID:-cjVigY5qzO86Huf0OWal}"
LLM="${ELEVENLABS_LLM:-gemini-2.5-flash}"
TTS_MODEL="${ELEVENLABS_TTS_MODEL:-eleven_flash_v2_5}"

echo "▶ Setup ElevenLabs + Voxbee pentru $VOXBEE_DID"

# ─── 1. Import phone number ──────────────────────────────────────
echo "▶ 1. Import phone number ca SIP trunk..."
PHONE_RES=$(curl -sS -X POST \
  -H "xi-api-key: $ELEVENLABS_API_KEY" \
  -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers" \
  -d "$(cat <<EOF
{
  "phone_number": "$VOXBEE_DID",
  "label": "Voxbee — $VOXBEE_DID",
  "provider": "sip_trunk",
  "inbound_trunk_config": {
    "media_encryption": "disabled",
    "remote_domains": ["$VOXBEE_SBC_HOST"]
  },
  "outbound_trunk_config": {
    "address": "$VOXBEE_SBC_HOST",
    "transport": "tcp",
    "media_encryption": "disabled",
    "credentials": {
      "username": "$VOXBEE_SIP_USERNAME",
      "password": "$VOXBEE_SIP_PASSWORD"
    }
  }
}
EOF
)")

PHONE_ID=$(echo "$PHONE_RES" | python3 -c "import json,sys; print(json.load(sys.stdin)['phone_number_id'])")
echo "   ✓ phone_number_id = $PHONE_ID"

# ─── 2. Create agent ─────────────────────────────────────────────
echo "▶ 2. Create agent demo..."
AGENT_RES=$(curl -sS -X POST \
  -H "xi-api-key: $ELEVENLABS_API_KEY" \
  -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/agents/create" \
  -d "$(cat <<EOF
{
  "name": "Demo agent Voxbee",
  "conversation_config": {
    "agent": {
      "first_message": "Bună ziua, ați sunat la numărul de test Voxbee. Setup-ul SIP funcționează. Vă rog să-mi puneți întrebări pe care le-ați configurat pentru afacerea dumneavoastră.",
      "language": "ro",
      "prompt": {
        "prompt": "Ești un agent demo Voxbee. Confirmi pe scurt apelantului că setup-ul SIP merge. Răspunzi prietenos. Recunoști onest că ești un demo gol și trebuie antrenat cu un prompt potrivit afacerii. Vorbești în română.",
        "llm": "$LLM"
      }
    },
    "tts": {
      "model_id": "$TTS_MODEL",
      "voice_id": "$VOICE_ID"
    }
  }
}
EOF
)")

AGENT_ID=$(echo "$AGENT_RES" | python3 -c "import json,sys; print(json.load(sys.stdin)['agent_id'])")
echo "   ✓ agent_id = $AGENT_ID"

# ─── 3. Link phone → agent ───────────────────────────────────────
echo "▶ 3. Link phone → agent..."
curl -sS -X PATCH \
  -H "xi-api-key: $ELEVENLABS_API_KEY" \
  -H "Content-Type: application/json" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/$PHONE_ID" \
  -d "{\"agent_id\":\"$AGENT_ID\"}" > /dev/null
echo "   ✓ linked"

# ─── 4. Verificare ───────────────────────────────────────────────
echo "▶ 4. Verificare:"
curl -sS -H "xi-api-key: $ELEVENLABS_API_KEY" \
  "https://api.elevenlabs.io/v1/convai/phone-numbers/$PHONE_ID" | \
  python3 -c "
import json,sys
d = json.load(sys.stdin)
print(f'   Phone: {d[\"phone_number\"]}')
print(f'   Agent: {d[\"assigned_agent\"][\"agent_name\"]} ({d[\"assigned_agent\"][\"agent_id\"]})')
print(f'   Outbound: {d[\"outbound_trunk\"][\"address\"]} ({d[\"outbound_trunk\"][\"transport\"]})')
print(f'   Outbound: {d.get(\"outbound_trunk\")}')
"

echo ""
echo "✓ Setup complet! Sună $VOXBEE_DID din orice telefon pentru test."
echo "  Logs apeluri: https://elevenlabs.io/app/agents/conversations"
