import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {appendFileSync} from 'node:fs';
function progress(step){if(process.env.HUB_QA_PROGRESS_FILE)appendFileSync(process.env.HUB_QA_PROGRESS_FILE,step+'\n');}
if(process.env.GCLOUD_PROJECT!=='demo-hub-cambui'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:19099'||
 process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18080')throw Error('Somente emuladores locais');
test('browser records and recovers synthetic presenter video',{skip:process.env.HUB_QA_UI!=='true'||process.env.HUB_QA_LIVEKIT!=='true',timeout:360000},async()=>{
 const server=await chromium.launchServer({headless:true,executablePath:process.env.HUB_QA_BROWSER||undefined,
  args:['--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
 const browser=await chromium.connect(server.wsEndpoint());
 try{
  const context=await browser.newContext({permissions:['camera','microphone'],acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(35000);
  await page.route('**/api/live-video/token',async route=>{
   const response=await route.fetch(),data=await response.json();
   await route.fulfill({response,json:response.ok()?{...data,serverUrl:'ws://127.0.0.1:17880'}:data});
  });
  progress('login');await page.goto('http://127.0.0.1:3219/login',{waitUntil:'commit'});
  await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeEnabled({timeout:60000});
  await page.getByLabel('E-mail').fill('adminqa@example.invalid');
  await page.getByLabel('Senha').fill('Synthetic-QA-Password-2026!');
  await page.getByRole('button',{name:'Entrar',exact:true}).click({noWaitAfter:true});
  await page.waitForURL('**/admin',{waitUntil:'commit',timeout:60000});progress('admin');console.log('Gestor autenticado');
  await page.goto('http://127.0.0.1:3219/salas/sala-1/qaNativeSession',{waitUntil:'commit'});
  await page.getByRole('button',{name:'Entrar no vídeo nativo'}).click();
  await page.getByRole('button',{name:'Ativar câmera'}).waitFor();progress('connected');console.log('Vídeo nativo conectado');
  await page.getByRole('button',{name:'Ativar câmera'}).click();
  await page.getByLabel('Informei os participantes sobre a gravação e seu uso.').check();
  await page.getByRole('button',{name:'Iniciar gravação'}).click();
  await page.getByRole('button',{name:'Encerrar gravação'}).waitFor();progress('recording');console.log('Gravação iniciada');
  await page.waitForTimeout(7000);
  await page.getByRole('button',{name:'Encerrar gravação'}).press('Enter',{timeout:60000});
  await page.getByText('Gravação salva neste navegador.',{exact:false}).waitFor();progress('saved');console.log('Gravação salva');
  const libraryPage=await context.newPage();
  await libraryPage.goto('http://127.0.0.1:3219/admin/salas',{waitUntil:'domcontentloaded',timeout:90000});
  try{
   await libraryPage.getByRole('button',{name:'Gerenciar gravações'}).first().click({timeout:90000});
  }catch(error){
   console.error('Estado do painel sintético:',(await libraryPage.locator('body').innerText({timeout:5000}).catch(()=>'' )).slice(0,2500));
   throw error;
  }
  const downloadPromise=libraryPage.waitForEvent('download');
  await libraryPage.getByRole('button',{name:'Baixar',exact:true}).click();
  const download=await downloadPromise,stream=await download.createReadStream();
  const parts=[];for await(const part of stream)parts.push(part);
  const bytes=Buffer.concat(parts);
  assert.ok(bytes.length>1000);assert.deepEqual([...bytes.subarray(0,4)],[0x1a,0x45,0xdf,0xa3]);
 }finally{await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,2000))]);await Promise.race([server.kill().catch(()=>{}),new Promise(r=>setTimeout(()=>{server.process().kill();r();},3000))]);}
});
