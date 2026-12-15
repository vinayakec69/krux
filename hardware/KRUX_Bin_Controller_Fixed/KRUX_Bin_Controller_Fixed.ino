#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ESP32Servo.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// Create hardware/KRUX_Bin_Controller_Fixed/secrets.h from secrets.example.h
#include "secrets.h"

// ============================================================
//  HARDWARE PINS
// ============================================================
#define PIN_SENSOR_ADC  34
#define PIN_INDUCTIVE   35
#define PIN_LASER       32
#define PIN_IR_SENSOR   25
#define PIN_PAN_SERVO_1 14
#define PIN_PAN_SERVO_2 27
#define PIN_TILT_SERVO  26

// ============================================================
//  SERVO ANGLES & TIMING
// ============================================================
const int ANGLE_HOME    = 0;
const int ANGLE_HOME_2  = 0;
const int TILT_FLAT     = 100;
const int TILT_DROP     = 30;

const int ANGLE_PET     = 120;
const int ANGLE_HDPE    = 60;
const int ANGLE_PP      = 230;
const int ANGLE_OTHER   = 290;

const unsigned long POLL_INTERVAL_MS = 2000;
const unsigned long DROP_TIMEOUT_MS  = 15000;

Servo panServo1;
Servo panServo2;
Servo tiltServo;

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET    -1
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

unsigned long lastPollMs = 0;
String lastProcessedSessionId = "";

// ============================================================
//  OLED HELPERS
// ============================================================
void oledMsg(const String& line1, const String& line2, const String& line3 = "") {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(WHITE);
  display.setCursor(0, 0);
  display.println(line1);
  display.println(line2);
  display.println(line3);
  display.display();
}

void oledBig(const String& top, const String& bottom) {
  display.clearDisplay();
  display.setTextColor(WHITE);
  display.setCursor(0, 0);
  display.setTextSize(1);
  display.println(top);
  display.drawLine(0, 10, 128, 10, WHITE);
  display.setCursor(0, 20);
  display.setTextSize(2);
  display.println(bottom);
  display.display();
}

// Extract simple string fields from JSON response without external libs
String extractJsonString(const String& json, const String& key) {
  String pattern = "\"" + key + "\"";
  int keyPos = json.indexOf(pattern);
  if (keyPos < 0) return "";
  int colonPos = json.indexOf(':', keyPos + pattern.length());
  if (colonPos < 0) return "";
  int quoteStart = json.indexOf('"', colonPos + 1);
  if (quoteStart < 0) return "";
  int nullCheck = json.substring(colonPos + 1, quoteStart);
  if (nullCheck.indexOf("null") >= 0) return "";
  int quoteEnd = json.indexOf('"', quoteStart + 1);
  if (quoteEnd < 0) return "";
  return json.substring(quoteStart + 1, quoteEnd);
}

int getSmoothedOpticalReading() {
  digitalWrite(PIN_LASER, HIGH);
  delay(20);
  long sum = 0;
  for (int i = 0; i < 8; i++) {
    sum += analogRead(PIN_SENSOR_ADC);
    delay(4);
  }
  digitalWrite(PIN_LASER, LOW);
  return (int)(sum / 8);
}

int targetAngleForMaterial(const String& material) {
  if (material == "PET") return ANGLE_PET;
  if (material == "HDPE") return ANGLE_HDPE;
  if (material == "PP") return ANGLE_PP;
  return ANGLE_OTHER;
}

void actuateChute(int targetAngle) {
  if (targetAngle <= 180) {
    panServo1.attach(PIN_PAN_SERVO_1, 500, 2400);
    panServo1.write(targetAngle);
    delay(1000);
    panServo1.detach();

    tiltServo.attach(PIN_TILT_SERVO, 500, 2400);
    tiltServo.write(TILT_DROP);
    delay(1000);
    tiltServo.write(TILT_FLAT);
    delay(600);
    tiltServo.detach();

    panServo1.attach(PIN_PAN_SERVO_1, 500, 2400);
    panServo1.write(ANGLE_HOME);
    delay(800);
    panServo1.detach();
  } else {
    int servo2MappedAngle = min(180, targetAngle - 180);
    panServo2.attach(PIN_PAN_SERVO_2, 500, 2400);
    panServo2.write(servo2MappedAngle);
    delay(1000);
    panServo2.detach();

    tiltServo.attach(PIN_TILT_SERVO, 500, 2400);
    tiltServo.write(TILT_DROP);
    delay(1000);
    tiltServo.write(TILT_FLAT);
    delay(600);
    tiltServo.detach();

    panServo2.attach(PIN_PAN_SERVO_2, 500, 2400);
    panServo2.write(ANGLE_HOME_2);
    delay(800);
    panServo2.detach();
  }
}

bool postDropConfirmation(const String& sessionId, bool irTriggered, int opticalAdc, bool metalDetected) {
  WiFiClientSecure client;
  client.setCACert(API_ROOT_CA);

  HTTPClient http;
  String url = String(BIN_API_BASE_URL) + "/api/bin-drop-event";
  if (!http.begin(client, url)) {
    Serial.println(">> HTTP begin failed for drop confirmation");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-bin-api-key", BIN_API_KEY);

  String payload = "{";
  payload += "\"bin_id\":\"" + String(BIN_ID) + "\",";
  payload += "\"session_id\":\"" + sessionId + "\",";
  payload += "\"ir_triggered\":" + String(irTriggered ? "true" : "false") + ",";
  payload += "\"optical_adc\":" + String(opticalAdc) + ",";
  payload += "\"metal_detected\":" + String(metalDetected ? "true" : "false");
  payload += "}";

  int code = http.POST(payload);
  String resp = http.getString();
  http.end();

  Serial.printf(">> Drop POST HTTP %d: %s\n", code, resp.c_str());
  return code >= 200 && code < 300;
}

void setup() {
  Serial.begin(115200);
  delay(800);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("SSD1306 allocation failed"));
  }
  oledMsg("KRUX BIN SECURE", "Connecting WiFi...");

  pinMode(PIN_SENSOR_ADC, INPUT);
  pinMode(PIN_INDUCTIVE, INPUT_PULLDOWN);
  pinMode(PIN_LASER, OUTPUT);
  pinMode(PIN_IR_SENSOR, INPUT_PULLUP);
  digitalWrite(PIN_LASER, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected.");
  oledMsg("WIFI ONLINE", WiFi.localIP().toString(), BIN_ID);

  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);

  panServo1.setPeriodHertz(50);
  panServo1.attach(PIN_PAN_SERVO_1, 500, 2400);
  panServo1.write(ANGLE_HOME);
  delay(400);
  panServo1.detach();

  panServo2.setPeriodHertz(50);
  panServo2.attach(PIN_PAN_SERVO_2, 500, 2400);
  panServo2.write(ANGLE_HOME_2);
  delay(400);
  panServo2.detach();

  tiltServo.setPeriodHertz(50);
  tiltServo.attach(PIN_TILT_SERVO, 500, 2400);
  tiltServo.write(TILT_FLAT);
  delay(400);
  tiltServo.detach();

  analogSetAttenuation(ADC_11db);
  delay(800);
  oledMsg("READY", BIN_ID, "Scan QR in KRUX App");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(1000);
    return;
  }

  unsigned long now = millis();
  if (now - lastPollMs < POLL_INTERVAL_MS) {
    delay(50);
    return;
  }
  lastPollMs = now;

  WiFiClientSecure client;
  client.setCACert(API_ROOT_CA);

  HTTPClient http;
  String pollUrl = String(BIN_API_BASE_URL) + "/api/bin-poll?bin_id=" + String(BIN_ID);
  if (!http.begin(client, pollUrl)) {
    return;
  }
  http.addHeader("x-bin-api-key", BIN_API_KEY);
  int httpCode = http.GET();
  String body = httpCode == 200 ? http.getString() : "";
  http.end();

  if (httpCode != 200 || body.length() == 0) {
    return;
  }

  if (body.indexOf("\"handshake_connected\":true") >= 0) {
    oledBig("APP", "CONNECTED");
    delay(1200);
  }

  String sessionId = extractJsonString(body, "session_id");
  String material  = extractJsonString(body, "material");

  // Handle verified drop command only if this exact session hasn't already dropped
  if (sessionId.length() > 0 && material.length() > 0 && sessionId != lastProcessedSessionId) {
    oledMsg("INSERT PLASTIC", "Grade: " + material, "Drop within 15s");

    bool irTriggered = false;
    unsigned long waitStart = millis();
    while (millis() - waitStart < DROP_TIMEOUT_MS) {
      if (digitalRead(PIN_IR_SENSOR) == LOW) {
        irTriggered = true;
        break;
      }
      delay(40);
    }

    if (!irTriggered) {
      oledMsg("DROP TIMEOUT", "No object detected", "Try scanning again");
      lastProcessedSessionId = sessionId;
      delay(2000);
      oledMsg("READY", BIN_ID, "Scan QR in KRUX App");
      return;
    }

    int opticalAdc = getSmoothedOpticalReading();
    bool metalDetected = digitalRead(PIN_INDUCTIVE) == HIGH;

    int angle = targetAngleForMaterial(material);
    oledMsg("SORTING...", "Material: " + material, "Angle: " + String(angle));
    actuateChute(angle);

    if (postDropConfirmation(sessionId, true, opticalAdc, metalDetected)) {
      lastProcessedSessionId = sessionId;
      oledBig("VERIFIED", material);
    } else {
      oledMsg("SYNC ERROR", "Retry check", sessionId.substring(0, 8));
    }

    delay(2000);
    oledMsg("READY", BIN_ID, "Scan QR in KRUX App");
  }
}
