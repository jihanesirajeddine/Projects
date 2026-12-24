"""Pont USB pour Liaison-Test. Ne pas lancer deux fois. Ctrl+C pour quitter."""
import re,json,time,sys
def parse(line):
    parts=line.strip().split(' | ')
    if len(parts)!=7 or not re.fullmatch(r'Libres [0-4]/4',parts[-1]):return
    cm=[]; states=[]
    for i,part in enumerate(parts[:6],1):
        m=re.fullmatch(fr'S{i} (?:(\d+\.\d+)cm|INVALIDE) ([OL?])',part)
        if not m:return
        val=float(m[1]) if m[1] else -1
        if val==-1 and m[2]!='?':return
        if val!=-1 and not 2<=val<=400:return
        cm.append(val); states.append(m[2])
    if states[:4].count('L')!=int(parts[-1][-3]):return
    out={'sensors/all':dict(distances=cm,states=states,source='usb')}
    if '?' not in states[:4]:
        n=states[:4].count('L')
        out['parking/status']=dict(places={f'P{i+1}':'free' if v=='L' else 'occupied' for i,v in enumerate(states[:4])},free_places=n,occupied_places=4-n)
    return out

import paho.mqtt.client as mqtt
def send(client,frame,broker_port=1883):
    if client is None or not client.is_connected():
        client=mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        client.connect_timeout=2
        client.connect('127.0.0.1',broker_port,keepalive=30)
        limit=time.monotonic()+2
        while not client.is_connected():
            if client.loop(timeout=.15)!=0 or time.monotonic()>limit:
                client.disconnect()
                raise OSError("Connexion MQTT indisponible")
    for k,v in frame.items():
        info=client.publish('smartparking2/demo/'+k,json.dumps(v),qos=1,retain=False)
        limit=time.monotonic()+2
        while not info.is_published():
            if info.rc or client.loop(timeout=.15)!=0 or time.monotonic()>limit:
                client.disconnect()
                raise OSError("Accuse MQTT absent")
    return client
def main():
    import serial
    port=sys.argv[1] if len(sys.argv)>1 else 'COM7'
    last=-100
    client=None
    total=0
    counts=[0]*6
    with serial.Serial(port,115200,timeout=1) as ser:
        print('Pont USB v2. Ne pas ouvrir le moniteur COM en parallele. Ctrl+C pour quitter.')
        try:
            while True:
                if client and client.loop(timeout=0)!=0:
                    client.disconnect()
                    client=None
                if ser.in_waiting>900:ser.reset_input_buffer()
                line=ser.readline().decode('ascii','ignore').strip()
                if line.startswith(("BILAN S2 ", "BILAN S3 ", "BILAN S4 ", "SMART PARKING SP34", "ERREUR PWM")): print(line)
                if 'Brownout' in line:sys.exit('Chute de tension. Verifier alimentation et cable.')
                if '[TEST] Demande WiFi' in line or '[MQTT] connecte' in line:sys.exit('Wi-Fi actif. Arret du pont pour eviter les doublons.')
                frame=parse(line)
                if not frame or time.monotonic()-last<2:continue
                last=time.monotonic()
                total+=1
                for i,x in enumerate(frame['sensors/all']['distances']):counts[i]+=int(x>=2)
                if total==10:
                    print('Distances valides :',' | '.join(f'S{i+1} {x}/10' for i,x in enumerate(counts)))
                    total=0
                    counts=[0]*6
                try:
                    client=send(client,frame)
                except (OSError,RuntimeError,ValueError) as e:
                    print('Verifier Mosquitto sur 127.0.0.1:1883.',e)
                    if client:client.disconnect()
                    client=None
                    ser.reset_input_buffer()
                    continue
                print('MQTT OK |',line,'|','bilan publie' if 'parking/status' in frame else 'bilan incomplet')
        finally:
            if client:client.disconnect()
if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
    except ImportError:sys.exit('Installer pyserial et paho-mqtt 2.x')
    except OSError as e:sys.exit('Verifier le port USB. '+str(e))
