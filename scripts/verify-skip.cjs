const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 const p=await b.newPage();
 await p.route('https://ome.tv/**',r=>r.fulfill({contentType:'text/html',body:'<body><div class="buttons__button start-button"><span data-tr="next">Suivant</span></div><div class="chat__messages"></div></body>'}));
 await p.goto('https://ome.tv/');
 await p.evaluate(()=>{
 const event={addListener(){},removeListener(){}};
 window.browser={runtime:{id:'test',onMessage:event},storage:{local:{get:async()=>({ometvGuardPreferences:{countryEnabled:true,targetCountries:['BR']}})},onChanged:{addListener:f=>window.change=f}}}
 window.before=[navigator.mediaDevices.getUserMedia,RTCPeerConnection,RTCRtpSender.prototype.replaceTrack]
 })
 await p.addScriptTag({path:'prebuilt/chrome-mv3/content-scripts/ome.js'})
 const results=await p.evaluate(async()=>{
 const btn=document.querySelector('.start-button'),chat=document.querySelector('.chat__messages')
 let hits=[],country
 btn.onclick=()=>hits.push(country)
 async function match(c){
 country=c
 chat.innerHTML='<div class="message system connection-established-message"><div class="message-bubble"><span data-tr="connection"></span><span class="tr-country" data-tr="'+c+'"></span></div></div>'
 await new Promise(r=>setTimeout(r,25))
 }
 for(const c of ['FR','FR','BR','RO','ES','BR'])await match(c)
 chat.replaceChildren()
 change({ometvGuardPreferences:{newValue:{countryEnabled:true,targetCountries:['ES']}}},'local')
 for(const c of ['ES','RO','BR','FR','ES','XX'])await match(c)
 btn.classList.add('disabled');await match('FR')
 const count=hits.length
 btn.classList.remove('disabled')
 await new Promise(r=>setTimeout(r,600))
 return [hits,count,before.every((v,i)=>v===[navigator.mediaDevices.getUserMedia,RTCPeerConnection,RTCRtpSender.prototype.replaceTrack][i])]
 })
 console.log(results)
 assert.deepEqual(results,[['FR','FR','RO','ES','RO','BR','FR','FR'],7,true])
 }finally{await b.close()}
})()
