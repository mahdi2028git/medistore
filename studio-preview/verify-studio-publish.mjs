import assert from 'node:assert/strict'
const { chromium }=await import(process.env.PLAYWRIGHT_MODULE)
const base='https://127.0.0.1:8799'
const testBranch='cms-publish-verification'
const expectedFile='studio-preview/content/index.md'
const marker='Meditoos Studio publication verification '+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--ignore-certificate-errors']})
try{
  const ctx=await b.newContext({viewport:{width:1366,height:900},ignoreHTTPSErrors:true})
  await ctx.addCookies([{name:'__Host-meditoos-cms',value:process.env.CMS_TEST_SESSION,url:base,secure:true,httpOnly:true},{name:'studio-session',value:process.env.STUDIO_TEST_SESSION,url:base,secure:true,httpOnly:true},{name:'studio-session-check',value:'true',url:base,secure:true}])
  const page=await ctx.newPage()
  let branchWrite=false
  const safe=s=>String(s||'').replace(/github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+/g,'[REDACTED]').slice(0,500)
  page.on('response',r=>{const u=new URL(r.url());if(u.hostname==='api.github.com') console.log('GitHub response',r.request().method(),u.pathname,r.status())})
  page.on('requestfailed',r=>{const u=new URL(r.url());if(u.hostname==='api.github.com')console.log('GitHub request failed',r.method(),u.pathname,safe(r.failure()?.errorText))})
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()), method=route.request().method()
    if(url.hostname==='127.0.0.1')return route.continue()
    if(url.hostname!=='api.github.com')return route.abort()
    if(method==='OPTIONS')return route.continue()
    if(url.pathname==='/user'||url.pathname==='/user/emails')return method==='GET'?route.continue():route.abort()
    const prefix='/repos/mahdi2028git/medistore'
    if(!url.pathname.startsWith(prefix+'/'))return route.abort()
    const path=url.pathname.slice(prefix.length)
    if(method==='GET')return route.continue()
    if(method==='OPTIONS')return route.continue()
    if(method==='POST'&&path==='/git/trees'){
      const body=route.request().postDataJSON()
      if(!Array.isArray(body.tree)||!body.tree.length||body.tree.some(x=>x.path!==expectedFile)){
        console.log('Blocked unexpected Git tree paths',JSON.stringify((body.tree||[]).map(x=>safe(x.path))))
        return route.abort()
      }
      return route.continue()
    }
    if(method==='POST'&&['/git/blobs','/git/commits'].includes(path))return route.continue()
    if(method==='PATCH'&&path==='/git/refs/heads/'+testBranch){
      branchWrite=true
      return route.continue()
    }
    return route.abort()
  })
  const response=await page.goto(base+'/?studio=1',{waitUntil:'domcontentloaded'})
  assert.equal(response.status(),200)
  await page.waitForFunction(()=>Boolean(window.useStudioHost?.()?.repository),{},{timeout:45000})
  const branch=await page.evaluate(()=>window.useStudioHost().repository.branch)
  assert.equal(branch,testBranch,'Studio must use disposable verification branch')
  const studio=page.locator('nuxt-studio')
  const editor=studio.locator('.tiptap[contenteditable="true"]').first()
  await editor.waitFor({state:'visible',timeout:45000})
  await editor.locator('p').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' '+marker)
  await page.waitForFunction(m=>document.querySelector('nuxt-studio')?.shadowRoot?.querySelector('.tiptap')?.textContent?.includes(m),marker,{timeout:15000})
  console.log('Draft text entered; locating native review link')
  const review=studio.locator('a,button').filter({hasText:/Review/}).first()
  await review.click({timeout:30000})
  await studio.getByPlaceholder('Commit message',{exact:true}).fill('Verify isolated Studio publishing',{timeout:30000})
  await studio.getByRole('button',{name:'Publish',exact:true}).click({timeout:30000})
  try{
    await studio.getByText('Changes Published',{exact:true}).waitFor({state:'visible',timeout:40000})
  }catch(e){
    // Never expose request headers or session data. Print only visible review/error labels.
    const labels=await studio.evaluate(el=>Array.from(el.shadowRoot?.querySelectorAll('button,h1,h2,h3,p,[role=alert]')||[]).map(n=>(n.textContent||'').trim()).filter(Boolean).slice(0,45))
    console.log('Native review visible labels',JSON.stringify(labels.map(safe)))
    throw e
  }
  assert.ok(branchWrite,'Studio did not update verification branch')
  console.log('Native Studio review and publish succeeded on the verification branch')
  await ctx.close()
}finally{await b.close()}
const r=await fetch('https://api.github.com/repos/mahdi2028git/medistore/contents/'+expectedFile+'?ref='+testBranch,{headers:{Authorization:'Bearer '+process.env.STUDIO_PAT,Accept:'application/vnd.github+json'}})
assert.ok(r.ok,'GitHub verification file response '+r.status)
const j=await r.json()
assert.ok(Buffer.from(j.content,'base64').toString('utf8').includes(marker),'Published content not found in verification branch')
console.log('GitHub confirmed the exact marker in the published Markdown; main was not touched')
