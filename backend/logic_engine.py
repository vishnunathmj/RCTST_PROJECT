import os
import re
import json
from dotenv import load_dotenv

load_dotenv()

# ---------------------------------------------------------------------------
# Try to initialize OpenAI client (optional — works without it)
# ---------------------------------------------------------------------------
_openai_client = None
_api_key = os.getenv("OPENAI_API_KEY", "")

if _api_key and _api_key != "your-key-here":
    try:
        from openai import OpenAI
        _openai_client = OpenAI(api_key=_api_key)
        print("[LLM] OpenAI client initialized successfully.")
    except Exception as e:
        print(f"[LLM] Could not initialize OpenAI: {e}. Using offline mode.")
else:
    print("[LLM] No valid API key found. Running in OFFLINE mode (regex-based NLP).")


# ---------------------------------------------------------------------------
# Deterministic Simulation Engine
# ---------------------------------------------------------------------------

def simulate(voltage, temp):
    """
    Pure rule-based simulation with dramatic RPM variations.

    Voltage rules:
      - 0V or less   -> Fan OFF (0 RPM)
      - Below 12V    -> Low RPM (proportional, very slow)
      - 12V          -> Normal RPM (~2000)
      - Above 12V    -> High RPM (scales up aggressively)

    Temperature rules:
      - <30C         -> Too Cold (blue), reduced RPM
      - 30-50C       -> Optimal (green), normal RPM
      - 51-80C       -> Heavy Load (orange), boosted RPM
      - >80C         -> Overheat (red), fan OFF
    """
    voltage = float(voltage)
    temp = float(temp)

    # ========== VOLTAGE: Fan OFF at 0V or negative ==========
    if voltage <= 0:
        return {
            "scenario_name": "No Power",
            "expected_status": "NO_POWER",
            "rpm_output": 0,
            "visual_color_hex": "#64748b",
            "voltage": voltage,
            "temp": temp,
        }

    # ========== VOLTAGE: Overvoltage -> Fan OFF ==========
    if voltage > 18:
        return {
            "scenario_name": "Overvoltage - Fan OFF",
            "expected_status": "OVERVOLTAGE_SHUTOFF",
            "rpm_output": 0,
            "visual_color_hex": "#ef4444",
            "voltage": voltage,
            "temp": temp,
        }

    # ========== TEMPERATURE: Overheat -> Fan OFF ==========
    if temp > 80:
        return {
            "scenario_name": "Overheat - Fan OFF",
            "expected_status": "OVERHEAT",
            "rpm_output": 0,
            "visual_color_hex": "#ef4444",
            "voltage": voltage,
            "temp": temp,
        }

    # ========== Calculate base RPM from voltage ==========
    # 12V = 2000 RPM (nominal). Scale dramatically:
    #   3V  -> ~250 RPM  (barely moving)
    #   6V  -> ~700 RPM  (slow)
    #   9V  -> ~1300 RPM (medium-low)
    #   12V -> 2000 RPM  (normal)
    #   15V -> 3500 RPM  (fast)
    #   18V -> 5000 RPM  (very fast)
    #   24V -> 8000 RPM  (extreme)

    if voltage < 12:
        # Below 12V: steep drop-off (quadratic for dramatic slow-down)
        ratio = voltage / 12.0
        base_rpm = int(2000 * ratio * ratio)  # quadratic = very slow at low V
    elif voltage == 12:
        base_rpm = 2000
    else:
        # Above 12V: aggressive ramp-up (power curve)
        excess = voltage - 12.0
        base_rpm = int(2000 + (excess * excess * 40))  # quadratic boost

    # ========== Apply temperature zone modifier ==========
    if temp < 30:
        # TOO COLD - fan runs at 60% of voltage-based RPM
        rpm = int(base_rpm * 0.6)
        status = "TOO_COLD"
        color = "#3b82f6"
        name = "Too Cold"
    elif temp <= 50:
        # OPTIMAL - fan runs at full voltage-based RPM
        # Small linear ramp: 90% at 30C -> 110% at 50C
        temp_factor = 0.9 + ((temp - 30) / 20.0) * 0.2
        rpm = int(base_rpm * temp_factor)
        status = "OPTIMAL"
        color = "#22c55e"
        name = "Optimal"
    else:
        # HEAVY LOAD (51-80C) - fan pushes harder
        # 120% at 51C -> 175% at 80C
        temp_factor = 1.2 + ((temp - 51) / 29.0) * 0.55
        rpm = int(base_rpm * temp_factor)
        status = "HEAVY_LOAD"
        color = "#f97316"
        name = "Heavy Load"

    # ========== Set status labels based on voltage ==========
    if voltage < 12:
        if status == "OPTIMAL":
            status = "UNDERVOLTAGE"
            color = "#eab308"
            name = "Undervoltage"
        elif status == "TOO_COLD":
            status = "UNDERVOLTAGE_COLD"
            color = "#eab308"
            name = "Undervoltage + Cold"
        elif status == "HEAVY_LOAD":
            status = "UNDERVOLTAGE_HEAVY"
            color = "#f97316"
            name = "Undervoltage + Heavy Load"
    elif voltage > 14:
        # NO RPM cap - let it spin fast, just warn
        if status == "OPTIMAL":
            status = "OVERVOLTAGE"
            color = "#f97316"
            name = "Overvoltage Warning"
        elif status == "HEAVY_LOAD":
            status = "OVERVOLTAGE_HEAVY"
            color = "#f97316"
            name = "Overvoltage + Heavy Load"

    return {
        "scenario_name": name,
        "expected_status": status,
        "rpm_output": max(0, rpm),
        "visual_color_hex": color,
        "voltage": voltage,
        "temp": temp,
    }


# ---------------------------------------------------------------------------
# Offline Regex-Based NLP Parser (works without API key)
# ---------------------------------------------------------------------------

def _parse_prompt_offline(prompt_text):
    """
    Extract voltage and temperature from natural language using regex patterns.
    Handles many phrasings like:
      - "what if voltage spikes to 15V"
      - "simulate 5 volt at 90 degrees"
      - "what happens at 85 degree celsius"
      - "set voltage to 8 and temp 60"
    """
    text = prompt_text.lower()
    voltage = 12  # default
    temp = 45     # default

    # --- Extract voltage ---
    volt_patterns = [
        r'(\d+\.?\d*)\s*(?:v|volt|volts)',
        r'voltage\s*(?:of|to|at|is|=|:)?\s*(\d+\.?\d*)',
        r'(\d+\.?\d*)\s*(?:v|volt)\s*(?:supply|input)',
    ]
    for pattern in volt_patterns:
        match = re.search(pattern, text)
        if match:
            voltage = float(match.group(1))
            break

    # --- Extract temperature ---
    temp_patterns = [
        r'(\d+\.?\d*)\s*(?:°c|°|degree|degrees|deg|celsius|c\b)',
        r'(?:temp|temperature)\s*(?:of|to|at|is|=|:)?\s*(\d+\.?\d*)',
        r'(\d+\.?\d*)\s*(?:degree|degrees)',
    ]
    for pattern in temp_patterns:
        match = re.search(pattern, text)
        if match:
            temp = float(match.group(1))
            break

    # --- Handle keyword-based scenarios ---
    if 'overheat' in text or 'overheating' in text or 'too hot' in text:
        temp = max(temp, 90)
    if 'cold' in text or 'freezing' in text or 'cool' in text:
        temp = min(temp, 20)
    if 'heavy load' in text or 'high load' in text or 'full load' in text:
        temp = max(temp, 65)
    if 'spike' in text or 'surge' in text:
        voltage = max(voltage, 18)
    if 'low voltage' in text or 'undervoltage' in text or 'low power' in text:
        voltage = min(voltage, 8)
    if 'no power' in text or 'power off' in text or 'shut down' in text:
        voltage = 0
    if 'normal' in text or 'optimal' in text or 'default' in text:
        voltage = 12
        temp = 40

    return voltage, temp


# ---------------------------------------------------------------------------
# LLM-Powered NLP Parser (uses OpenAI if available)
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """You are a parameter extractor for a CPU Fan Digital Twin simulator.

The user will describe a scenario in natural language. Extract:
- voltage (Volts, number). Nominal is 12V.
- temp (°C, number). Normal range is 30-50°C.

If not mentioned, use defaults: voltage=12, temp=45.

Rules:
- "high temperature" / "overheat" → ~85-95°C
- "overvoltage" / "voltage spike" → ~15-20V
- "low voltage" / "undervoltage" → ~5-8V
- "normal" / "optimal" → voltage=12, temp=40

Respond with ONLY valid JSON: {"voltage": <number>, "temp": <number>}
"""


def parse_prompt(prompt_text):
    """
    Parse a natural language prompt into {voltage, temp}, then simulate.
    Uses OpenAI if available, otherwise falls back to regex parsing.
    """
    print(f"[ASK] Received prompt: '{prompt_text}'")

    # Try OpenAI first if available
    if _openai_client:
        try:
            print("[ASK] Using OpenAI for parsing...")
            response = _openai_client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": prompt_text},
                ],
                temperature=0,
                max_tokens=100,
            )

            raw = response.choices[0].message.content.strip()
            print(f"[ASK] OpenAI response: {raw}")
            params = json.loads(raw)
            voltage = float(params.get("voltage", 12))
            temp = float(params.get("temp", 45))

        except Exception as e:
            print(f"[ASK] OpenAI error: {e}. Falling back to offline parser.")
            voltage, temp = _parse_prompt_offline(prompt_text)
    else:
        print("[ASK] Using offline regex parser...")
        voltage, temp = _parse_prompt_offline(prompt_text)

    print(f"[ASK] Parsed -> voltage={voltage}, temp={temp}")

    # Run deterministic simulation
    result = simulate(voltage, temp)
    explanation = _build_explanation(prompt_text, voltage, temp, result)

    return {
        "simulation_result": result,
        "parsed_params": {"voltage": voltage, "temp": temp},
        "ai_explanation": explanation,
    }


def _build_explanation(prompt, voltage, temp, result):
    """Build a concise explanation of the simulation outcome."""
    status_map = {
        "OPTIMAL": "Fan operating normally. Cooling is effective.",
        "HEAVY_LOAD": "System under heavy thermal load. Fan at elevated speed.",
        "OVERHEAT": "CRITICAL: Temperature >80C! Fan shut down to prevent damage.",
        "TOO_COLD": "Temperature below 30C. Fan at low speed.",
        "UNDERVOLTAGE": "Supply voltage below 12V. Fan speed reduced.",
        "UNDERVOLTAGE_COLD": "Low voltage + cold temperature. Fan speed very low.",
        "UNDERVOLTAGE_HEAVY": "Low voltage under thermal load. Fan struggling.",
        "OVERVOLTAGE": "Voltage exceeds 14V. RPM capped to protect motor.",
        "OVERVOLTAGE_HEAVY": "Overvoltage under thermal load.",
        "OVERVOLTAGE_SHUTOFF": "CRITICAL: Voltage >18V! Fan shut down to prevent motor damage.",
        "NO_POWER": "No power supplied. System is off.",
    }

    desc = status_map.get(result["expected_status"], "Unknown status.")
    mode = "[AI]" if _openai_client else "[Regex]"

    return (
        f"{mode} Interpreted: {voltage}V at {temp}C\n"
        f"-> {result['scenario_name']} ({result['expected_status']})\n\n"
        f"{desc}\n\n"
        f"Fan RPM: {result['rpm_output']}"
    )
