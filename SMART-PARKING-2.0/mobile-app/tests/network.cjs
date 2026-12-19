const assert=require('node:assert/strict'),os=require('node:os');
const iface=ip=>[{family:'IPv4',address:ip,internal:false}];
os.networkInterfaces=()=>({'VirtualBox Host-Only':iface('192.168.56.1'),'VMware':iface('192.168.171.1'),'Wi-Fi':iface('10.63.183.16')});
const lan=require('../connecter.cjs');
assert.equal(lan(),'10.63.183.16');
console.log('Wi-Fi OK');
