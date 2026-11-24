'use strict';
// Deploy-only envelope: the dedicated GAS URL is not a credential, but
// keep even its identifier out of public Actions logs and job outputs.
const crypto=require('node:crypto'),fs=require('node:fs');
const tag='zs-native-receipt-deployment-v1';
const keypair=seed=>{
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))throw Error('RECEIPT_SEED_INVALID');
 const e=crypto.createECDH('prime256v1');
 e.setPrivateKey(crypto.createHmac('sha256',seed).update(tag).digest());return e;
};
const derive=(e,pub)=>crypto.createHash('sha256').update(tag).update(e.computeSecret(pub)).digest();
const validUrl=u=>typeof u==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(u);
function seal(pub,url){
 if(!/^[a-f0-9]{130}$/.test(pub)||!validUrl(url))throw Error('RECEIPT_DISCOVERY_INVALID');
 const e=crypto.createECDH('prime256v1');e.generateKeys();
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',derive(e,Buffer.from(pub,'hex')),iv);
 c.setAAD(Buffer.from(tag));const ct=Buffer.concat([c.update(url,'utf8'),c.final()]);
 return [e.getPublicKey('hex'),iv.toString('hex'),ct.toString('hex'),c.getAuthTag().toString('hex')].join('.');
}
function open(seed,capsule){
 if(typeof capsule!=='string'||!/^[a-f0-9]{130}\.[a-f0-9]{24}\.[a-f0-9]{100,500}\.[a-f0-9]{32}$/.test(capsule))throw Error('RECEIPT_CAPSULE_INVALID');
 const [pub,iv,ct,auth]=capsule.split('.').map(x=>Buffer.from(x,'hex'));
 const d=crypto.createDecipheriv('aes-256-gcm',derive(keypair(seed),pub),iv);d.setAAD(Buffer.from(tag));d.setAuthTag(auth);
 const url=Buffer.concat([d.update(ct),d.final()]).toString('utf8');if(!validUrl(url))throw Error('RECEIPT_DISCOVERY_INVALID');return url;
}
const receiptKey=seed=>crypto.createHmac('sha256',seed).update('zs-app-stage-receipt-gas-v1').digest('hex');
function publicCommitment(seed){return crypto.createHash('sha256').update('zs-receipt-bootstrap-v1\n'+receiptKey(seed)).digest('hex');}
if(require.main===module){try{
 if(process.argv[2]==='public'){const seed=process.env.ZS_APP_STAGE_KEY_SEED;fs.appendFileSync(process.env.GITHUB_OUTPUT,'public_key='+keypair(seed).getPublicKey('hex')+'\npublic_commitment='+publicCommitment(seed)+'\n');}
 else if(process.argv[2]==='seal'){const id=fs.readFileSync(process.argv[3],'utf8').trim();fs.appendFileSync(process.env.GITHUB_OUTPUT,'capsule='+seal(process.env.RECEIPT_PUBLIC_KEY,'https://script.google.com/macros/s/'+id+'/exec')+'\n');}
 else throw Error();
}catch{console.error('RECEIPT_DISCOVERY_NO_GO');process.exitCode=1;}}
module.exports={keypair,seal,open,receiptKey,publicCommitment,validUrl};
