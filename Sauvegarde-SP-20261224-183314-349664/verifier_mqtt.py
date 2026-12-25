#include <Arduino.h>
#include <ESP32Servo.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Preferences.h>

// Maquette de table uniquement. Tester sans bras avant montage.
// Les impulsions sont en microsecondes. Inverser la paire si besoin.
constexpr int FERME_E=1000, OUVERT_E=2000;
constexpr int FERME_S=2000, OUVERT_S=1000;
constexpr int trig[]={13,14,32,17,23,25}, echoPin[]={34,35,33,39,27,26};
constexpr uint32_t HOLD=5000;
LiquidCrystal_I2C lcd(0x27,20,4);
Preferences prefs;
bool screen, storageOK, automatic=true;
struct Limits {float nearCm,farCm;};
Limits lim[6]={{7,9},{7,9},{7,9},{7,9},{10,13},{10,13}};
struct Reading {
  float cm=-1;
  char state='?', pending='?';
  int count=0;
  void update(float x,Limits t){
    cm=x;
    if(!(x>=2 && x<=400)){state=pending='?';count=0;return;}
    char next=x<=t.nearCm?'O':x>=t.farCm?'L':'?';
    if(next=='?'){count=0;pending='?';if(state=='L')state='?';return;}
    if(next!=pending){count=0;pending=next;}
    if(next!=state)state='?';
    if(count<3)count++;
    if(count>=3)state=next;
  }
} r[6];
int availableCount=0, occupiedCount=0;
struct Gate{
  Servo motor;
  int pin,closed,raised,pos;
  bool up=false,ready=false;
  uint32_t last=0,since=0;
  Gate(int p,int c,int o):pin(p),closed(c),raised(o),pos(c){}
  void begin(){
    motor.setPeriodHertz(50);
    motor.attach(pin,1000,2000);
    ready=motor.attached();
    if(ready)motor.writeMicroseconds(pos);
    else Serial.printf("ERREUR PWM D%d\n",pin);
  }
  void open(){
    if(!ready){Serial.printf("D%d erreur PWM\n",pin);return;}
    if(up)Serial.printf("D%d deja commandee ouverte. Verifier le degagement.\n",pin);
    up=true; since=millis();
    Serial.printf("Ouverture D%d\n",pin);
  }
  void move(){
    uint32_t now=millis();
    if(!ready || now-last<20)return;
    last=now;
    int delta=(up?raised:closed)-pos;
    if(!delta)return;
    pos+=constrain(delta,-25,25);
    motor.writeMicroseconds(pos);
    if(up && pos==raised)since=now;
  }
  void check(const Reading &sensor,bool allowed){
    bool clear=sensor.state=='L' && sensor.count>=3;
    if(!up && pos!=closed && !clear){open();return;}
    if(!up && automatic && allowed && sensor.state=='O' && sensor.count>=3)open();
    if(up && pos==raised && clear && millis()-since>=HOLD){
      up=false;Serial.printf("Fermeture D%d\n",pin);
    }
  }
  const char *label(){return !ready?"ERR":up?"OUV":pos==closed?"FER":"MVT";}
} inGate(4,FERME_E,OUVERT_E),outGate(5,FERME_S,OUVERT_S);

void row(int n,const char *s){
  if(!screen)return;
  char line[21];snprintf(line,sizeof line,"%-20.20s",s);
  lcd.setCursor(0,n);lcd.print(line);
}
void show(){
  char line[64];
  row(0,occupiedCount==4?"   PARKING PLEIN":automatic?"SMART PARKING AUTO":"SMART PARKING MANUEL");
  snprintf(line,sizeof line,"P1:%c P2:%c P3:%c P4:%c",r[0].state,r[1].state,r[2].state,r[3].state);
  row(1,line);
  snprintf(line,sizeof line,"Libres:%d/4 Doute:%d",availableCount,4-occupiedCount-availableCount);
  row(2,availableCount?line:"ENTREE BLOQUEE");
  snprintf(line,sizeof line,"Ent:%s Sor:%s",inGate.label(),outGate.label());row(3,line);
}
void diagnostic(Gate &g,int i,bool allowed){
  const Reading &x=r[i];
  const char *reason=
    !g.ready?"ERREUR PWM":
    g.up && g.pos!=g.raised?"ouverture en cours":
    g.up && x.cm<0?"ouverte: fermeture suspendue, echo invalide":
    g.up && x.cm<lim[i].farCm?"ouverte: passage non degage":
    g.up && x.count<3?"ouverte: confirmation libre":
    g.up?"ouverte: temporisation":
    g.pos!=g.closed?"fermeture en cours":
    !allowed?"entree bloquee: aucune place libre confirmee":
    !automatic?"manuel: taper a":
    x.cm<0?"pas de mesure valide":
    x.cm>lim[i].nearCm?"attente vehicule":
    "confirmation presence";
  Serial.printf("D%d S%d %s | %.1f cm | seuils %.1f/%.1f | %d/3 | %s\n",
    g.pin,i+1,g.label(),x.cm,lim[i].nearCm,lim[i].farCm,x.count,reason);
}
void report(){
  Serial.println(automatic?"AUTO + MANUEL":"MANUEL");
  diagnostic(inGate,4,availableCount>0);
  diagnostic(outGate,5,true);
  for(int i=0;i<6;i++){
    Serial.printf("S%d ",i+1);
    if(r[i].cm<0)Serial.print("INVALIDE");
    else Serial.printf("%.1fcm",r[i].cm);
    Serial.printf(" %c | ",r[i].state);
  }
  Serial.printf("Libres %d/4 %s\n",availableCount,occupiedCount==4?"PARKING PLEIN":"");
}
// Calibrage individuel. Selectionner 1..6 puis v (vide) et c (voiture).
int chosen=0, sample=0;
char capture=0;
float samples[10],emptyMin[6]={};
bool saveChosen(){
  Limits saved[6]={{7,9},{7,9},{7,9},{7,9},{10,13},{10,13}};
  if(prefs.getBytesLength("seuils")==sizeof saved)prefs.getBytes("seuils",saved,sizeof saved);
  saved[chosen]=lim[chosen];
  return prefs.putBytes("seuils",saved,sizeof saved)==sizeof saved;
}
void collect(){
  if(!capture)return;
  samples[sample++]=r[chosen].cm;
  if(sample<10)return;
  char type=capture;capture=0;
  float lo=401, hi=0;
  for(float x:samples){if(x<lo)lo=x;if(x>hi)hi=x;}
  if(type=='v') emptyMin[chosen]=0;
  if(lo<2){Serial.println("Mesure invalide. Ajuster la cible et recommencer.");return;}
  Serial.printf("S%d plage %.1f a %.1f cm\n",chosen+1,lo,hi);
  if(type=='v'){emptyMin[chosen]=lo;Serial.println("Placer la voiture puis taper c.");return;}
  float gap=emptyMin[chosen]-hi;
  if(gap<3){Serial.println("Ecart insuffisant. Reorienter le capteur et refaire v puis c.");return;}
  // Seuils entre la voiture la plus lointaine et le fond le plus proche.
  // Limiter la portee pour ne pas englober l'allee si le fond est tres loin.
  float margin=min(3.0f,gap/3.0f);
  lim[chosen]={hi+margin,hi+2*margin};
  r[chosen]=Reading{};
  bool saved=storageOK && saveChosen();
  Serial.printf("S%d detection <= %.1f cm, libre >= %.1f cm, %s\n",chosen+1,lim[chosen].nearCm,lim[chosen].farCm,saved?"sauvegarde":"RAM uniquement");
}
void command(char c){
  if(c>='A' && c<='Z')c+='a'-'A';
  if(c=='m'){automatic=false;capture=0;Serial.println("Manuel");return;}
  if(c=='s'){outGate.open();return;}
  if(c=='a'){capture=0;}
  if(capture)return;
  if(c=='b'){
    for(int i=4;i<6;i++){lim[i]={10,13};r[i]=Reading{};emptyMin[i]=0;}
    Serial.println("S5/S6 seuils temporaires 10 et 13 cm. Taper a.");
    return;
  }
  if(c=='a'){automatic=true;Serial.println("Automatique + manuel");}
  if(c=='e'){
    if(availableCount>0)inGate.open();
    else Serial.println("ENTREE BLOQUEE");
  }
  if(c>='1' && c<='6'){chosen=c-'1';automatic=false;Serial.printf("S%d choisi. Mode manuel. Taper v a vide.\n",chosen+1);}
  if(c=='v'||c=='c'){
    if(inGate.up||outGate.up||inGate.pos!=inGate.closed||outGate.pos!=outGate.closed){
      Serial.println("Attendre la fermeture des bras.");return;
    }
    automatic=false;sample=0;capture=c;
    Serial.printf("S%d rester immobile pendant 10 cycles\n",chosen+1);
  }
  if(c=='h')Serial.println("e entree | s sortie | m manuel | a auto | b seuils S5/S6 temporaires | 1..6 puis v vide et c voiture");
}
#include <WiFi.h>
#include <mqtt_client.h>
#include <atomic>
#include "wifi_local.h"

// Telemetrie seule. Aucun abonnement aux commandes entrantes.
#define SP_BASE "smartparking2/demo/"
struct FrameSP {
  float cm[6];
  char state[6];
  bool entry,exit,automatic,ready;
  uint32_t stamp;
};
static QueueHandle_t latestSP=nullptr;
static std::atomic<bool> connectedSP{false};
static void onSP(void*,esp_event_base_t,int32_t id,void*){
  if(id==MQTT_EVENT_CONNECTED){
    connectedSP=true;
    Serial.println("[MQTT] connecte");
  }else if(id==MQTT_EVENT_DISCONNECTED){
    connectedSP=false;
    Serial.println("[MQTT] deconnecte, nouvelle tentative automatique");
  }
}
static void networkSP(void*){
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(SSID_SP,PASS_SP);
  uint32_t retry=millis(),last=0;
  bool wifi=false;
  esp_mqtt_client_handle_t client=nullptr;
  esp_mqtt_client_config_t cfg={};
  cfg.broker.address.uri=URI_SP;
  cfg.network.reconnect_timeout_ms=5000;
  cfg.session.keepalive=15;
  cfg.session.last_will.topic=SP_BASE "system/availability";
  cfg.session.last_will.msg="offline";
  cfg.session.last_will.msg_len=7;
  FrameSP f{};
  for(;;){
    vTaskDelay(pdMS_TO_TICKS(100));
    if(WiFi.status()!=WL_CONNECTED){
      wifi=false;
      if(millis()-retry>15000){
        Serial.println("[WiFi] hors ligne, verifier le reseau 2.4 GHz");
        WiFi.reconnect();retry=millis();
      }
      continue;
    }
    if(!wifi){wifi=true;Serial.printf("[WiFi] IP ESP32 %s\n",WiFi.localIP().toString().c_str());}
    if(!client){
      client=esp_mqtt_client_init(&cfg);
      if(!client || esp_mqtt_client_register_event(client,MQTT_EVENT_ANY,onSP,nullptr)!=ESP_OK ||
          esp_mqtt_client_start(client)!=ESP_OK){
        Serial.println("[MQTT] erreur initialisation, mode local");
        if(client)esp_mqtt_client_destroy(client);
        vTaskDelete(nullptr);return;
      }
    }
    if(!connectedSP || millis()-last<2000)continue;
    if(xQueueReceive(latestSP,&f,0)!=pdTRUE || millis()-f.stamp>1500)continue;
    last=millis();
    char buf[320];
    auto send=[&](const char *topic){
      return esp_mqtt_client_publish(client,topic,buf,0,0,0)>=0;
    };
    snprintf(buf,sizeof buf,"{\"distances\":[%.2f,%.2f,%.2f,%.2f,%.2f,%.2f],\"states\":[\"%c\",\"%c\",\"%c\",\"%c\",\"%c\",\"%c\"]}",
      f.cm[0],f.cm[1],f.cm[2],f.cm[3],f.cm[4],f.cm[5],
      f.state[0],f.state[1],f.state[2],f.state[3],f.state[4],f.state[5]);
    bool ok=send(SP_BASE "sensors/all");
    int known=0,freeCount=0;
    for(int j=0;j<4;j++){known+=f.state[j]!='?';freeCount+=f.state[j]=='L';}
    if(known==4){
      auto status=[&](int j){return f.state[j]=='L'?"free":"occupied";};
      snprintf(buf,sizeof buf,"{\"places\":{\"P1\":\"%s\",\"P2\":\"%s\",\"P3\":\"%s\",\"P4\":\"%s\"},\"free_places\":%d,\"occupied_places\":%d}",status(0),status(1),status(2),status(3),freeCount,4-freeCount);
      ok&=send(SP_BASE "parking/status");
    }
    if(f.ready){
      snprintf(buf,sizeof buf,"{\"entry\":\"%s\",\"exit\":\"%s\",\"mode\":\"%s\"}",f.entry?"OPEN":"CLOSED",f.exit?"OPEN":"CLOSED",f.automatic?"AUTO":"MANUAL");
      ok&=send(SP_BASE "barriers/status");
    }
    Serial.printf("[MQTT] %s | places confirmees %d/4 | %s\n",ok?"envoi local OK":"erreur envoi",known,known==4?"parking publie":"parking en attente");
  }
}
static void startSP(){
  if(!strcmp(SSID_SP,"NOM_DU_WIFI")){Serial.println("Configurer wifi_local.h");return;}
  latestSP=xQueueCreate(1,sizeof(FrameSP));
  if(!latestSP || xTaskCreate(networkSP,"spwifi",8192,nullptr,1,nullptr)!=pdPASS)
    Serial.println("[WiFi] erreur memoire, mode local");
}
static void snapshotSP(){
  if(!latestSP || capture)return;
  FrameSP f{};
  for(int j=0;j<6;j++){f.cm[j]=r[j].cm;f.state[j]=r[j].state;}
  f.entry=inGate.up||inGate.pos!=inGate.closed;
  f.exit=outGate.up||outGate.pos!=outGate.closed;
  f.ready=inGate.ready&&outGate.ready;
  f.automatic=automatic; f.stamp=millis();
  xQueueOverwrite(latestSP,&f);
}

void setup(){
  Serial.begin(115200);
  for(int i=0;i<6;i++){pinMode(trig[i],OUTPUT);digitalWrite(trig[i],LOW);pinMode(echoPin[i],INPUT);}
  Wire.begin(21,22);Wire.beginTransmission(0x27);screen=Wire.endTransmission()==0;
  if(screen){lcd.init();lcd.backlight();row(0,"SMART PARKING");}
  storageOK=prefs.begin("spmaquette",false);
  if(storageOK && prefs.getBytesLength("seuils")==sizeof lim)prefs.getBytes("seuils",lim,sizeof lim);
  inGate.begin();delay(700);outGate.begin();
  command('h');
  startSP();
}
void loop(){
  static int i=0;
  static uint32_t lastPing=0;
  static bool manualEntry=false;
  while(Serial.available()){
    char c=Serial.read();
    if((c=='e'||c=='E') && !capture)manualEntry=true;
    else command(c);
  }
  inGate.move();outGate.move();
  if(millis()-lastPing<70){delay(1);return;}
  lastPing=millis();
  digitalWrite(trig[i],HIGH);delayMicroseconds(10);digitalWrite(trig[i],LOW);
  float x=pulseIn(echoPin[i],HIGH,30000UL)*0.01715f;
  r[i].update(x>=2 && x<=400?x:-1,lim[i]);
  if(i==4)inGate.check(r[4],availableCount>0);
  if(i==5)outGate.check(r[5],true);
  if(++i==4){
    availableCount=occupiedCount=0;
    for(int j=0;j<4;j++){availableCount+=r[j].state=='L';occupiedCount+=r[j].state=='O';}
    if(manualEntry){command('e');manualEntry=false;}
  }
  if(i==6){i=0;snapshotSP();collect();show();report();}
}
