using System;
using System.IO;
using System.Threading.Tasks;
using System.Drawing;
using Microsoft.Web.WebView2.Core;

sealed partial class Bookrest {
    string scanFixture;
    async Task<string> Js(string script) {
        string result=await web.ExecuteScriptAsync(script);
        File.AppendAllText(Path.Combine(home,"results.txt"),script+" => "+result+"\n");
        return result;
    }
    async Task Check(string test) {
        if (await Js("Boolean("+test+")")!="true")throw new Exception("Failed "+test);
    }
    async Task Shot(string tag) {
        await Task.Delay(400);
        using(var output=File.Create(Path.Combine(home,tag+".png")))
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
    }
    async Task WaitJs(string condition) {
        for(int i=0;i<70;i++){
            if(await web.ExecuteScriptAsync("Boolean("+condition+")")=="true")return;
            await Task.Delay(100);
        }
        await Js("[errors,document.getElementById('notice')?.textContent,document.getElementById('status').textContent, audio.error?.message, audio.src]");
        await Check(condition);
    }
    async Task ServiceTest(string kind,string address) {
        if(kind=="drive") sources.DemoDrive(address);
        await Js("connections()");
        if(kind=="drive"){
            await WaitJs("document.querySelector('[data-do=browse][data-id=drive]')");
            await Shot("sources");
            await Js("document.querySelector('[data-do=browse][data-id=drive]').click()");
        }else{
            await WaitJs("document.querySelector('[data-do=configure][data-id="+kind+"]')");
            await Js("document.querySelector('[data-do=configure][data-id="+kind+"]').click()");
            await Js("$('auth').server.value='"+address+kind+"';$('auth').user.value='guest';$('auth').pass.value='test';$('auth').requestSubmit()");
        }
        if(kind!="drive"){
            await WaitJs("document.querySelector('[data-do=enter]')");
            await Js("document.querySelector('[data-do=enter]').click()");
        }
        await WaitJs("document.querySelector('[data-do=stream]')");
        await Js("document.querySelector('[data-do=stream]').click()");
        await WaitJs("current()?.remote&&!current().offline&&!audio.paused&&audio.currentTime>0.1");
        if(kind=="abs")await Check("current().narrator==='Wren Scott, C. Banks'");
        await Js("seek("+(kind=="drive"?"290":"6")+")");
        await WaitJs("!audio.seeking&&!audio.paused&&audio.currentTime>"+(kind=="drive"?"290":"6"));
        await Js("audio.pause();offline(current()).then(()=>call('disconnect',{kind:'"+kind+"'})).then(()=>start(current())).catch(e=>errors.push(e.message))");
        await WaitJs("current().offline&&!audio.paused&&audio.src.startsWith('file:')&&audio.currentTime>6");
        await Js("audio.pause()");
    }
    async Task UpdateTest() {
        await WaitJs("!updateTask");
        await Js("$('settings').click();$('updates').click()");
        foreach(string mode in new[]{"draft","preview","missing","limited"}){
            updates.Scenario=mode;
            await Js("$('updateAction').click()");
            await WaitJs("!updateTask && updateError && !updateInfo.available");
        }
        await Check("updateError.includes('request limit')");
        foreach(string mode in new[]{"same","older"}){
            updates.Scenario=mode;
            await Js("$('updateAction').click()");
            await WaitJs("!updateTask && !updateError && !updateInfo.available");
        }
        await Shot("update-current");
        foreach(string mode in new[]{"redirect","wrong","valid"}){
            updates.Scenario=mode;
            await Js("($('recheck')||$('updateAction')).click()");
            await WaitJs("!updateTask && updateInfo.available && updateInfo.latest==='1.10.0' && !dialog.querySelector('.releaseText i')");
            if(mode=="valid"){
                await Shot("update-available");
                await Js("dialog.close();state.autoUpdates=true;updateInfo.available=false;startUpdates(updateInfo)");
                await WaitJs("!updateTask && updateInfo.available && !dialog.open");
                await Js("$('settings').click();$('updates').click()");
            }
            await Js("$('updateAction').click()");
            await WaitJs("!updateTask");
            if(mode=="redirect")await Check("!updateInfo.prepared && updateError.includes('302')");
            if(mode=="wrong")await Check("!updateInfo.prepared && updateError.includes('SHA-256')");
        }
        await Check("updateInfo.prepared && !updateError");
        await Shot("update-verified");
        updates.Launch(); // TEST builds verify the staged file without executing it.
        if(File.ReadAllText(Path.Combine(data,"Updates","Pagewave-1.10.0-Setup-x64.exe"))!="inert Pagewave test installer")throw new Exception("Incorrect update file");
        await Js("$('autoCheck').click()");
        await Check("!state.autoUpdates");
        await Js("dialog.close();$('status').hidden=true");
        File.AppendAllText(Path.Combine(home,"results.txt"),"UPDATES PASS\n");
    }
    async Task BookcaseTest(){
        ClientSize=new Size(1260,840);
        await Task.Delay(200);
        await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);delete state.bookcase;window.hero=state.books.find(b=>b.title.includes('Glasshouse'));hero.rating=6;state.books.find(b=>b.title==='Kingfisher').fav=true;navigate('case');$('status').hidden=true;window.caseClick=action=>document.querySelector('[data-do=case'+action+']').click()");
        await WaitJs("onCase(hero.id) && document.querySelectorAll('.cabinet .face').length===2");
        await Js("window.placeTitles=(row,titles,format)=>{caseClick('Add');$('caseTarget').value=row;$('caseFormat').value=format;for(const label of $('pickList').querySelectorAll('label'))if(titles.includes(label.querySelector('strong').textContent))label.querySelector('input').click();$('placeBooks').click()};placeTitles(0,['The Last Harbour','The Mapmakers','To the Lighthouse'],'spine');placeTitles(0,['Salt & Stone'],'face');placeTitles(1,['The Lost Coast','The Very Long Night and Other Stories'],'mix')");
        await Check("document.querySelectorAll('.caseItem.spine').length===4");
        await Js("caseClick('Add');$('pickArt').click();$('caseTarget').value=1");
        await Shot("decor");
        await Js("document.querySelector('[data-art=globe]').click();caseClick('Arrange');caseArea.scrollTop=0");
        var coords=json.Deserialize<int[]>(await web.ExecuteScriptAsync("['.caseItem.plant','.caseItem.print'].flatMap(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.left+r.width/3),Math.round(r.top+25)]})"));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mousePressed",button="left",buttons=1,clickCount=1,x=coords[0],y=coords[1]}));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseMoved",button="left",buttons=1,x=coords[0]+10,y=coords[1]}));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseMoved",button="left",buttons=1,x=coords[2],y=coords[3]}));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseReleased",button="left",buttons=0,clickCount=1,x=coords[2],y=coords[3]}));
        await Check("state.bookcase.rows[1].items[0].kind==='plant' && !document.querySelector('.caseGhost')");
        await Js("caseClick('Undo');document.querySelector('.caseItem.face').click();caseClick('Turn')");
        await Check("caseSelected().kind==='spine'");
        await Js("caseClick('Turn');window.adjustCase=v=>{$('caseScale').value=v;$('caseScale').dispatchEvent(new Event('input'));$('caseScale').dispatchEvent(new Event('change'))};adjustCase(120);window.pinned=selectedKey;caseClick('Down');caseClick('Up');caseClick('Remove');caseClick('Undo')");
        await Check("caseSelected().size===120 && document.querySelector('.caseItem.picked')");
        await Js("caseClick('New')");
        await Check("state.bookcase.rows.length===3");
        await Js("caseClick('DeleteRow');caseArea.scrollTop=0;caseClick('Add');$('pickArt').click();document.querySelector('[data-art=photo]').click()");
        dynamic doc=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.getDocument","{}"));
        string query=json.Serialize(new {nodeId=doc["root"]["nodeId"], selector="#framePhoto"});
        dynamic picker=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.querySelector",query));
        await web.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",json.Serialize(new {nodeId=picker["nodeId"],files=new[]{Path.Combine(home,"mini.png")}}));
        await WaitJs("document.querySelector('.pictureFrame img')?.naturalWidth>0");
        await Js("caseClick('Remove');caseArea.scrollTop=0;document.querySelector('.caseItem.face').click()");
        await Shot("arrange");
        await Js("caseClick('Style');$('wood').value='oak';$('wood').dispatchEvent(new Event('change'));$('caseHome').click();adjustCase(95)");
        await Check("state.bookcase.home && state.bookcase.wood==='oak' && state.bookcase.scale===95");
        await Shot("oak");
        await Js("$('wood').value='walnut';$('wood').dispatchEvent(new Event('change'));caseClick('Style');caseArea.scrollTop=0");
        await Shot("bookcase");
        await Js("document.querySelector('.caseItem.spine').click()");
        await Check("dialog.open && dialog.querySelector('.detail')");
        await Js("dialog.close()");
        ClientSize=new Size(840,580);
        await Task.Delay(200);
        await Check("caseArea.scrollWidth<=caseArea.clientWidth && caseArea.querySelectorAll('.casePlank').length>=2");
        await Shot("bookcase-small");
        await Js("saved();errors");
        await Check("!errors.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"BOOKCASE PASS\n");
    }
    async Task ChapterTest(){
        await Check("!state.chapterTime && !timeMode.hidden && audio.paused && Number(scrubber.max)>41");
        await Js("window.beforeClock=testBook.pos;timeMode.click()");
        await Check("state.chapterTime && audio.paused && testBook.pos===beforeClock && timeMode.textContent==='Ch. 2/2' && Math.abs(Number(scrubber.max)-30)<.1 && $('elapsed').textContent==='00:00'");
        await Js("scrubber.value=5.5;scrubber.dispatchEvent(new Event('input'))");
        await Check("$('elapsed').textContent==='00:05' && $('remaining').textContent==='−00:25' && testBook.pos===beforeClock");
        await Js("scrubber.dispatchEvent(new Event('change'))");
        await WaitJs("audio.paused && !audio.seeking && Math.abs(audio.currentTime-17.5)<.1 && Math.abs(testBook.pos-17.5)<.1");
        await Js("timeMode.click()");
        await Check("timeMode.textContent==='Book' && Math.abs(scrubber.valueAsNumber-17.5)<.1 && $('elapsed').textContent==='00:17'");
        await Js("timeMode.click();document.querySelector('[data-do=back]').click()");
        await WaitJs("!audio.seeking && timeMode.textContent==='Ch. 1/2' && Math.abs(testBook.pos-2.5)<.1 && Number(scrubber.max)===12");
        await Js("document.querySelector('[data-do=forward]').click()");
        await WaitJs("!audio.seeking && timeMode.textContent==='Ch. 2/2' && Math.abs(scrubber.valueAsNumber-5.5)<.1 && audio.paused");
        await Check("Array.from(document.querySelectorAll('#settings svg,.controls [data-do=back] svg,.controls [data-do=forward] svg')).every(s=>{const r=s.getBBox();return r.x>=1 && r.y>=1 && r.x+r.width<=23 && r.y+r.height<=23})");
        await Js("start(testBook,11.6)");
        await WaitJs("!audio.paused && timeMode.textContent==='Ch. 2/2' && scrubber.valueAsNumber<2");
        await Js("window.playingSource=audio;timeMode.click()");
        await Check("!audio.paused && audio===playingSource && !audio.seeking && timeMode.textContent==='Book' && scrubber.valueAsNumber>=12");
        await Js("timeMode.click()");
        await Check("!audio.paused && audio===playingSource && !audio.seeking && timeMode.textContent==='Ch. 2/2'");
        await Js("audio.pause();$('status').hidden=true");
        File.AppendAllText(Path.Combine(home,"results.txt"),"CHAPTER TIME PASS\n");
    }
    async Task CoverTest(){
        await Js("window.oldArt=testBook.cover;window.oldTitle=testBook.title;details(testBook);dialog.querySelector('[data-do=findCover]').click()");
        await Check("$('coverPanel') && dialog.querySelector('[name=title]').value===oldTitle && !$('coverResults').children.length && $('useCover').disabled");
        await Js("$('cancelCover').click()");
        await Check("!testBook.customCover && testBook.cover===oldArt");
        await Js("dialog.querySelector('[data-do=findCover]').click();dialog.querySelector('[name=title]').value='No results';dialog.querySelector('[name=author]').value='';$('coverSearch').click()");
        await WaitJs("$('coverStatus').textContent.includes('No covers')");
        await Js("dialog.querySelector('[name=title]').value='Slow search';$('coverSearch').click();$('cancelCover').click();dialog.querySelector('[data-do=findCover]').click()");
        await Js("dialog.querySelector('[name=title]').value='Glass & Snow';dialog.querySelector('[name=author]').value='A + B';$('coverSearch').click()");
        await WaitJs("$('coverResults').querySelector('button')");
        await WaitJs("$('coverResults').children.length===3 && $('coverResults').lastChild.querySelector('img')?.naturalWidth>0");
        await Check("!$('coverResults').querySelector('i') && $('useCover').disabled");
        await Js("$('coverResults').children[1].click()");
        await Check("!testBook.customCover && !$('useCover').disabled && $('coverResults').children[1].getAttribute('aria-pressed')==='true'");
        await Shot("cover-picker");
        await Js("$('useCover').click()");
        await WaitJs("testBook.customCover?.endsWith('/openlibrary-44.jpg') && dialog.querySelector('.chosenArt')?.naturalWidth>0");
        await Check("testBook.title===oldTitle && testBook.cover===oldArt && !errors.length");
        await Js("dialog.close()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"COVERS PASS\n");
    }
    async Task SpeedTest(){
        await Js("window.speedPos=audio.currentTime;window.speedSource=audio;$('rate').click()");
        await Check("$('speedPanel').matches(':popover-open') && speedRange.min==='0.5' && speedRange.max==='2'");
        await Js("$('speedPresets').firstChild.click();$('slower').click()");
        await Check("audio.paused && audio.currentTime===speedPos && state.rate===.5 && audio.playbackRate===.5 && $('slower').disabled");
        await Js("$('speedPresets').lastChild.click();$('faster').click()");
        await Check("state.rate===2 && audio.defaultPlaybackRate===2 && $('faster').disabled");
        await Js("$('extendedSpeed').click();$('speedPresets').lastChild.click()");
        await Check("audio.playbackRate===3");
        await Js("$('extendedSpeed').click();$('slower').click()");
        await Check("state.rate===1.95 && audio.currentTime===speedPos");
        await Js("speedRange.value=1.35;speedRange.dispatchEvent(new Event('input'));speedRange.dispatchEvent(new Event('change'))");
        await Check("audio.playbackRate===1.35 && $('speedLeft').textContent.startsWith(duration((current().duration-current().pos)/1.35))");
        await Shot("speed");
        await Js("$('rate').click();playerAction('toggle')");
        await WaitJs("!audio.paused && !audio.seeking && audio.currentTime>speedPos");
        await Js("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'[',bubbles:true}))");
        await Check("audio===speedSource && !audio.paused && audio.playbackRate===1.3 && !audio.seeking && audio.currentTime>speedPos");
        await Js("audio.pause();$('rate').click();$('slower').click();$('rate').click()");
        await Check("state.rate===1.25 && !errors.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SPEED PASS\n");
    }
    async Task AppearanceTest(){
        await Js("state.allSort='rating';navigate('all');window.rootEl=document.documentElement;window.chooseLook=s=>dialog.querySelector('button[data-scheme='+s+']').click();$('customise').click()");
        await Check("dialog.open && dialog.querySelectorAll('button[data-scheme]').length===8 && rootEl.dataset.scheme==='Evergreen'");
        await Js("chooseLook('Coast');$('boards').click();$('coverSize').value=230;$('coverSize').dispatchEvent(new Event('input'));saved()");
        await Check("rootEl.dataset.scheme==='Coast' && state.look.scheme==='Evergreen' && state.look.boards && rootEl.classList.contains('noBoards') && document.querySelector('.grid .jacket').offsetWidth>=218");
        await Shot("look-small");
        await Check("$('lookPanel').scrollHeight<=$('lookPanel').clientHeight && $('boards').getBoundingClientRect().bottom<dialog.querySelector('.actions').getBoundingClientRect().top");
        await Js("dialog.querySelector('.secondary').click()");
        await WaitJs("!dialog.open && rootEl.dataset.scheme==='Evergreen' && !rootEl.classList.contains('noBoards')");
        ClientSize=new Size(1280,840);
        await Task.Delay(250);
        await Js("$('customise').click();chooseLook('Orchid');dialog.querySelector('[data-font=modern]').click();$('coverSize').value=175;$('coverSize').dispatchEvent(new Event('input'))");
        await Check("rootEl.dataset.tone==='dark' && $('lookPanel').scrollWidth<=$('lookPanel').clientWidth && rootEl.classList.contains('modern')");
        await Shot("colours");
        await Check("document.querySelector('aside').scrollHeight<=document.querySelector('aside').clientHeight");
        await Js("navigate('case')");
        await Shot("appearance-bookcase");
        await Js("navigate('all')");
        await Js("$('customColour').value='#110011';$('customColour').dispatchEvent(new Event('input'))");
        await Check("rootEl.style.getPropertyValue('--green')!=='#110011'");
        await Js("chooseLook('Midnight');$('customColour').value='#81c9ed';$('customColour').dispatchEvent(new Event('input'));$('boards').click();dialog.querySelector('form').requestSubmit()");
        await Check("state.look.scheme==='Midnight' && state.look.accent==='#81c9ed' && state.look.covers===175 && !state.look.boards && state.look.modern && state.theme==='sepia'");
        await Shot("midnight");
        await Js("$('customise').click();$('resetLook').click()");
        await Check("rootEl.dataset.scheme==='Evergreen' && $('boards').checked && $('coverSize').value==='157'");
        await Js("dialog.close()");
        await WaitJs("rootEl.dataset.scheme==='Midnight' && rootEl.classList.contains('noBoards')");
        await Js("navigate('stats')");
        await Check("document.documentElement.classList.contains('modern') && $('heading').scrollHeight<=$('heading').clientHeight && $('heading').clientHeight>=parseFloat(getComputedStyle($('heading')).fontSize)*1.4");
        await Shot("stats-dark");
        await Js("navigate('case')");
        await Check("state.bookcase.home && !errors.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"APPEARANCE PASS\n");
    }
    async Task JourneyTest(){
        await Js("state.allSort='series';navigate('all');window.yearNow=new Date().getFullYear();window.listed=()=>Array.from(document.querySelectorAll('#collection article'),a=>book(a.dataset.id))");
        await Js("$('narratorFilter').value='c. banks';render()");
        await Check("listed().length===1 && listed()[0].narrator==='Wren Scott, C. Banks'");
        await Js("navigate('all')");
        await Check("$('sort').value==='series' && listed().filter(b=>b.series===finishedBook.series).map(b=>b.volume).join()==='0.5,1,1,2,3,4'");
        await Js("details(testBook);dialog.querySelector('[data-do=options]').click();menu.querySelector('[data-do=edit]').click();dialog.querySelector('[name=narrator]').value='Jo Rivers';dialog.querySelector('form').requestSubmit()");
        await Check("testBook.narrator==='Jo Rivers'");
        await Js("$('narratorFilter').value='jo rivers';$('narratorFilter').dispatchEvent(new Event('change'))");
        await Check("listed().length===1 && listed()[0]===testBook");
        await Js("navigate('all');$('search').value='rivers';render()");
        await Check("listed().length===1 && listed()[0]===testBook");
        await Js("navigate('progress');window.hideMenu=()=>{document.querySelector('article[data-id='+CSS.escape(testBook.id)+'] .more').click()};hideMenu()");
        await Check("menu.querySelector('[data-do=hideProgress]') && !menu.querySelector('[data-do=remove]')");
        await Js("window.keepPos=testBook.pos;menu.querySelector('[data-do=hideProgress]').click()");
        await Check("book(testBook.id)===testBook && !listed().includes(testBook) && testBook.pos===keepPos && !testBook.done && !testBook.dnf && testBook.bookmarks.length===1");
        await Js("window.originalActivity=structuredClone(state.activity);$('settings').click()");
        await Check("$('settingsPanel').matches(':popover-open') && $('settingsPanel').querySelector('[data-do=connections]')");
        await Js("$('status').hidden=true");
        await Shot("settings");
        await Js("window.openTracking=()=>$('settingsPanel').querySelector('[data-do=tracking]').click();openTracking();$('countTime').click();dialog.querySelector('[data-do=resetStats]').click()");
        await Check("state.trackingPaused && dialog.querySelector('[name=pause]').checked");
        await Js("dialog.close()");
        await Check("Object.keys(state.activity.days).length>0");
        await Js("$('settings').click();openTracking();dialog.querySelector('[data-do=resetStats]').click();dialog.querySelector('form').requestSubmit();navigate('stats')");
        await Check("state.trackingPaused && !Object.keys(state.activity.days).length && !state.activity.earlier.length && state.activity.goals[yearNow].books===18 && finishedBook.done && testBook.pos===keepPos && $('activity').textContent.includes('0 distinct')");
        await Js("start(testBook)");
        await WaitJs("!audio.paused && !testBook.progressHidden && Library.inProgress(testBook) && testBook.pos>keepPos");
        await Js("audio.pause();completeBook(finishedBook);navigate('progress');hideMenu();menu.querySelector('[data-do=hideProgress]').click()");
        await Check("!Object.keys(state.activity.days).length && !Object.keys(state.activity.completed).length && audio.paused && testBook.progressHidden");
        await Js("state.activity=originalActivity;$('status').hidden=true;navigate('case');saved()");
        await Check("!errors.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"JOURNEY PASS\n");
    }
    async Task ScanTest(){
        // All saved folders and files in this build live under the isolated test profile.
        SaveFolders(new System.Collections.Generic.List<string>());
        scanFixture=Path.Combine(data,"Scan & listen #"+Guid.NewGuid().ToString("N"));
        string nested=Path.Combine(scanFixture,"Series","Book 1");
        Directory.CreateDirectory(nested);
        await Js("window.beforeScan=state.books.length;window.scanPos=current().pos;$('scan').click()");
        await WaitJs("!scanning && $('status').textContent.includes('No new audiobooks')");
        await Check("state.books.length===beforeScan && !$('scan').disabled");
        File.Copy(Path.Combine(home,"../fixtures/Kingfisher.mp3"),Path.Combine(nested,"New book.mp3"));
        scanFixture=null;
        await Js("$('scan').click()");
        await WaitJs("!scanning && state.books.length===beforeScan+1");
        await Check("state.books[0].tracks[0].name==='New book' && current().pos===scanPos");
        await Js("$('settings').click();$('settingsPanel').querySelector('[data-do=folders]').click()");
        await WaitJs("dialog.open && document.querySelectorAll('.scanRoot').length===1");
        await Js("$('folderList').querySelector('[data-do=scan]').click()");
        await WaitJs("!scanning && !dialog.open && $('status').textContent.includes('No new audiobooks')");
        await Check("state.books.length===beforeScan+1 && current().pos===scanPos && !errors.length");
        await Js("details(state.books[0]);dialog.querySelector('[data-do=options]').click();menu.querySelector('[data-do=remove]').click();dialog.querySelector('form').requestSubmit()");
        await Check("state.books.length===beforeScan && state.skipOnLaunch.length===1");
        File.Copy(Path.Combine(home,"../fixtures/Salt & Stone.mp3"),Path.Combine(nested,"Opening day.mp3"));
        // A library saved before the launch preference existed should opt in.
        await Js("delete state.scanOnLaunch;navigate('case');saved()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SCAN PASS\n");
    }
    async Task ScanOffTest(){
        await Task.Delay(450);
        await Check("!state.scanOnLaunch && !scanning && page==='case' && !state.books.some(b=>b.tracks[0].name==='Next visit')");
        await Js("$('settings').click();$('settingsPanel').querySelector('[data-do=folders]').click()");
        await WaitJs("dialog.open && document.querySelectorAll('.scanRoot').length===1");
        await Check("!$('scanOnLaunch').checked");
        await Js("$('folderList').querySelector('[data-do=scan]').click()");
        await WaitJs("!scanning && !dialog.open && state.books.some(b=>b.tracks[0].name==='Next visit')");
        await Check("state.books.some(b=>b.tracks[0].name==='New book') && !state.skipOnLaunch.length && state.books.filter(b=>b.tracks[0].name==='Opening day').length===1");
        await Js("$('settings').click();$('settingsPanel').querySelector('[data-do=folders]').click()");
        await WaitJs("dialog.open && document.querySelectorAll('.scanRoot').length===1");
        await Js("$('scanOnLaunch').click();$('folderList').querySelector('[data-forget]').click()");
        await WaitJs("!document.querySelector('.scanRoot') && $('folderList').querySelector('[data-do=scan]').disabled");
        await Check("$('scanOnLaunch').checked && state.books.some(b=>b.tracks[0].name==='New book')");
        await Js("dialog.close();$('status').hidden=true;scanFolders('startup')");
        await WaitJs("!scanning");
        await Check("$('status').hidden && !dialog.open && !$('scan').disabled");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SCAN OFF PASS\n");
    }
    async Task RunTests() {
        web.IsMuted=true;
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="scanOff"){
            await ScanOffTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="journey"){
            await Task.Delay(400);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));window.finishedBook=state.books.find(b=>b.title==='Kingfisher');navigate('stats')");
            await Shot("stats-dark");await JourneyTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="case"){
            await Task.Delay(350);await BookcaseTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="look"){
            await Task.Delay(400);
            await Js("window.errors=[];state.look=normaliseLook();applyLook();state.view='grid';state.theme='sepia';state.bookcase.home=true;render()");
            ClientSize=new Size(840,580);
            await Task.Delay(200);await AppearanceTest();Close();return;
        }
        if (Environment.GetCommandLineArgs().Length>1) {
            await Task.Delay(400);
            await WaitJs("!scanning && state.books.some(b=>b.tracks[0].name==='Opening day')");
            await Check("page==='case' && state.scanOnLaunch && !state.books.some(b=>b.tracks[0].name==='New book') && !dialog.open && !$('scan').disabled");
            await Js("$('status').hidden=true;scanFolders('startup')");
            await WaitJs("!scanning");
            await Check("$('status').hidden && state.books.filter(b=>b.tracks[0].name==='Opening day').length===1");
            await Js("$('settings').click();$('settingsPanel').querySelector('[data-do=folders]').click()");
            await WaitJs("dialog.open && document.querySelectorAll('.scanRoot').length===1");
            await Check("$('scanOnLaunch').checked");
            await Shot("launch-scan");
            await Js("$('scanOnLaunch').click();dialog.close()");
            await Check("!state.scanOnLaunch");
            File.Copy(Path.Combine(home,"../fixtures/Glasshouse #1.m4b"),Path.Combine(LibraryFolders()[0],"Next visit.m4b"));
            File.AppendAllText(Path.Combine(home,"results.txt"),"STARTUP SCAN PASS\n");
            await Check("page==='case' && state.bookcase.home && state.bookcase.scale===95 && document.querySelectorAll('.spine').length===4 && state.bookcase.rows.flatMap(r=>r.items).some(i=>i.size===120)");
            await Check("!state.autoUpdates && !updateTask && !updateError");
            await Check("state.rate===1.25 && audio.defaultPlaybackRate===1.25 && speedRange.value==='1.25'");
            await Check("state.chapterTime && timeMode.textContent==='Ch. 2/2' && Math.abs(scrubber.valueAsNumber-(current().pos-12))<.1");
            await Check("state.trackingPaused && current().progressHidden && current().narrator==='Jo Rivers' && state.allSort==='series'");
            await Check("state.look.scheme==='Midnight' && state.look.accent==='#81c9ed' && state.look.covers===175 && !state.look.boards && state.look.modern && document.documentElement.dataset.tone==='dark'");
            await Check("!state.autoNext && book(state.upNext[0]).title==='Solstice' && state.soundLevel===.25 && !mini && !sleepPlan");
            await Check("current().pos>=12 && state.books.some(b=>b.shelves.length===1) && audio.paused && current().reader.section===1");
            await Check("current().rating===6 && state.books.some(b=>b.dnf && b.rating===3)");
            await WaitJs("current().customCover?.endsWith('/openlibrary-44.jpg') && $('now').querySelector('.chosenArt')?.naturalWidth>0");
            await Js("details(current());dialog.querySelector('[data-do=findCover]').click();$('restoreCover').click()");
            await Check("!current().customCover && !dialog.querySelector('.chosenArt')");
            await Js("dialog.close()");
            await Check("current().bookmarks[0].note==='Return here' && state.theme==='sepia' && state.margin===32 && state.activity.goals[new Date().getFullYear()].books===18 && Object.keys(state.activity.days).length>0");
            await Js("playerAction('toggle')");
            await Task.Delay(700);
            await Check("audio.currentTime>12 && !audio.paused && audio.playbackRate===1.25");
            await Js("window.resumeWord=current().reader.word;openReader(current())");
            await WaitJs("reading && $('sectionSelect').value==='1' && !$('reader').hidden");
            await Js("[resumeWord,reading.page,reading.count,wordRect(resumeWord).left,leaf.getBoundingClientRect().left]");
            await Check("paged() && resumeWord>currentSection().start && reading.page===pageOf(resumeWord) && current().reader.word===resumeWord && !current().reader.follow");
            ClientSize=new Size(900,580);
            await WaitJs("reading.page===1 && reading.page===pageOf(resumeWord)");
            await Check("wordRect(resumeWord).left>=leaf.getBoundingClientRect().left && wordRect(resumeWord).right<=leaf.getBoundingClientRect().right");
            await Check("document.documentElement.dataset.tone==='light' && document.body.dataset.paper==='sepia'");
            await Js("appearance();dialog.querySelector('[data-theme=app]').click()");
            await Check("document.documentElement.dataset.tone==='dark' && document.body.dataset.paper==='app' && current().reader.word===resumeWord");
            await Shot("match-app");
            await Js("dialog.querySelector('[data-theme=sepia]').click();dialog.close();leaveReader()");
            await Check("document.documentElement.dataset.tone==='dark' && state.theme==='sepia'");
            File.AppendAllText(Path.Combine(home,"results.txt"),"REOPEN PASS\n");
            Close();
            return;
        }
        File.WriteAllText(Path.Combine(home,"results.txt"),"Running\n");
        await Task.Delay(450);
        await WaitJs("!scanning");
        await Js("delete state.bookcase;state.chapterTime=false;state.scanOnLaunch=true;state.skipOnLaunch=[];state.allSort='series';state.trackingPaused=false;page='all';state.look=normaliseLook();applyLook();configureSpeeds(false);setSpeed(1)");
        await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);state.books=[];state.shelves=[];state.current=null;state.view='grid';state.fontSize=21;state.readingMode='pages';state.sort='recent';state.activity={days:{},completed:{},goals:{},earlier:[]};state.margin=32;state.theme='paper';state.turns=true;render();updatePlayer()");
        if(Environment.GetEnvironmentVariable("TEST_PORT")!=null)await UpdateTest();
        await Js("state.upNext=[];state.autoNext=true;state.scene='off';state.volume=.85;state.bedBookmark=true;state.fadeSleep=true;render()");
        await Shot("empty");
        string folder=Path.GetFullPath(Path.Combine(home,"../fixtures"));
        dynamic document=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.getDocument","{}"));
        var query=json.Serialize(new { nodeId=document["root"]["nodeId"], selector="#files" });
        dynamic input=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.querySelector",query));
        var args=json.Serialize(new { nodeId=input["nodeId"], files=Directory.GetFiles(folder) });
        await web.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",args);
        for (int i=0;i<90 && await web.ExecuteScriptAsync("state.books.length")=="0";i++)await Task.Delay(160);
        await Task.Delay(600);
        await Js("errors");
        await Js("state.books.map(b=>[b.title,b.tracks.length,b.duration,b.cover])");
        await Check("state.books.length===9");
        await Check("Library.seriesGroups(state.books).some(g=>g.name==='The Islands'&&g.books.map(b=>b.volume).join()==='1,2,3,4')");
        await Check("state.books.find(b=>b.title==='Solstice').cover");
        await Import(new[]{folder},"auto");
        await Task.Delay(350);
        await Check("state.books.length===9 && $('status').textContent.includes('already')");
        await Js("window.finishedBook=state.books.find(b=>b.title==='Kingfisher');start(finishedBook,19.65)");
        await Task.Delay(1300);
        await Check("finishedBook.done && audio.paused && finishedBook.pos===finishedBook.duration");
        await Check("Object.keys(state.activity.completed).length===1 && Object.values(state.activity.days).reduce((a,b)=>a+b,0)<1");
        await Js("window.pickStars=n=>dialog.querySelector('[data-value='+CSS.escape(''+n)+']').click();window.abandoned=state.books.find(b=>b.title==='The Lost Coast');start(abandoned,7);details(abandoned)");
        await WaitJs("isPlaying(abandoned)");
        await Js("pickStars(1);pickStars(5);pickStars(0);");
        await Check("!abandoned.rating");
        await Js("pickStars(3);dialog.querySelector('.dnf').click();");
        await Check("audio.paused && abandoned.dnf && abandoned.pos>=7 && !abandoned.done && !filters[1][3](abandoned)");
        await Js("dialog.close();navigate('dnf')");
        await Check("document.querySelectorAll('article').length===1 && document.querySelector('.score').textContent==='3'");
        await Js("start(abandoned)");
        await WaitJs("isPlaying(abandoned)&&!abandoned.dnf");
        await Js("details(abandoned);dialog.querySelector('.dnf').click();dialog.close();navigate('all')");
        await Js("navigate('series');$('search').value='islands';render()");
        await Check("document.querySelector('.seriesList .primary').closest('article').dataset.id===state.books.find(b=>b.title==='The Mapmakers').id");
        await Shot("sequence");
        await Js("document.querySelector('.seriesQueue').click()");
        await Check("state.upNext.map(book).map(b=>b.volume).join()==='3,4'");
        await Js("dialog.querySelector('[data-do=moveLater]').click()");
        await Check("state.upNext.map(book).map(b=>b.volume).join()==='4,3'");
        await Js("dialog.querySelectorAll('[data-do=moveEarlier]')[1].click();$('queueSearch').value='solstice';$('queueSearch').dispatchEvent(new Event('input'));$('queueChoices').querySelector('button').click()");
        await Check("state.upNext.length===3 && book(state.upNext[2]).title==='Solstice'");
        await Js("$('status').hidden=true");
        await Shot("lineup");
        await Js("dialog.close()");
        await Js("document.querySelector('.seriesList .primary').click()");
        await WaitJs("!audio.paused && audio.currentTime>0.15 && document.querySelector('.seriesList .primary').textContent==='Pause'");
        await Js("document.querySelector('.seriesList .primary').click()");
        await WaitJs("audio.paused && document.querySelector('.seriesList .primary').textContent==='Resume'");
        await Js("start(current(),19.4)");
        await WaitJs("current().volume===4 && !audio.paused && state.upNext.length===1");
        await Js("$('soundscapes').click();window.sceneButton=n=>dialog.querySelector('[data-scene='+n+']').click();sceneButton('fire');sceneButton('surf');sceneButton('rain');$('sceneVolume').value='25';$('sceneVolume').dispatchEvent(new Event('input'))");
        await WaitJs("sceneName==='rain' && sceneSource.buffer.numberOfChannels===2 && state.soundLevel===.25 && sceneGain.gain.value>0");
        await Shot("soundscapes");
        await Js("dialog.close();$('compact').click()");
        await WaitJs("mini && innerWidth<500 && !audio.paused && document.body.scrollHeight<=innerHeight");
        if(!TopMost)throw new Exception("Mini player was not pinned");
        await Shot("mini");
        await Js("$('toggle').click()");
        await WaitJs("audio.paused && soundContext.state==='suspended'");
        await Js("$('compact').click()");
        await WaitJs("!mini && innerWidth>800");
        if(TopMost)throw new Exception("Window remained pinned");
        await Js("$('soundscapes').click();sceneButton('off');dialog.close();start(current(),18.6)");
        await WaitJs("!audio.paused && !audio.seeking && current().pos>=18.6");
        await Js("$('sleep').click()");
        await Shot("bedtime");
        await Js("dialog.querySelector('[data-min=chapter]').click()");
        await WaitJs("sleepPlan && audio.volume<state.volume");
        await WaitJs("audio.paused && !sleepPlan && current().volume===4 && current().done && state.upNext.length===1");
        await Check("current().bookmarks[0].note==='Sleep timer started' && audio.volume===state.volume");
        await Js("$('queueButton').click();$('autoNext').click();dialog.close()");
        await Js("document.querySelector('.seriesList [data-do=edit]').click();dialog.querySelector('[name=volume]').value='0.5';dialog.querySelector('[name=narrator]').value='Ivy Reed';dialog.querySelector('form').requestSubmit()");
        await Check("finishedBook.volume===0.5 && finishedBook.seriesEdited");
        await Js("navigate('stats');document.querySelector('[data-do=goals]').click();dialog.querySelector('[name=books]').value='18';dialog.querySelector('[name=hours]').value='150';dialog.querySelector('form').requestSubmit()");
        await Check("$('activity').textContent.includes('18 books') && $('activity').textContent.includes('150 hours')");
        await Js("$('status').hidden=true");
        await Check("document.querySelector('.goals').clientHeight>=130 && document.querySelector('.goals').scrollHeight<=document.querySelector('.goals').clientHeight && document.querySelectorAll('.finishTrail button').length===3");
        await Shot("statistics");
        await Js("navigate('all')");
        await Js("window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));start(testBook,3)");
        await Task.Delay(1200);
        await Js("JSON.stringify({error:audio.error?.message,src:audio.src,ready:audio.readyState,t:audio.currentTime,paused:audio.paused,vol:audio.volume,chapters:queue})");
        await Check("audio.currentTime>3.1&&!audio.paused&&queue.length===2");
        await Js("playerAction('next')");
        await Task.Delay(450);
        await Check("audio.currentTime>=12 && testBook.pos>=12");
        await Check("$('now').querySelector('.meta span').textContent==='Two keys'");
        await Js("start(testBook,11.1);state.bedBookmark=false;setSleep('chapter')");
        await WaitJs("audio.paused && !sleepPlan && Math.abs(testBook.pos-12)<.05 && audio.volume===state.volume");
        await ChapterTest();
        await Js("state.bedBookmark=true;start(testBook,12.3);$('status').hidden=true");
        await Shot("shelf");
        await Js("details(testBook)");
        await Js("pickStars(6)");
        await Check("testBook.rating===6 && dialog.querySelectorAll('.stars .filled').length===6");
        await Check("dialog.querySelector('.chapters button small:last-child').textContent==='00:12' && dialog.querySelector('.chapters .active small:last-child').textContent==='00:30'");
        await Shot("chapters");
        await Js("dialog.close();$('ratingFilter').value='6';render()");
        await Check("document.querySelectorAll('article').length===1 && document.querySelector('.score').textContent==='6'");
        await Js("navigate('all');state.allSort='rating';render()");
        await Check("document.querySelector('article').dataset.id===testBook.id");
        await Shot("ratings");
        await Js("state.allSort='series';render();details(testBook)");
        await Js("dialog.querySelector('[data-do=options]').click()");
        await Shot("menu");
        await Js("menu.querySelector('[data-do=edit]').click()");
        await Check("dialog.querySelector('[name=title]')");
        await Js("dialog.close();audio.pause();document.querySelector('[data-do=new]').click();dialog.querySelector('input').value='Weekend';dialog.querySelector('form').requestSubmit();document.querySelector('#assign').click();dialog.querySelector('input').click();dialog.querySelector('form').requestSubmit()");
        await Check("state.books[0].shelves.includes(page)&&document.querySelectorAll('article').length===1");
        await Js("navigate('all');document.querySelector('[data-do=list]').click();window.mp=state.books.find(b=>b.title.includes('Harbour'));start(mp,4.7)");
        ClientSize=new Size(900,580);
        await Task.Delay(1400);
        await Check("activeTrack.i===1&&audio.currentTime>0&&!audio.paused");
        await Check("timeMode.textContent==='Ch. 2/3' && Math.abs(scrubber.valueAsNumber-audio.currentTime)<.5 && scrubber.offsetWidth>=100");
        await Shot("small");
        await Js("start(mp,mp.tracks[0].seconds-.8);setSleep('chapter')");
        await WaitJs("audio.paused && !sleepPlan && activeTrack.i===1 && Math.abs(mp.pos-mp.tracks[0].seconds)<.1");
        await Js("start(mp);setSleep(10);sleepPlan.until=Date.now()+550;tickSleep()");
        await WaitJs("audio.paused && !sleepPlan && audio.volume===state.volume && !$('sleep').hasAttribute('data-left')");
        await Js("start(testBook);document.querySelector('[data-do=grid]').click()");
        await Task.Delay(600);
        await Check("audio.currentTime>12");
        await Shot("smallgrid");
        await Js("details(testBook);attachTo=testBook");
        query=json.Serialize(new {nodeId=document["root"]["nodeId"], selector="#epub"});
        input=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.querySelector",query));
        args=json.Serialize(new {nodeId=input["nodeId"], files=new[]{Path.Combine(folder,"read.epub")}});
        await web.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",args);
        await WaitJs("reading && !window.testLeak && reading.sections.length===2 && !audio.paused");
        await Js("toggleFollow(true);$('status').hidden=true");
        await WaitJs("testBook.reader.section===1 && $('prose').querySelector('.spoken')");
        await Shot("reader");
        await Check("reading.page===0 && !audio.paused");
        await Js("audio.playbackRate=3");
        await WaitJs("reading.page===1 && !audio.paused");
        await Check("testBook.reader.follow && testBook.pos>18");
        await Js("audio.playbackRate=1;turnPage(-1)");
        await Check("!audio.paused && !testBook.reader.follow && reading.page===0");
        await Js("audio.pause();seek(12);window.clickReader=a=>document.querySelector('[data-do='+a+']').click()");
        await Check("paged() && reading.page===0 && reading.count>1");
        await Js("clickReader('pageNext')");
        await Check("reading.page===1 && !testBook.reader.follow && testBook.pos===12 && leaf.scrollLeft>0");
        await Shot("turned");
        await Js("window.anchor=testBook.reader.word;clickReader('larger')");
        await Check("reading.page===pageOf(anchor) && testBook.reader.word===anchor");
        await Js("showSection(0);turnPage(1)");
        await Check("testBook.reader.section===1 && reading.page===0");
        await Js("pages.dispatchEvent(new KeyboardEvent('keydown',{key:'PageUp',bubbles:true}))");
        await Check("testBook.reader.section===0");
        await Js("toggleFollow(true);seek(40)");
        await WaitJs("reading.page===reading.count-1 && reading.page>0 && testBook.reader.section===1");
        await Js("seek(5)");
        await WaitJs("reading.b.reader.section===0");
        await Js("window.original=reading.sections[1];const single={start:original.start,end:original.end,title:original.title,blocks:[{at:original.start,text:original.blocks.map(p=>p.text).join(' ')}]};reading.sections[1]=single;seek(12.1)");
        await WaitJs("reading.page===0 && reading.count>1 && testBook.reader.section===1");
        await Js("seek(40.5)");
        await WaitJs("reading.page===reading.count-1 && reading.page>0");
        await Js("reading.sections[1]=original;showSection(1)");
        await Js("seek(16);toggleFollow(false);$('readingMode').value='scroll';$('readingMode').dispatchEvent(new Event('change'))");
        await Check("!paged() && pages.scrollHeight>pages.clientHeight");
        await Js("$('readingMode').value='pages';$('readingMode').dispatchEvent(new Event('change'));showSection(1);turnPage(1)");
        await Check("reading.page===1 && testBook.reader.word>currentSection().start");
        await Js("clickReader('appearance');dialog.querySelector('[data-theme=dark]').click();$('margin').value='18';$('margin').dispatchEvent(new Event('input'));$('turns').click()");
        await Check("state.margin===26 && !state.turns && document.body.dataset.paper==='dark'");
        await Shot("appearance");
        await Js("dialog.close();$('status').hidden=true;clickReader('bookmark')");
        await WaitJs("testBook.bookmarks?.length===1 && testBook.bookmarks[0].excerpt && testBook.bookmarks[0].word===testBook.reader.word");
        await Js("$('status').hidden=true");
        await Shot("night");
        await Js("const target=prose.children[blockAt(testBook.reader.word)+1].firstChild;getSelection().setBaseAndExtent(target,0,target,6);pages.dispatchEvent(new KeyboardEvent('keydown',{key:'b',ctrlKey:true,bubbles:true}))");
        await Check("testBook.bookmarks.length===2 && testBook.bookmarks[1].excerpt===getSelection().toString().trim() && testBook.bookmarks[1].at===16");
        await Js("getSelection().removeAllRanges();testBook.bookmarks.pop()");
        await Js("clickReader('appearance');dialog.querySelector('[data-theme=sepia]').click();$('margin').value='12';$('margin').dispatchEvent(new Event('input'));$('turns').click();dialog.close();showSection(1);turnPage(1)");
        await Check("state.margin===32 && state.turns && document.body.dataset.paper==='sepia'");
        await Js("details(testBook);dialog.querySelector('[data-do=marks]').click();dialog.querySelector('[data-do=noteMark]').click();dialog.querySelector('[name=note]').value='Return here';dialog.querySelector('form').requestSubmit()");
        await Shot("marks");
        await Js("dialog.close();leaveReader();seek(1);addBookmark()");
        await WaitJs("testBook.bookmarks.length===2 && testBook.bookmarks[0].section===0 && testBook.bookmarks[0].excerpt");
        await Js("showMarks(testBook);dialog.querySelector('[data-do=deleteMark]').click();dialog.querySelector('form').requestSubmit();dialog.querySelector('[data-do=jumpMark]').click()");
        await WaitJs("reading && testBook.bookmarks.length===1 && reading.page===1 && testBook.pos===16 && audio.paused && testBook.bookmarks[0].note==='Return here'");
        await Js("$('status').hidden=true");
        await Shot("sepia");
        await Js("window.priorTime=testBook.pos;pages.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'f',bubbles:true}));$('phrase').value='brass';$('phrase').dispatchEvent(new Event('input'))");
        await WaitJs("document.querySelectorAll('.hit').length===2");
        await Shot("find");
        await Js("document.querySelectorAll('.hit')[1].querySelector('button').click()");
        await Check("CSS.highlights.has('found') && testBook.pos===priorTime && audio.paused && reading.page===pageOf(testBook.reader.word)");
        await Js("clickReader('findText');$('phrase').value='expecting';$('phrase').dispatchEvent(new Event('input'))");
        await WaitJs("document.querySelector('[data-listen]')");
        await Js("document.querySelector('[data-listen]').click()");
        await WaitJs("testBook.pos>20 && CSS.highlights.has('found') && !audio.paused && !audio.seeking");
        await Js("audio.pause();showSection(1,55)");
        await Js("pages.dispatchEvent(new KeyboardEvent('keydown',{key:'M',ctrlKey:true,shiftKey:true,bubbles:true}))");
        await WaitJs("mini && innerWidth<500");
        await Check("timeMode.textContent==='Ch. 2/2' && timeMode.offsetWidth>0 && document.body.scrollHeight<=innerHeight && scrubber.offsetWidth>120");
        await Shot("chapter-mini");
        await Js("$('rate').click();$('faster').click()");
        await Check("audio.playbackRate===1.05 && $('speedPanel').matches(':popover-open') && $('speedPanel').scrollHeight<=$('speedPanel').clientHeight && $('rate').offsetWidth>0");
        await Shot("speed-mini");
        await Js("$('slower').click();$('rate').click()");
        await Js("$('now').click()");
        await WaitJs("!mini && innerWidth>800 && reading && reading.page===pageOf(55) && testBook.reader.word===55");
        File.AppendAllText(Path.Combine(home,"results.txt"),"LISTENING TOOLS PASS\n");
        await Js("leaveReader();audio.pause();connections()");
        await Shot("config");
        await Js("dialog.close()");
        string address="http://127.0.0.1:"+Environment.GetEnvironmentVariable("TEST_PORT")+"/";
        await ServiceTest("abs",address);
        await ServiceTest("jelly",address);
        await ServiceTest("drive",address);
        await Js("start(testBook)");
        await Task.Delay(400);
        await Js("audio.pause();saved()");
        await Task.Delay(300);
        await Check("!errors.length");
        await Check("current().pos>=12");
        await BookcaseTest();
        await SpeedTest();
        await AppearanceTest();
        await JourneyTest();
        await CoverTest();
        await ScanTest();
        File.AppendAllText(Path.Combine(home,"results.txt"),"PASS\n");
        Close();
    }
}
