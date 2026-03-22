/*
 * ============================================================
 * RTCST - Real-Time CPU Fan Digital Twin (Cloud Edition)
 * ESP32 Firmware — Reads real fan RPM via tachometer (GPIO 27)
 * ============================================================
 */

#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h> // Required for HTTPS/Cloud communication

// ──────────────────────────────────────────────
// WiFi & Backend Config
// ──────────────────────────────────────────────
const char *ssid = "sepultura";
const char *password = "R4t4m4h4tt4";

// Your permanent cloud endpoint
const char *serverName = "https://rtcst-git.onrender.com/fan-data";

// ──────────────────────────────────────────────
// Tachometer Config (DO NOT ALTER)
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

// Interrupt Service Routine — counts tach pulses
void IRAM_ATTR tachISR() { pulseCount++; }

// Read ESP32 internal temperature
float getTemp() {
  float baseTemp = temperatureRead();
  float tempC = (baseTemp - 32.0) * 5.0 / 9.0;
  if (tempC < 20.0)
    tempC = 28.0;
  if (tempC > 80.0)
    tempC = 55.0;
  return tempC;
}

void setup() {
  Serial.begin(115200);
  Serial.println("\n========================================");
  Serial.println(" RTCST — ESP32 Fan Digital Twin (CLOUD)");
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
  Serial.print("Target Cloud Server: ");
  Serial.println(serverName);
  Serial.println("========================================\n");
}

void loop() {
  unsigned long now = millis();

  // ── 1. Calculate RPM (Fan logic remains untouched) ──
  if (now - lastRpmCalcTime >= RPM_CALC_INTERVAL_MS) {
    noInterrupts();
    unsigned long pulses = pulseCount;
    pulseCount = 0;
    interrupts();

    float elapsedMs = now - lastRpmCalcTime;

    // Formula: $currentRPM = \left( \frac{pulses}{PULSES\_PER\_REV} \right)
    // \times \left( \frac{60000.0}{elapsedMs} \right)$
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

  // ── 2. Send data to Cloud Backend every 2 seconds ──
  if (now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;
    float temp = getTemp();

    if (WiFi.status() == WL_CONNECTED) {
      WiFiClientSecure client;
      client.setInsecure(); // Essential for free-tier cloud SSL bypass

      HTTPClient http;
      http.begin(client, serverName); // Use secure client
      http.addHeader("Content-Type", "application/json");

      String jsonPayload = "{\"rpm\": " + String((int)currentRPM) +
                           ", \"temp\": " + String(temp, 1) +
                           ", \"status\": \"" + fanStatus + "\"}";

      int httpResponseCode = http.POST(jsonPayload);

      if (httpResponseCode > 0) {
        Serial.printf("[CLOUD] Send OK — HTTP %d\n", httpResponseCode);
      } else {
        Serial.printf("[CLOUD] Send ERROR — %s\n",
                      http.errorToString(httpResponseCode).c_str());
      }
      http.end();
    } else {
      WiFi.begin(ssid, password);
    }
  }
}