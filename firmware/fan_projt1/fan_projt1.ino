/*
 * ============================================================
 * RTCST - Real-Time CPU Fan Digital Twin (Cloud Edition)
 * ESP32 Firmware — Fan RPM (GPIO 27) & DHT22 Temp (GPIO 4)
 * ============================================================
 */

#include "DHT.h"
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

// ──────────────────────────────────────────────
// WiFi & Backend Config
// ──────────────────────────────────────────────
const char *ssid = "sepultura";
const char *password = "R4t4m4h4tt4";
const char *serverName = "https://rtcst-git.onrender.com/fan-data";

// ──────────────────────────────────────────────
// DHT22 Config (Ambient Temperature Only)
// ──────────────────────────────────────────────
#define DHTPIN 4
#define DHTTYPE DHT22
DHT dht(DHTPIN, DHTTYPE);

// ──────────────────────────────────────────────
// Tachometer Config (Fan RPM)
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

// Interrupt Service Routine
void IRAM_ATTR tachISR() { pulseCount++; }

void setup() {
  Serial.begin(115200);
  Serial.println("\n========================================");
  Serial.println(" RTCST — ESP32 Fan + DHT22 (CLOUD)");
  Serial.println("========================================");

  dht.begin();

  pinMode(TACH_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(TACH_PIN), tachISR, FALLING);

  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi CONNECTED!");
}

void loop() {
  unsigned long now = millis();

  // ── 1. Calculate RPM ──
  if (now - lastRpmCalcTime >= RPM_CALC_INTERVAL_MS) {
    noInterrupts();
    unsigned long pulses = pulseCount;
    pulseCount = 0;
    interrupts();

    float elapsedMs = now - lastRpmCalcTime;
    currentRPM = (pulses / (float)PULSES_PER_REV) * (60000.0 / elapsedMs);

    if (currentRPM < MIN_RPM_THRESHOLD) {
      currentRPM = 0;
      fanStatus = "OFF";
    } else {
      fanStatus = "ACTIVE";
    }

    lastRpmCalcTime = now;
    Serial.printf("[TACH] RPM: %.0f | Status: %s\n", currentRPM,
                  fanStatus.c_str());
  }

  // ── 2. Send Real Temp Data to Cloud ──
  if (now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;

    // Read ACTUAL temperature from DHT22 (Humidity removed)
    float temperature = dht.readTemperature();

    if (isnan(temperature)) {
      Serial.println("[ERROR] DHT22 Read Failed! Check wiring on G4.");
      temperature = 0.0;
    }

    if (WiFi.status() == WL_CONNECTED) {
      WiFiClientSecure client;
      client.setInsecure(); // Bypass SSL for Render Free Tier

      HTTPClient http;
      http.begin(client, serverName);
      http.addHeader("Content-Type", "application/json");

      // Payload strictly follows: RPM, TEMP, STATUS
      String jsonPayload = "{\"rpm\": " + String((int)currentRPM) +
                           ", \"temp\": " + String(temperature, 1) +
                           ", \"status\": \"" + fanStatus + "\"}";

      int httpResponseCode = http.POST(jsonPayload);

      if (httpResponseCode > 0) {
        Serial.printf("[CLOUD] Sent: %s | HTTP %d\n", jsonPayload.c_str(),
                      httpResponseCode);
      } else {
        Serial.printf("[CLOUD] ERROR: %s\n",
                      http.errorToString(httpResponseCode).c_str());
      }
      http.end();
    } else {
      WiFi.begin(ssid, password);
    }
  }
}