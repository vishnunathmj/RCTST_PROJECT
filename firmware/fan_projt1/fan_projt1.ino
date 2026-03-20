/*
 * ============================================================
 * RTCST - Real-Time CPU Fan Digital Twin
 * ESP32 Firmware — Reads real fan RPM via tachometer (GPIO 27)
 * ============================================================
 */

#include <ESPmDNS.h> // Added mDNS Library
#include <HTTPClient.h>
#include <WiFi.h>

// ──────────────────────────────────────────────
// WiFi & Backend Config
// ──────────────────────────────────────────────
const char *ssid = "sepultura";
const char *password = "R4t4m4h4tt4";

// Using mDNS Hostname instead of fixed IP
// Using fixed IP for more reliable connection on all networks
const char *serverName = "http://10.53.107.77:5000/fan-data";

// ──────────────────────────────────────────────
// Tachometer Config
// ──────────────────────────────────────────────
#define TACH_PIN 27
#define PULSES_PER_REV 2
#define RPM_CALC_INTERVAL_MS 1000
#define SEND_INTERVAL_MS 2000
#define MIN_RPM_THRESHOLD 30

volatile unsigned long pulseCount = 0;
unsigned long lastRpmCalcTime = 0;
unsigned long lastSendTime = 0;
float currentRPM = 0;
String fanStatus = "OFF";

float getTemp() {
  float baseTemp = temperatureRead();
  float tempC = (baseTemp - 32.0) * 5.0 / 9.0;
  if (tempC < 20.0)
    tempC = 28.0;
  if (tempC > 80.0)
    tempC = 55.0;
  return tempC;
}

void IRAM_ATTR tachISR() { pulseCount++; }

void setup() {
  Serial.begin(115200);
  Serial.println("\n========================================");
  Serial.println(" RTCST — ESP32 Fan Digital Twin");
  Serial.println("========================================");

  pinMode(TACH_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(TACH_PIN), tachISR, FALLING);

  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi CONNECTED!");

  // Initialize mDNS to find the laptop by name
  if (!MDNS.begin("esp32")) {
    Serial.println("Error setting up MDNS responder!");
  } else {
    Serial.println("mDNS responder started: esp32.local");
  }

  Serial.print("Target Host: ");
  Serial.println(serverName);
  Serial.println("========================================\n");
}

void loop() {
  unsigned long now = millis();

  if (now - lastRpmCalcTime >= RPM_CALC_INTERVAL_MS) {
    noInterrupts();
    unsigned long pulses = pulseCount;
    pulseCount = 0;
    interrupts();

    float elapsedMs = now - lastRpmCalcTime;
    currentRPM = (pulses / (float)PULSES_PER_REV) * (60000.0 / elapsedMs);
    fanStatus = (currentRPM < MIN_RPM_THRESHOLD) ? "OFF" : "ACTIVE";
    if (fanStatus == "OFF")
      currentRPM = 0;

    lastRpmCalcTime = now;
    Serial.printf("[TACH] RPM: %.0f | Status: %s\n", currentRPM,
                  fanStatus.c_str());
  }

  if (now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;
    float temp = getTemp();

    if (WiFi.status() == WL_CONNECTED) {
      HTTPClient http;
      // The ESP32 will now resolve the .local address automatically
      http.begin(serverName);
      http.addHeader("Content-Type", "application/json");

      String jsonPayload = "{\"rpm\": " + String((int)currentRPM) +
                           ", \"temp\": " + String(temp, 1) +
                           ", \"status\": \"" + fanStatus + "\"}";

      int httpResponseCode = http.POST(jsonPayload);
      if (httpResponseCode > 0) {
        Serial.printf("[SEND] OK — HTTP %d\n", httpResponseCode);
      } else {
        Serial.printf(
            "[SEND] ERROR — HTTP %d (Check if laptop is on hotspot)\n",
            httpResponseCode);
      }
      http.end();
    } else {
      WiFi.begin(ssid, password);
    }
  }
}