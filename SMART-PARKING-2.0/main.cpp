#include <Arduino.h>
#include <ESP32Servo.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <Preferences.h>

// Maquette de table uniquement. Tester sans bras avant montage.
// Les impulsions sont en microsecondes. Inverser la paire si besoin.
constexpr int FERME_E=1000, OUVERT_E=2000;
constexpr int FERME_S=2000, OUVERT_S=1000;
// SMART PARKING 2.0 - SP34 USB - carte ESP32 DevKit classique.
// Profil 0 : dernier schema RX2/VP et TX2/VN.
// Profil 1 : seulement si les deux fils de S3 arrivent sur GPIO32/33.
// Profil 2 : S3 32/33 et S4 18/19, seulement apres recablage volontaire.
// Les six ECHO restent proteges par leurs diviseurs 1 kOhm / 2 kOhm.
constexpr int PROFIL = 2;
static_assert(PROFIL>=0 && PROFIL<=2,"Profil inconnu");
constexpr int trig[]={13,14,PROFIL==0?16:32,PROFIL==2?18:17,23,25};
constexpr int echoPin[]={34,35,PROFIL==0?36:33,PROFIL==2?19:39,27,26};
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
  // Format strict de pont_usb_v2.py, meme si le parking est plein.
  Serial.printf("Libres %d/4\n",availableCount);
  if(occupiedCount==4)Serial.println("PARKING PLEIN");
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
  if(c=='h')Serial.println("USB | d bilan | e entree | s sortie | m manuel | a auto | b seuils S5/S6 temporaires | 1..6 puis v vide et c voiture");
}


// Une seule emission par tour de lecture. Compteurs independants des seuils.
struct Stats {
  unsigned good=0, high=0, missing=0, stuck=0, shortEcho=0, longEcho=0;
  void print(int k) const {
    Serial.printf("BILAN S%d GPIO %d/%d valides=%u/10 haut_avant=%u sans_montee=%u sans_descente=%u courts=%u longs=%u\n",
      k+1,trig[k],echoPin[k],good,high,missing,stuck,shortEcho,longEcho);
  }
};
Stats stats[6];
unsigned cycles=0;
bool verbose=true;

float measure(int k){
  Stats &s=stats[k];
  const int t=trig[k], e=echoPin[k];
  digitalWrite(t,LOW);
  delayMicroseconds(5);
  if(digitalRead(e)==HIGH){++s.high;return -1;}
  digitalWrite(t,HIGH);
  delayMicroseconds(12);
  digitalWrite(t,LOW);
  uint32_t start=micros();
  while(digitalRead(e)==LOW){
    if(micros()-start>=30000UL){++s.missing;return -1;}
  }
  start=micros();
  while(digitalRead(e)==HIGH){
    if(micros()-start>=45000UL){++s.stuck;return -1;}
  }
  float cm=(micros()-start)*0.01715f;
  if(cm<2){++s.shortEcho;return -1;}
  if(cm>400){++s.longEcho;return -1;}
  ++s.good;
  return cm;
}

void setup(){
  Serial.begin(115200);
  delay(450);
  Serial.printf("\nSMART PARKING SP34 USB | profil %d\n",PROFIL);
  for(int i=0;i<6;i++){
    pinMode(trig[i],OUTPUT);
    digitalWrite(trig[i],LOW);
    pinMode(echoPin[i],INPUT);
    Serial.printf("S%d TRIG=%d ECHO=%d\n",i+1,trig[i],echoPin[i]);
  }
  Wire.begin(21,22);
  Wire.setTimeOut(40);
  Wire.beginTransmission(0x27);
  screen=Wire.endTransmission()==0;
  if(screen){lcd.init();lcd.backlight();row(0,"SMART PARKING SP34");}
  Serial.println(screen?"LCD 0x27 OK":"LCD 0x27 absent");
  // Espace separe pour conserver les anciens reglages intacts.
  storageOK=prefs.begin("sp34usb",false);
  if(storageOK && prefs.getBytesLength("seuils")==sizeof lim)
    prefs.getBytes("seuils",lim,sizeof lim);
  inGate.begin();delay(700);outGate.begin();
  command('h');
}

void loop(){
  static int i=0;
  static uint32_t lastPing=0;
  static bool manualEntry=false;
  while(Serial.available()){
    char c=Serial.read();
    if(c>='A' && c<='Z')c+='a'-'A';
    if(c=='d'){verbose=!verbose;Serial.println(verbose?"Bilans ON":"Bilans OFF");}
    else if(c=='e' && !capture)manualEntry=true;
    else if(c=='s' && capture)Serial.println("Calibrage en cours. Taper m pour annuler.");
    else command(c);
  }
  inGate.move();outGate.move();
  if(millis()-lastPing<85){delay(1);return;}
  lastPing=millis();
  r[i].update(measure(i),lim[i]);
  if(i==3){
    availableCount=occupiedCount=0;
    for(int j=0;j<4;j++){
      availableCount+=r[j].state=='L';
      occupiedCount+=r[j].state=='O';
    }
    if(manualEntry && !capture)command('e');
    manualEntry=false;
  }
  if(i==4)inGate.check(r[4],availableCount>0);
  if(i==5)outGate.check(r[5],true);
  if(++i==6){
    i=0;
    show();report();collect();
    if(++cycles==10){
      for(int j=0;j<6;j++){
        if(verbose)stats[j].print(j);
        stats[j]=Stats{};
      }
      cycles=0;
    }
  }
}
