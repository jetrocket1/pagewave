using System;
using System.IO;
using System.Linq;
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
        else await sources.Call(new System.Collections.Generic.Dictionary<string,object>{{"op","disconnect"},{"kind",kind}},null);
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
        if(kind=="abs"){
            await WaitJs("current().cover?.includes('/abs-') && current().absArt?.hash");
            await Js("state.studio={enabled:true,voice:true};studioApply(current())");
            await WaitJs("!!studioChain && !audio.paused && audio.readyState>=3 && studioChain.presence.gain.value>2");
            await WaitJs("(()=>{const pcm=new Float32Array(4096);studioChain.meter.getFloatTimeDomainData(pcm);return Math.max(...pcm)>.001})()");
            await Js("delete state.studio;configureStudio(current())");
        }
        if(kind=="abs")await Check("current().narrator==='Wren Scott, C. Banks'");
        await Js("storageSettings()");
        string amount=kind=="abs"?"23400000000":kind=="drive"?"5000000000":"600000000";
        await WaitJs("dialog.querySelector('[data-storage="+kind+"]')?.textContent.includes(diskSize("+amount+"))");
        await Check("!audio.paused && dialog.scrollWidth<=dialog.clientWidth");
        await Js("dialog.close()");
        await Js("seek("+(kind=="drive"?"290":"6")+")");
        await WaitJs("!audio.seeking&&!audio.paused&&audio.currentTime>"+(kind=="drive"?"290":"6"));
        await Js("audio.pause();offline(current()).then(()=>call('disconnect',{kind:'"+kind+"'})).then(()=>start(current())).catch(e=>errors.push(e.message))");
        await WaitJs("current().offline&&!audio.paused&&audio.src.startsWith('file:')&&audio.currentTime>6");
        if(kind=="abs")await Check("current().cover.includes('/abs-')");
        await Js("audio.pause()");
        if(kind=="jelly"){
            await Js("window.remoteBook=current();remoteBook.rating=4;downloadsManager()");
            await WaitJs("document.querySelectorAll('[data-remove-copy]').length===2");
            await Shot("download-manager");
            await Js("window.localTime=remoteBook.pos;document.querySelector('[data-remove-copy]').click();dialog.querySelector('form').requestSubmit()");
            await WaitJs("!remoteBook.offline && remoteBook.tracks[0].src.startsWith(mediaRoot) && document.querySelectorAll('[data-remove-copy]').length===1");
            await Check("Math.abs(remoteBook.pos-localTime)<.3 && remoteBook.rating===4");
            await Js("dialog.close()");
        }
    }
    async Task UpdateTest() {
        await WaitJs("!updateTask");
        await Js("$('settings').click();$('updates').click()");
        foreach(string mode in new[]{"draft","preview","missing","duplicate","limited"}){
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
            await WaitJs("!updateTask && updateInfo.available && updateInfo.latest==='99.0.0' && !dialog.querySelector('.releaseText i')");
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
        if(File.ReadAllText(Path.Combine(data,"Updates","Pagewave-99.0.0-Setup-x64.exe"))!="inert Pagewave test installer")throw new Exception("Incorrect update file");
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
        await Task.Delay(350); // Let WebView2 present the rearranged shelves before sending pointer input.
        await Shot("arranging-nine");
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
    async Task NameFinderTest(){
        await Js("window.nameTime=audio.currentTime;window.nameWord=testBook.reader.word;$('status').hidden=true");
        await Task.Delay(300);
        var coords=json.Deserialize<int[]>(await Js("(()=>{const node=prose.querySelector('p').firstChild,r=new Range(),at=node.data.indexOf('Elin');r.setStart(node,at);r.setEnd(node,at+4);const rect=r.getBoundingClientRect();return [Math.round(rect.left+rect.width/2),Math.round(rect.top+rect.height/2)]})()"));
        for(int clicks=1;clicks<=2;clicks++){
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mousePressed",button="left",buttons=1,clickCount=clicks,x=coords[0],y=coords[1]}));
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseReleased",button="left",buttons=0,clickCount=clicks,x=coords[0],y=coords[1]}));
        }
        await Shot("name-selection");
        await Check("getSelection().toString().trim()==='Elin' && !nameFinder.hidden && !menu.matches(':popover-open')");
        var button=json.Deserialize<int[]>(await Js("(()=>{const r=nameFinder.getBoundingClientRect();return [Math.round(r.left+20),Math.round(r.top+18)]})()"));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mousePressed",button="left",buttons=1,clickCount=1,x=button[0],y=button[1]}));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseReleased",button="left",buttons=0,clickCount=1,x=button[0],y=button[1]}));
        await WaitJs("dialog.open && $('namePanel')");
        await Check("$('mentions').querySelectorAll('mark').length===2 && $('mentions').firstChild.textContent.includes('violet') && !$('mentions').textContent.includes('expecting') && !$('mentions').textContent.includes('afternoon')");
        await Shot("name-finder");
        string earlierId=Epub.Parse(Path.Combine(home,"../fixtures/read.epub"),data);
        await Js("window.codexOld={title:'First winter',id:uid(),series:testBook.series,volume:0.5,done:true,reader:{epub:'"+earlierId+"'}};state.books.push(codexOld);$('castOpen').click()");
        await Check("$('pastVolumes').children.length===1 && dialog.querySelector('.castStats strong').textContent==='2'");
        await Js("$('pastVolumes').querySelector('button').click()");
        await WaitJs("dialog.querySelector('h2').textContent==='Series memory' && $('mentions').querySelectorAll('mark').length===4");
        await Js("$('castOpen').click();state.books.pop();dialog.querySelector('textarea').value='The gardener’s correspondent'");
        await Shot("codex");
        await Js("dialog.querySelector('form').requestSubmit()");
        await Check("testBook.reader.characters[0].note.includes('gardener') && JSON.parse(exportData()).books.find(x=>x.id===testBook.id).reader.characters.length===1");
        await Js("dialog.close();getSelection().removeAllRanges()");
        await Check("testBook.reader.word===nameWord && audio.paused && audio.currentTime===nameTime && !testBook.reader.follow");
        await Js("window.selectFirst=()=>{const p=prose.querySelector('p').firstChild;getSelection().setBaseAndExtent(p,4,p,0);pages.dispatchEvent(new KeyboardEvent('keydown',{key:'F',ctrlKey:true,shiftKey:true,bubbles:true}))};showSection(0);selectFirst()");
        await Check("dialog.open && $('mentionCount').textContent==='No earlier mentions' && !$('mentions').querySelector('mark')");
        await Js("dialog.close();getSelection().removeAllRanges();window.firstSection=reading.sections[0];const blocks=Array.from({length:12},(_,i)=>({text:'Elin crossed bridge '+i+'.',at:i*4}));blocks.push({text:'<b>Earlier</b> '+('rain '.repeat(40))+'Elin paused. Then Elin read the SPOILER.',at:48});reading.sections[0]={start:0,end:96,blocks,title:'SPOILER'};showSection(0);const node=prose.lastChild.firstChild,at=node.data.lastIndexOf('Elin');getSelection().setBaseAndExtent(node,at+4,node,at);findName()");
        await Check("$('mentions').childElementCount===10 && !$('olderMentions').hidden && !$('namePanel').textContent.includes('SPOILER')");
        await Js("$('mentions').querySelector('button').click();$('olderMentions').click()");
        await Check("$('mentions').childElementCount===13 && $('olderMentions').hidden && $('mentions').textContent.includes('<b>Earlier</b>') && !$('mentions').querySelector('b') && !$('namePanel').textContent.includes('SPOILER') && $('mentions').querySelectorAll('mark').length===13");
        await Js("reading.sections[0]=firstSection");
        await Js("dialog.close();getSelection().removeAllRanges();showSection(1,nameWord)");
        File.AppendAllText(Path.Combine(home,"results.txt"),"NAME FINDER PASS\n");
    }
    async Task TimingTest(){
        await Js("(()=>{const node=prose.querySelector('p').firstChild;getSelection().setBaseAndExtent(node,3,node,6);pages.dispatchEvent(new KeyboardEvent('keydown',{key:'S',ctrlKey:true,shiftKey:true,bubbles:true}));getSelection().removeAllRanges()})()");
        await Check("testBook.reader.points[0].word===currentSection().blocks[1].at+1 && testBook.reader.points[0].at===12");
        await Js("syncPoint({audio:20,word:currentSection().blocks[2].at,section:1});leaveReader();openReader(testBook)");
        await WaitJs("reading && testBook.reader.points.length===2 && testBook.reader.word===currentSection().blocks[1].at+1");
        await Js("readerAction('timing');(()=>{const dt=new DataTransfer();dt.items.add(new File([['WEBVTT','','00:00:12.000 --> 00:00:16.000','In the half-light of a December afternoon,','','00:00:20.000 --> 00:00:25.000','One was made of brass'].join(String.fromCharCode(10))],'captions.vtt'));$('transcript').files=dt.files;$('transcript').dispatchEvent(new Event('change'))})()");
        await WaitJs("$('applyTiming') && !$('applyTiming').hidden");
        await Shot("timing");
        await Js("$('applyTiming').click()");
        await Check("CSS.highlights.has('narration') && reading.active===prose.querySelector('p') && passageAt(testBook,reading,20,queue).word===currentSection().blocks[2].at && Library.timeForWord(reading,testBook,queue,1,currentSection().blocks[2].at)===20");
        await Check("restorePlan(JSON.parse(exportData())).books.find(x=>x.id===testBook.id).reader.points.length===4");
        await Js("toggleFollow(false);showSection(1,currentSection().blocks[3].at);readerAction('recap');dialog.querySelector('[data-recap=personal]').click()");
        await Check("$('recapList').textContent.includes('Saved character') && $('recapList').textContent.includes('violet') && !$('recapList').textContent.includes('sensible') && !$('recapList').textContent.includes('expecting')");
        await Shot("recap");
        await Js("dialog.close();readerAction('resetAlign');toggleFollow(false);showSection(1,reading.sections[1].start);getSelection().removeAllRanges();$('status').hidden=true");
        File.AppendAllText(Path.Combine(home,"results.txt"),"TIMING & RECAP PASS\n");
    }
    async Task WorldTest(){
        var size=ClientSize;
        WindowState=System.Windows.Forms.FormWindowState.Normal;
        ClientSize=new Size(1260,820);
        await WaitJs("innerWidth===1260");
        await Js("window.worldAudio=audio;window.soundBefore=state.scene;window.errors??=[];setExpanded(true);$('worldButton').click()");
        await Check("dialog.querySelectorAll('[data-world]').length===11");
        await Js("dialog.querySelector('[data-world=aurora]').click()");
        // Desktop pointer movement during this idle interval would restart the timer.
        await Js("document.removeEventListener('pointermove',revealControls);$('enterFocus').click()");
        await WaitJs("world?.kind==='aurora' && !$('leaveFocus').hidden && !audio.paused");
        await WaitJs("document.body.classList.contains('quietListening')");
        await Check("audio===worldAudio && (motionPreference.matches || world.time>0) && $('focusTitle').textContent===current().title && $('focusMeter').value>0");
        await Task.Delay(400);
        await Shot("aurora");
        await Js("document.addEventListener('pointermove',revealControls);document.dispatchEvent(new PointerEvent('pointermove'))");
        await Check("!document.body.classList.contains('quietListening')");
        await Js("audio.pause()");
        await WaitJs("!world.frame && audio.paused");
        await Js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
        await Check("document.body.classList.contains('cinema') && $('leaveFocus').hidden");
        await Js("$('worldButton').click();dialog.querySelector('[data-world=rain]').click();$('moveWorld').checked=false;$('enterWorld').click();audio.play()");
        await WaitJs("world.kind==='rain' && !audio.paused && !world.frame");
        await Shot("rain");
        await Js("$('worldButton').click();dialog.querySelector('[data-world=fire]').click();$('moveWorld').checked=true;$('enterFocus').click();hideControls()");
        await WaitJs("world.kind==='fire' && (motionPreference.matches || world.time>0)");
        await Task.Delay(350);
        await Shot("fire");
        await Js("setImmersive(false)");
        await WaitJs("!world && $('worldCanvas').hidden && $('leaveFocus').hidden && innerWidth===1260");
        await Check("state.scene===soundBefore && audio===worldAudio && !audio.paused");
        await Js("audio.pause();$('worldButton').click();dialog.querySelector('[data-world=orbit]').click();$('worldSpeed').value='0.5';$('worldTone').value='vivid';$('worldTone').dispatchEvent(new Event('change'));$('bookWorld').checked=true");
        await Check("dialog.scrollWidth<=dialog.clientWidth+1 && $('worldName').textContent===storyScenes.orbit && dialog.querySelector('.worldSample').style.filter.includes('saturate(1.5)')");
        await Shot("worlds");
        await Js("document.removeEventListener('pointermove',revealControls);$('enterFocus').click()");
        await WaitJs("world?.kind==='orbit' && world.speed===.5 && !world.frame && current().environmentPrefs.environment==='orbit' && state.environment==='fire'");
        await Js("$('worldButton').click()");
        await Check("$('bookWorld').checked && $('worldTone').value==='vivid' && $('worldSpeed').value==='0.5'");
        await Js("$('worldReset').click()");
        await Check("!$('bookWorld').checked && dialog.querySelector('[aria-pressed=true]').dataset.world==='fire' && world.kind==='orbit'");
        await Js("dialog.close();audio.play()");
        await WaitJs("!audio.paused && (motionPreference.matches || world.time>0)");
        await Js("audio.pause();current().environmentPrefs.worldTone='original';document.body.classList.add('quietListening')");
        await WaitJs("!world.frame && audio.paused");
        foreach(var kind in new[]{"spires","vale","pack","neon","station","orbit","sands"}){
            await Js("current().environmentPrefs.environment='"+kind+"';showWorld();world.render(3.5)");
            await Check("world?.kind==='"+kind+"' && !$('worldCanvas').hidden && audio===worldAudio && !world.frame");
            await Check("(()=>{const c=document.createElement('canvas');const snapshot=()=>{c.getContext('2d').drawImage($('worldCanvas'),0,0,c.width,c.height);return c.toDataURL()};const before=snapshot();world.render(5);const changed=before!==snapshot();world.render(3.5);return changed})()");
            await Shot("scene-"+kind);
        }
        await Js("document.body.classList.remove('quietListening');$('worldButton').click();dialog.querySelector('[data-world=cover]').click();$('moveWorld').checked=false;$('enterWorld').click();audio.play()");
        await WaitJs("!audio.paused && !world && document.querySelector('.cinema.stillWorld .playing')");
        await Check("getComputedStyle($('playerShade').querySelector('.cover')).animationName==='none'");
        await Js("audio.pause();$('worldButton').click();$('worldReset').click();$('enterWorld').click()");
        await WaitJs("!current().environmentPrefs && world?.kind==='fire' && !world.frame");
        await Js("setImmersive(false);document.addEventListener('pointermove',revealControls)");
        await WaitJs("!world && innerWidth===1260");
        ClientSize=new Size(810,510);
        await WaitJs("innerWidth===810");
        await Js("$('worldButton').click()");
        await Check("dialog.scrollWidth<=dialog.clientWidth+1 && $('enterFocus').getBoundingClientRect().bottom<=innerHeight && worldPrefs().kind==='fire'");
        await Shot("worlds-small");
        await Js("dialog.close();delete state.environment;delete state.worldDim;delete state.stillWorld;delete state.worldTone;delete state.worldSpeed;setExpanded(false);saved()");
        ClientSize=size;
    }
    async Task CaptionTest(){
        await Js("window.beforeCaption=testBook.reader;testBook.reader={epub:beforeCaption.epub,points:[{at:0,word:0},{at:12,word:45}],word:8};start(testBook,12,false);setExpanded(true);if(!state.captions)$('captionToggle').click()");
        await WaitJs("captionSource?.word===45 && $('captionLine').querySelector('mark')");
        await Check("$('captionLine').textContent.includes('glasshouse') && testBook.reader.word===8");
        await Shot("captions");
        await Js("window.beforeFocusWords=$('captionLine').textContent;setImmersive(true).then(()=>focusListening(true))");
        await WaitJs("!$('leaveFocus').hidden && $('focusWords').textContent===beforeFocusWords && $('focusWords').querySelector('mark')");
        await Js("setImmersive(false)");
        await WaitJs("$('leaveFocus').hidden && !document.body.classList.contains('cinema') && !playerInfo.hidden");
        var initial=ClientSize;
        ClientSize=new Size(810,510);
        await Shot("captions-small");
        ClientSize=initial;
        await Js("$('captionCharacters').click();$('quickName').value='Elin';$('quickName').dispatchEvent(new Event('input'))");
        await Check("$('quickMentions').querySelector('mark') && !dialog.textContent.includes('expecting') && !dialog.textContent.includes('either hand')");
        await Js("dialog.close();$('captionRecap').click()");
        await Check("dialog.textContent.includes('Elin') && !dialog.textContent.includes('either hand') && !dialog.textContent.includes('brass')");
        await Js("dialog.querySelector('[data-replay]').click()");
        await WaitJs("captionSource.word<45 && audio.paused && !$('undoSeek').hidden");
        await Js("$('undoSeek').click()");
        await WaitJs("captionSource.word===45");
        await Js("$('captionToggle').click();testBook.reader=beforeCaption;reportPosition()");
        await Check("!captionSource && $('captionPanel').hidden");
    }
    async Task StudioTest(){
        await Js("window.oldNarrator=current().narrator;current().narrator='Sample narrator';window.beforeStudio=current().pos;expandPlayer.click();$('studioButton').click();$('studioOwn').click();$('studioVoice').click();$('studioLevel').click();dialog.querySelectorAll('.studioPresets button')[2].click()");
        await WaitJs("!!studioChain && !audio.paused && audio.readyState>=3 && audio.currentTime>beforeStudio && studioChain.filters[3].gain.value>2.5");
        await Shot("studio");
        await WaitJs("(()=>{const pcm=new Float32Array(4096);studioChain.meter.getFloatTimeDomainData(pcm);return Math.max(...pcm)>.001})()");
        await Check("studioChain.trim.gain.value!==1 && studioSettings(current()).voice && !studioSettings({narrator:'Other'}).enabled && studioSettings({narrator:'sample narrator'}).level");
        await Js("window.studioAudio=audio;$('studioOn').click();setVolume(.55)");
        await WaitJs("studioChain.presence.gain.value<.01 && Math.abs(studioChain.output.gain.value-.55)<.01 && audio===studioAudio");
        await Js("$('studioOwn').click();dialog.close();setExpanded(false);current().narrator=oldNarrator;delete state.studio;delete state.narrators;setVolume(.85);audio.pause();resetAudio()");
        await Check("studioChain===null");
        File.AppendAllText(Path.Combine(home,"results.txt"),"STUDIO PASS\n");
    }
    async Task ExpandedTest(){
        var oldSize=ClientSize;
        string waveSample=new Uri(Path.GetFullPath(Path.Combine(home,"../wave-test.flac"))).AbsoluteUri;
        string waveCache=Path.Combine(data,"Waveforms");
        var token=System.Threading.CancellationToken.None;
        var tile=await Task.Run(()=>Audio.Waveform(waveSample,1,waveCache,token));
        var levels=Convert.FromBase64String(tile);
        if(levels.Length!=40||levels[5]<10||Audio.Waveform(waveSample,1,waveCache,token)!=tile)
            throw new Exception("Unexpected second audio tile");
        if(Audio.Waveform("https://example.invalid/audio.mp3",0,waveCache,token)!=null)
            throw new Exception("Waveform attempted a network stream");
        ClientSize=new Size(1280,820);
        await Js("window.playerFits=()=>{const p=$('player'),r=p.getBoundingClientRect();return p.scrollWidth<=p.clientWidth && p.scrollHeight<=p.clientHeight+1 && Math.abs((r.left+r.right)/2-innerWidth/2)<2 && Math.abs((r.top+r.bottom)/2-innerHeight/2)<2};$('status').hidden=true;window.listening=audio;window.playingAt=audio.currentTime;expandPlayer.click()");
        await WaitJs("!waveView?.pending && $('player').classList.contains('waveReady') && $('waveBars').getAttribute('d').length>200");
        await Check("waveView.parts[0].levels.length===840 && waveView.parts[0].levels[6]===0 && Math.max(...waveView.parts[0].levels)>15");
        await Shot("expanded");
        var normalBounds=Bounds;
        await Js("$('immersive').click()");
        await WaitJs("document.body.classList.contains('cinema') && document.querySelector('#playerShade .cover') && audio===listening && !audio.paused");
        if(FormBorderStyle!=System.Windows.Forms.FormBorderStyle.None||Bounds!=System.Windows.Forms.Screen.FromControl(this).Bounds)throw new Exception("Not full screen");
        await Shot("immersive");
        await Js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
        await WaitJs("!document.body.classList.contains('cinema') && !playerInfo.hidden && innerWidth===1280");
        if(Bounds!=normalBounds)throw new Exception("Window position changed");
        File.AppendAllText(Path.Combine(home,"results.txt"),"IMMERSIVE PASS\n");
        await Check("chapterEnd.offsetWidth>0 && chapterEnd.textContent.startsWith('Ends ') && chapterEnd.getBoundingClientRect().right<=scrubber.getBoundingClientRect().right+1");
        await Check("playerFits() && !playerInfo.hidden && document.querySelector('main').inert && audio===listening && !audio.paused && audio.currentTime>playingAt && $('playingTitle').textContent===current().title && $('playingChapter').textContent==='Two keys'");
        await Js("$('toggle').click()");
        await WaitJs("audio.paused && $('playState').textContent==='Paused' && document.documentElement.dataset.fox==='sleeping'");
        await Check("document.querySelectorAll('.playState .foxBar').length===5&&document.querySelector('.pagewaveMark .foxHead')");
        await Check("chapterEnd.textContent.startsWith('≈ ') && !chapterEnd.title.includes('finish')");
        await Js("window.preZoom=current().pos;waveZoom.click()");
        await WaitJs("displayedRange.zoom && $('player').classList.contains('waveReady') && Number(scrubber.max)===14");
        await Check("audio.paused && !audio.seeking && current().pos===preZoom && $('zoomTime').textContent===fineClock(preZoom) && bookSeek.max==current().duration");
        await Shot("fine-seek");
        await Js("scrubber.value=11.3-displayedRange.start;scrubber.dispatchEvent(new Event('input'));scrubber.dispatchEvent(new Event('change'))");
        await WaitJs("audio.paused && !audio.seeking && Math.abs(current().pos-11.3)<.11 && displayedRange.index===0");
        await Js("$('undoSeek').click();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
        await WaitJs("!audio.seeking && Math.abs(current().pos-preZoom)<.11 && !displayedRange.zoom && !playerInfo.hidden && displayedRange.local");
        await Js("$('chapterBtn').click();$('findChapter').value='0:19.5';$('findChapter').dispatchEvent(new Event('input'));$('passageResults').querySelector('.jumpTime').click()");
        await WaitJs("!audio.seeking && audio.paused && Math.abs(current().pos-19.5)<.11 && !dialog.open");
        await Js("$('undoSeek').click();$('tunePlayer').click();$('option-waveform').click()");
        await Check("waveView===null && !$('player').classList.contains('waveReady') && scrubber.offsetWidth>100");
        await Js("$('option-waveform').click();dialog.close()");
        await WaitJs("!audio.seeking && Math.abs(current().pos-preZoom)<.11 && $('player').classList.contains('waveReady')");
        await Check("audio===listening && audio.paused && playerFits()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"WAVEFORM PASS\n");
        await Js("window.atPause=current().pos;$('rate').click()");
        await Check("$('speedPanel').matches(':popover-open')");
        await Js("$('speedPanel').hidePopover();$('playingChapter').click()");
        await Check("dialog.open && dialog.querySelector('.chapters') && !playerInfo.hidden");
        await Js("dialog.close();window.oldChapterMode=state.chapterTime;window.oldPlayerOptions=state.playerOptions;window.oldMarks=current().bookmarks;current().bookmarks=[{at:7,note:'Lantern',excerpt:'brass key'}];state.chapterTime=true;reportPosition()");
        await Check("bookSeek.max==current().duration && $('bookTicks').parentElement===$('bookTrack') && $('bookTicks').querySelectorAll('.savedPoint').length===1 && $('bookTicks').querySelector('.break')");
        await Js("timeMode.click()");
        await Check("!state.chapterTime && bookSeek.max==queue[1].seconds && $('bookTicks').parentElement===scrubber.parentElement && $('bookPercent').textContent.startsWith('Chapter 2')");
        await Js("scrubber.dispatchEvent(new PointerEvent('pointerdown',{button:0,shiftKey:true,clientX:scrubber.getBoundingClientRect().right-25,cancelable:true}))");
        await WaitJs("!audio.seeking && audio.paused && Math.abs(current().pos-12)<.1");
        await Js("$('undoSeek').click()");
        await WaitJs("!audio.seeking && audio.paused && Math.abs(current().pos-atPause)<.1");
        await Js("bookSeek.value=5;bookSeek.dispatchEvent(new Event('input'));bookSeek.dispatchEvent(new Event('change'))");
        await WaitJs("!audio.seeking && audio.paused && Math.abs(current().pos-17)<.1");
        await Js("$('undoSeek').click();timeMode.click()");
        await WaitJs("!audio.seeking && Math.abs(current().pos-atPause)<.1 && audio.paused");
        await Js("$('tunePlayer').click();$('skip-back').value='5';$('skip-back').dispatchEvent(new Event('change'));$('skip-forward').value='30';$('skip-forward').dispatchEvent(new Event('change'));$('option-colour').click();$('option-overview').click()");
        await Check("skipSeconds('back')===5 && skipSeconds('forward')===30 && !$('coverLight').offsetWidth && !bookSeek.offsetWidth");
        await Shot("player-options");
        await Js("dialog.close();playerAction('back')");
        await WaitJs("audio.paused && !audio.seeking && Math.abs(current().pos-atPause+5)<.15");
        await Js("$('undoSeek').click();$('tunePlayer').click();$('resetPlayerOptions').click();dialog.close();document.dispatchEvent(new KeyboardEvent('keydown',{key:'j',ctrlKey:true}))");
        await Check("skipSeconds('back')===15 && skipSeconds('forward')===15 && bookSeek.offsetWidth>100 && $('passageResults').children.length===2");
        await Shot("player-chapters");
        await Js("$('findChapter').value='1';$('findChapter').dispatchEvent(new Event('input'))");
        await Check("$('passageResults').children.length===1 && $('passageResults').textContent.includes('The invitation')");
        await Js("$('findChapter').value='keys';$('findChapter').dispatchEvent(new Event('input'))");
        await Check("$('passageResults').children.length===1 && $('passageResults').textContent.includes('Two keys')");
        await Js("$('showMarks').click();$('findChapter').value='brass';$('findChapter').dispatchEvent(new Event('input'));$('passageResults').querySelector('button').click()");
        await WaitJs("!audio.seeking && !dialog.open && audio.paused && Math.abs(current().pos-7)<.1");
        await Js("current().bookmarks=oldMarks;state.playerOptions=oldPlayerOptions;state.chapterTime=oldChapterMode;applyPlayerOptions();seek(atPause);$('undoSeek').hidden=true");
        await WaitJs("!audio.seeking && audio.paused && Math.abs(current().pos-atPause)<.1");
        await Js("window.atPause=current().pos");
        File.AppendAllText(Path.Combine(home,"results.txt"),"PLAYER TOOLS PASS\n");
        await Js("dialog.close();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
        await Check("playerInfo.hidden && !document.querySelector('main').inert && current().pos===atPause && audio.paused && document.activeElement===expandPlayer");
        ClientSize=new Size(810,510);
        await Shot("player-docked");
        await Check("chapterEnd.offsetWidth>0 && scrubber.offsetWidth>=100 && chapterEnd.getBoundingClientRect().bottom<=innerHeight");
        await Js("expandPlayer.click();$('playingTitle').textContent='The Very Long Night and the Shortest Morning of All the Years We Spent Together';$('playingByline').textContent='Alex Lee · Narrated by Jo Rivers, Michael Stone, Jane Lewis, Caroline Smith'");
        await Shot("expanded-small");
        await Check("playerFits() && $('volume').offsetWidth>40 && $('seek').offsetWidth>300 && $('chapterBtn').offsetWidth>0");
        await Js("$('playerShade').click()");
        await Check("playerInfo.hidden && current().pos===atPause && audio.paused");
        ClientSize=oldSize;
        File.AppendAllText(Path.Combine(home,"results.txt"),"EXPANDED PASS\n");
    }
    async Task ChapterTest(){
        await Check("!state.chapterTime && !timeMode.hidden && chapterEnd.hidden && audio.paused && Number(scrubber.max)>41");
        await Js("window.beforeClock=testBook.pos;timeMode.click()");
        await Check("state.chapterTime && audio.paused && testBook.pos===beforeClock && timeMode.textContent==='Ch. 2/2' && Math.abs(Number(scrubber.max)-30)<.1 && $('elapsed').textContent==='00:00'");
        await Js("scrubber.value=5.5;scrubber.dispatchEvent(new Event('input'))");
        await Check("$('elapsed').textContent==='00:05' && $('remaining').textContent==='−00:25' && testBook.pos===beforeClock");
        await Check("chapterEnd.textContent==='≈ 25 sec'");
        await Js("scrubber.dispatchEvent(new Event('change'))");
        await WaitJs("audio.paused && !audio.seeking && Math.abs(audio.currentTime-17.5)<.1 && Math.abs(testBook.pos-17.5)<.1");
        await Js("setSpeed(2)");
        await Check("chapterEnd.textContent==='≈ 13 sec' && chapterEnd.title.includes('2×') && $('remaining').textContent==='−00:25'");
        await Js("setSpeed(1)");
        await Js("timeMode.click()");
        await Check("timeMode.textContent==='Book' && chapterEnd.hidden && Math.abs(scrubber.valueAsNumber-17.5)<.1 && $('elapsed').textContent==='00:17'");
        await Js("timeMode.click();document.querySelector('[data-do=back]').click()");
        await WaitJs("!audio.seeking && timeMode.textContent==='Ch. 1/2' && Math.abs(testBook.pos-2.5)<.1 && Number(scrubber.max)===12");
        await Check("chapterEnd.textContent==='≈ 10 sec'");
        await Js("document.querySelector('[data-do=forward]').click()");
        await WaitJs("!audio.seeking && timeMode.textContent==='Ch. 2/2' && Math.abs(scrubber.valueAsNumber-5.5)<.1 && audio.paused");
        await Check("Array.from(document.querySelectorAll('#settings svg,.controls [data-do=back] svg,.controls [data-do=forward] svg')).every(s=>{const r=s.getBBox();return r.x>=1 && r.y>=1 && r.x+r.width<=23 && r.y+r.height<=23})");
        await Js("start(testBook,11.6)");
        await WaitJs("!audio.paused && timeMode.textContent==='Ch. 2/2' && scrubber.valueAsNumber<2");
        await Check("!chapterEnd.hidden && chapterEnd.textContent.startsWith('Ends ') && chapterEnd.title.includes('Estimated finish')");
        await Check("(()=>{const now=Date.now();setSpeed(1.5);const ms=(displayedRange.length-displayedRange.elapsed)*1000/1.5;return [now,Date.now()].some(t=>chapterEnd.textContent==='Ends '+finishTime.format(t+ms)) && chapterEnd.title.includes('1.5×')})()");
        await Js("setSpeed(1)");
        await Js("window.playingSource=audio;timeMode.click()");
        await Check("!audio.paused && audio===playingSource && !audio.seeking && timeMode.textContent==='Book' && scrubber.valueAsNumber>=12");
        await Js("timeMode.click()");
        await Check("!audio.paused && audio===playingSource && !audio.seeking && timeMode.textContent==='Ch. 2/2'");
        await Js("audio.pause();$('status').hidden=true");
        File.AppendAllText(Path.Combine(home,"results.txt"),"CHAPTER TIME PASS\n");
    }
    async Task ChooseCoverFile(string path){
        dynamic doc=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.getDocument","{}"));
        var query=json.Serialize(new {nodeId=doc["root"]["nodeId"], selector="#coverFile"});
        dynamic picker=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.querySelector",query));
        await web.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",json.Serialize(new {nodeId=picker["nodeId"],files=new[]{path}}));
    }
    async Task DragSidebar(string from,string to){
        await Task.Delay(200);
        var coords=json.Deserialize<int[]>(await Js("['"+from+"','"+to+"'].flatMap((s,i)=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.left+14),Math.round(r.top+r.height*(i?.22:.5))]})"));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mousePressed",button="left",buttons=1,clickCount=1,x=coords[0],y=coords[1]}));
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseMoved",button="left",buttons=1,x=coords[0],y=coords[1]-10}));
        await WaitJs("document.querySelector('.sideMoving')");
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseMoved",button="left",buttons=1,x=coords[2],y=coords[3]}));
        await WaitJs("document.querySelector('.insertBefore,.insertAfter')");
        await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new {type="mouseReleased",button="left",buttons=0,clickCount=1,x=coords[2],y=coords[3]}));
    }
    async Task Navigation6(){
        var initial=ClientSize;
        ClientSize=new Size(1280,820);
        await Js("window.previousNav=state.sidebar;delete state.sidebar;navigate('all');$('status').hidden=true");
        await Check("!$('nav').querySelector('[data-side=progress]').hidden && $('libraryPages').querySelectorAll('[data-do=nav]').length===6&&!$('libraryFind').hidden");
        await Js("$('libraryPages').children[4].click()");
        await Check("page==='dnf' && document.activeElement=== $('libraryPages').children[4]");
        await Js("navigate('all');$('collapseNav').click()");
        await Check("document.querySelector('aside').offsetWidth===68 && $('settings').offsetWidth>0");
        await Js("$('collapseNav').click();$('openFilters').click();$('authorFilter').selectedIndex=1;$('sourceFilter').value='local';$('sourceFilter').dispatchEvent(new Event('change',{bubbles:true}))");
        await Check("$('filterTags').children.length===2 && $('libraryFilters').matches(':popover-open')");
        await Shot("filters");
        await Js("$('libraryFilters').hidePopover();$('filterTags').firstChild.click()");
        await Check("$('filterTags').children.length===1 && !$('authorFilter').value");
        await Js("$('resetFilters').click()");
        await Shot("library-tabs");
        ClientSize=new Size(810,510);
        await Shot("nav-small");
        await Check("$('libraryPages').scrollWidth<=$('libraryPages').clientWidth && $('tools').scrollWidth<=$('tools').clientWidth && $('collection').clientHeight>120");
        await Js("state.sidebar=previousNav;navigate('all')");
        ClientSize=initial;
    }
    async Task Navigation7(){
        var initial=ClientSize;
        ClientSize=new Size(1280,820);
        // A previous interrupted run can leave the sample dashboard customised.
        await Js("window.oldSidebar=state.sidebar;window.oldStartup=state.startView;delete state.dashboard;delete state.sidebar;navigate('home');$('status').hidden=$('undoSeek').hidden=true");
        await Check("$('nav').firstChild.dataset.id==='home' && document.querySelector('.homeLead') && !$('homeEdit').hidden");
        await Shot("dashboard");
        await Js("window.wasLook=state.look;state.look=normaliseLook({scheme:'Adaptive'});applyLook();document.querySelector('[data-side=listening]').click()");
        await Check("$('nav').querySelector('[data-side=progress]').hidden && state.sidebar.folded.includes('listening')");
        await Js("document.querySelector('[data-side=listening]').click();document.querySelector('[data-side=discover]').click()");
        await Check("page==='discover' && document.querySelector('.edDiscover [data-do=wizFind]') && $('tools').hidden");
        await Shot("discover-nine");
        await Js("Edition.event('Import complete','Example');$('activityBell').click()");
        await Check("dialog.open && $('edFeed').textContent.includes('Example')");
        await Shot("inbox-nine");
        await Js("$('edClear').click()");
        await Check("!$('edFeed').textContent.includes('Example')");
        await Js("dialog.close();navigate('home');document.querySelector('.edMore').click()");
        await Check("dialog.open && dialog.querySelector('.edFacts') && dialog.scrollWidth<=dialog.clientWidth+1");
        await Shot("book-nine");
        await Js("dialog.close();state.dashboard={room:'cover'};renderHome()");
        await Shot("home-nine");
        var tintPath=Path.Combine(data,"Covers","tint-test.png");
        Directory.CreateDirectory(Path.GetDirectoryName(tintPath));
        using(var sample=new Bitmap(32,32)){
            using(var brush=Graphics.FromImage(sample))brush.Clear(Color.Crimson);
            sample.Save(tintPath,System.Drawing.Imaging.ImageFormat.Png);
        }
        await Js("window.testTint=undefined;call('coverTint',{src:"+json.Serialize(new Uri(tintPath).AbsoluteUri)+"}).then(v=>testTint=v)");
        await WaitJs("Array.isArray(testTint)&&testTint.length===3&&testTint[0]>160");
        await Check("Edition.adaptive(schemes.Adaptive).dark");
        if(covers.Tint(new Uri(Path.Combine(data,"card.png")).AbsoluteUri)!=null)throw new Exception("Unexpected artwork path");
        await Js("state.look=wasLook;applyLook();delete state.dashboard;delete state.sidebar;render()");

        await Js("$('homeEdit').click();dialog.querySelector('[name=name]').value='River';$('homeRows').querySelector('[data-widget=journey] [data-step]').click();$('homeRows').querySelector('[data-widget=added] input').click();$('homeStart').value='all';dialog.querySelector('form').requestSubmit()");
        await Check("state.dashboard.order[4]==='journey' && state.startView==='all' && $('heading').textContent.includes('River') && state.dashboard.hidden.includes('added')");
        ClientSize=new Size(810,510);
        await Shot("home-small");
        await Check("$('collection').scrollWidth<=$('collection').clientWidth+1 && document.querySelector('header').scrollWidth<=document.querySelector('header').clientWidth+1");
        await Js("$('search').value='Glasshouse';$('search').dispatchEvent(new Event('input'))");
        await Check("page==='all' && $('search').value==='Glasshouse'");
        await Js("delete state.dashboard;state.sidebar=oldSidebar;state.startView=oldStartup;navigate('all')");
        await Js("state.sidebar=Sidebar.layout({menu:[]},state.shelves);state.historyOpen=false;render()");
        await Check("$('sideScroll').scrollHeight<=$('sideScroll').clientHeight");
        await Js("state.sidebar=oldSidebar;render()");
        ClientSize=initial;
    }
    async Task Navigation8(){
        var initial=ClientSize;
        ClientSize=new Size(1280,820);
        await Js("window.pinsBefore=state.dockPins;window.denseBefore=state.fullControls;delete state.dockPins;state.fullControls=false;start(current()||state.books[0],14,false);setExpanded(false);paintPins();$('status').hidden=$('undoSeek').hidden=true");
        await Check("$('dockPins').children.length===1 && !$('sleep').offsetWidth && $('morePlayer').offsetWidth");
        await Js("$('morePlayer').click();dialog.querySelector('[data-pin=sleep]').click()");
        await Check("state.dockPins.includes('sleep') && $('dockPins').children.length===2");
        await Shot("player-tools");
        await Js("dialog.querySelector('[data-tool=sleep]').click()");
        await Check("dialog.open && !document.getElementById('listenTools')");
        await Js("dialog.close();$('morePlayer').click();$('showAllControls').click();dialog.close()");
        await Check("$('sleep').offsetWidth && !$('dockPins').firstChild.offsetWidth");
        await Js("state.dockPins=pinsBefore;state.fullControls=denseBefore;paintPins();setExpanded(true)");
        await Shot("player-more");
        await Js("setExpanded(false)");
        ClientSize=new Size(810,510);
        await Shot("dock-small");
        await Check("$('player').scrollWidth<=$('player').clientWidth+1 && $('volume').offsetWidth>30");
        await Js("saved()");
        ClientSize=initial;
    }
    async Task Navigation9(){
        var initial=ClientSize;
        ClientSize=new Size(1280,820);
        await Js("$('settings').click();$('prefSections').children[1].click()");
        await Check("!settingsPanel.querySelector('[data-do=studio]').hidden && settingsPanel.querySelector('[data-do=sidebar]').hidden");
        await Check("settingsPanel.open && settingsPanel.offsetWidth<=innerWidth-40 && settingsPanel.offsetHeight<=innerHeight-32 && settingsPanel.getBoundingClientRect().left>=18");
        await Shot("settings-new");
        await Js(@"window.beforeSettingsClose=page;
            {const field=$('findSettings');field.value='Audio';field.select();
            field.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true}));
            for(const type of ['pointerup','click'])settingsPanel.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,clientX:1,clientY:1}))}");
        await Check("settingsPanel.open && $('findSettings').value==='Audio'");
        await Js("$('findSettings').value='jellyfin';$('findSettings').dispatchEvent(new Event('input'))");
        await Check("!settingsPanel.querySelector('[data-do=connections]').hidden && settingsPanel.querySelector('[data-do=studio]').hidden");
        await Js("$('dismissSettings').click();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true}));window.paletteSearch=q=>{$('commandQuery').value=q;$('commandQuery').dispatchEvent(new Event('input'))};paletteSearch('Glasshouse')");
        await Check("!settingsPanel.open && page===beforeSettingsClose && $('commands').open && $('commandResults').textContent.includes('Glasshouse')");
        await Shot("palette");
        await Js("paletteSearch('did not finish');$('commandQuery').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
        await Check("page==='dnf' && !$('commands').open");
        await Js("$('commandTrigger').click();paletteSearch('bookcase');$('commandQuery').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))");
        await Check("$('commandQuery').getAttribute('aria-activedescendant')==='command-1'");
        await Js("paletteSearch('smart resume');$('commandQuery').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
        await Check("dialog.open && $('smartResume')");
        await Js("dialog.querySelector('.settingsBack').click()");
        await Check("settingsPanel.open && document.activeElement.dataset.do==='playbackPrefs'");
        await Js("$('dismissSettings').click();navigate('all')");
        ClientSize=initial;
    }
    async Task Navigation10(){
        var initial=ClientSize;
        ClientSize=new Size(1280,820);
        await Js("window.origPrefs={sidebar:state.sidebar,navPreset:state.navPreset,fullControls:state.fullControls,navLayouts:state.navLayouts,dockPins:state.dockPins};state.navLayouts={};state.sidebar=Sidebar.layout({menu:['stats','progress']},state.shelves);delete state.navPreset;showSettings();settingsPanel.querySelector('[data-do=navigation]').click()");
        await Check("document.querySelectorAll('#profiles label').length===4");
        await Shot("presets");
        await Js("dialog.querySelector('input[value=simple]').click();dialog.querySelector('form').requestSubmit()");
        await Check("state.navPreset==='simple' && state.sidebar.hidden.includes('stats') && $('settings').offsetWidth>0");
        await Js("selectNavigation('power')");
        await Check("state.fullControls && !state.sidebar.hidden.includes('progress')");
        ClientSize=new Size(810,510);
        await Shot("power-small");
        await Check("$('player').scrollWidth<=$('player').clientWidth+1 && $('settings').offsetWidth && $('commandTrigger').offsetWidth");
        await Js("navigate('all');$('libraryPages').firstChild.focus();$('libraryPages').firstChild.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}))");
        await Check("document.activeElement===$('libraryPages').children[1]");
        ClientSize=new Size(1280,820);
        await Js("selectNavigation('balanced');navigate('all');$('commandTrigger').click();$('commandQuery').value='downloads';$('commandQuery').dispatchEvent(new Event('input'));$('palettePin').click();$('commands').close()");
        await Check("$('sidePins').querySelector('button').title==='Offline downloads'");
        await Js("$('sidePins').querySelector('button').click()");
        await Check("dialog.open && dialog.dataset.settings==='downloads'");
        await Js("dialog.close();navigate('home')");
        await Shot("navigation");
        await Js("selectNavigation('simple');selectNavigation('balanced')");
        await Check("state.sidebar.pins.includes('settings:downloads') && !$('sidePins').hidden");
        await Js("selectNavigation('original')");
        await Check("state.sidebar.menu[0]==='stats' && state.sidebar.menu[1]==='progress'");
        await Js("Object.assign(state,origPrefs);paintPins();navigate('all');saved()");
        ClientSize=initial;
    }
    async Task SidebarTest(){
        await Js("state.sidebar=Sidebar.layout({menu:[]},state.shelves)");
        await Js("navigate('all');$('status').hidden=$('undoSeek').hidden=true;if(!$('historyNav').hidden)$('historyToggle').click()");
        await Check("$('nav').firstChild.dataset.id==='all' && $('nav').children[1].dataset.id==='progress' && $('historyNav').hidden && !$('shelves').hidden");
        await Js("$('historyToggle').click();$('historyNav').querySelector('[data-id=finished]').click()");
        await Check("page==='finished' && document.activeElement.matches('[aria-current]') && !$('historyNav').hidden");
        await Js("$('historyNav').querySelector('[data-id=dnf]').click();$('historyToggle').click();render()");
        await Check("page==='dnf' && $('historyNav').hidden && $('historyToggle').getAttribute('aria-expanded')==='false'");
        await Js("navigate('all');$('shelvesToggle').click();render()");
        await Check("$('shelves').hidden && $('shelvesToggle').getAttribute('aria-expanded')==='false'");
        await Js("$('shelvesToggle').click();$('queueButton').click()");
        await Check("dialog.open && $('queueChoices')");
        await Js("dialog.close();window.pinCheck=()=>['settings','mystery','scan'].every(id=>{const r=$(id).getBoundingClientRect();return r.bottom<=$('player').getBoundingClientRect().top && r.left>=0 && r.right<=document.querySelector('aside').clientWidth})");
        ClientSize=new Size(1280,840);
        await Task.Delay(200);
        await Shot("sidebar");
        await Check("pinCheck() && $('sideScroll').scrollHeight<=$('sideScroll').clientHeight");
        await DragSidebar("#nav [data-side=case]","#nav [data-side=all]");
        await Check("state.sidebar.menu[0]==='case' && page==='all' && $('drop').hidden && !dialog.open");
        await Js("window.openSide=()=>{$('settings').click();settingsPanel.querySelector('[data-do=sidebar]').click()};openSide()");
        await DragSidebar("#sideRows [data-side=progress]","#sideRows [data-side=case]");
        await Js("$('sideRows').querySelector('[data-side=stats] input').click()");
        await Check("$('nav').firstChild.dataset.id==='progress' && $('nav').querySelector('[data-side=stats]').hidden && !state.sidebar.hidden.length && state.sidebar.menu[0]==='case'");
        await Shot("custom-sidebar");
        await Js("dialog.querySelector('.secondary').click()");
        await WaitJs("!dialog.open && $('nav').firstChild.dataset.id==='case' && !$('nav').querySelector('[data-side=stats]').hidden");
        await Js("document.querySelector('aside').dispatchEvent(new MouseEvent('contextmenu'));$('sideReset').click();dialog.querySelector('form').requestSubmit()");
        await WaitJs("!dialog.open && state.sidebar.menu[0]==='all'");
        ClientSize=new Size(810,510);
        await Task.Delay(200);
        await Shot("sidebar-small");
        await Check("pinCheck() && $('sideScroll').scrollWidth<=$('sideScroll').clientWidth && $('sideScroll').scrollHeight<=$('sideScroll').clientHeight");
        await Js("window.shelfTotal=state.shelves.length;for(let i=0;i<24;i++)state.shelves.push({id:uid(),name:'Long shelf name for audiobooks '+i});navigate(state.shelves.at(-1).id)");
        await Check("$('sideScroll').scrollTop>0 && pinCheck() && $('sideScroll').scrollWidth<=$('sideScroll').clientWidth && $('shelves').lastChild.getBoundingClientRect().bottom<=$('settings').getBoundingClientRect().top");
        await Js("state.shelves.length=shelfTotal;navigate('all');saved()");
        await Js("openSide();$('sideRows').querySelector('[data-side=progress] [data-move]').click();$('sideRows').querySelector('[data-side=fav] input').click()");
        await Shot("custom-small");
        await Check("dialog.scrollHeight<=dialog.clientHeight+1 && dialog.scrollWidth<=dialog.clientWidth && $('nav').firstChild.dataset.id==='progress'");
        await Js("dialog.querySelector('[data-tab=shelves]').click();$('sideRows').querySelector('input').click()");
        await Check("$('shelves').firstChild.hidden && state.shelves.length===1");
        await Js("$('sideRows').querySelector('input').click();dialog.querySelector('[data-tab=tools]').click();$('sideRows').querySelector('[data-side=mystery] input').click()");
        await Check("$('mystery').hidden && $('sideRows').querySelector('[data-side=settings] input').disabled");
        await Js("dialog.querySelector('form').requestSubmit()");
        await Check("state.sidebar.hidden.includes('fav') && restorePlan(JSON.parse(exportData())).sidebar.menu[0]==='progress' && !errors.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SIDEBAR PASS\n");
    }
    async Task ShelfTest(){
        await Js("document.querySelector('[data-do=new]').click();$('autoShelf').click();dialog.querySelector('[name=name]').value='Island escapes';dialog.querySelector('[name=match]').value='The Islands';dialog.querySelector('form').requestSubmit()");
        await Check("shelf().rule.match==='The Islands' && document.querySelectorAll('#collection article').length===4 && restorePlan(JSON.parse(exportData())).shelves.some(s=>s.rule?.match==='The Islands')");
        await Js("$('mystery').click();$('roll').click();window.firstPick=$('mysteryResult').firstChild.dataset.id;$('roll').click()");
        await Check("firstPick!==$('mysteryResult').firstChild.dataset.id && book(firstPick).series==='The Islands'");
        await Shot("mystery");
        await Js("dialog.close();$('assign').click();dialog.querySelector('[name=rating]').value=6;dialog.querySelector('form').requestSubmit()");
        await Check("shelf().rule.rating===6 && !$('collection').querySelector('article')");
        await Js("state.shelves.pop();navigate('all')");
        File.AppendAllText(Path.Combine(home,"results.txt"),"DISCOVERY PASS\n");
        await Js("navigate('all');$('status').hidden=true;$('stackView').click()");
        await Check("state.stackSeries && document.querySelector('.bookStack .open').children.length===4 && document.querySelector('article:not(.bookStack)')");
        await Shot("stacks");
        await Js("window.stackTop=()=>document.querySelector('.bookStack .cover:nth-last-child(2) .cloth span').textContent;window.vol2=state.books.find(b=>b.series==='The Islands'&&b.volume===2);state.trackingPaused=true;start(vol2)");
        await WaitJs("!audio.paused && stackTop()===vol2.title");
        await Js("audio.pause();render()");
        await Check("stackTop()===vol2.title");
        await Js("start(vol2,19.55)");
        await WaitJs("vol2.done && stackTop()==='The Mapmakers'");
        await Js("start(vol2,0,false)");
        await Check("stackTop()===vol2.title");
        await Js("stopPlayer();vol2.played=vol2.pos=0;state.trackingPaused=false;render()");
        await Js("window.finishedBook=state.books.find(b=>b.title==='Kingfisher');state.trackingPaused=true;start(vol2,14,false);setSpeed(1.4);start(finishedBook,2,false);setSpeed(.8);start(vol2,14,false)");
        await WaitJs("!audio.seeking && audio.readyState>0");
        await Check("audio.playbackRate===1.4 && finishedBook.speed===.8");
        await Js("seek(3);$('undoSeek').click()");
        await Check("Math.abs(vol2.pos-14)<.1 && audio.paused");
        await Js("vol2.pausedAt=Date.now()-360000;mediaControl('play')");
        await WaitJs("!audio.paused && audio.currentTime>=3.9 && audio.currentTime<8");
        await Check("Math.abs(librarySnapshot().books.find(b=>b.id===vol2.id).pos-14)<.2");
        await Js("mediaControl('pause');stopPlayer();for(const b of [vol2,finishedBook]){b.played=b.pos=0;b.speed=1;delete b.pausedAt}state.trackingPaused=false;render()");
        await Check("audio.paused && navigator.mediaSession");
        await Js("start(vol2,5,false);setMediaPriority(true)");
        await WaitJs("state.mediaPriority");
        if(registered!=4)throw new Exception("Media controls unavailable");
        var mediaKey=System.Windows.Forms.Message.Create(Handle,0x312,(IntPtr)4200,IntPtr.Zero);
        WndProc(ref mediaKey);
        await WaitJs("!audio.paused");
        WndProc(ref mediaKey);
        await WaitJs("audio.paused");
        await Js("setMediaPriority(false);stopPlayer();vol2.played=vol2.pos=0;delete vol2.pausedAt;state.activity.days={};render()");
        await WaitJs("!state.mediaPriority");
        if(registered!=0)throw new Exception("Media controls not released");
        File.AppendAllText(Path.Combine(home,"results.txt"),"RESUME AND UNDO PASS\n");
        await Js("document.querySelector('.bookStack .open').click()");
        await Check("Array.from(document.querySelectorAll('.stackList [data-id]'),r=>book(r.dataset.id).volume).join()==='1,2,3,4'");
        await Js("document.querySelector('.stackList [data-do=details]').click()");
        await Check("focusBook.volume===1 && dialog.querySelector('.detail')");
        await Js("dialog.close();$('search').value=focusBook.title;render()");
        await Check("!document.querySelector('.bookStack') && document.querySelector('article').dataset.id===focusBook.id");
        await Js("navigate('progress')");
        await Check("$('stackView').hidden");
        await Js("navigate('all');document.querySelector('[data-do=grid]').click()");
        await Check("!state.stackSeries && document.querySelectorAll('#collection article').length===state.books.length");
        File.AppendAllText(Path.Combine(home,"results.txt"),"STACKS PASS\n");
    }
    async Task CalendarTest(){
        await Js("window.realHistory=state.activity;window.demoYear=2024;state.activity={days:{},completed:{},goals:{2024:{books:12,hours:160}}};for(let m=0;m<12;m++)for(let i=1;i<=28;i++){if((i*7+m)%11<3+m%7)state.activity.days[Library.dayKey(new Date(2024,m,i))]=300+(i*439+m*1309)%4200}state.activity.days['2024-02-29']=3600;state.books.slice(0,7).forEach((b,i)=>state.activity.completed[b.id]={2024:i===0?'2024-02-29':Library.dayKey(new Date(2024,i+1,i+4))});statsYear=demoYear;navigate('stats')");
        await Check("document.querySelectorAll('.months button').length===12 && document.querySelectorAll('.finishTrail button').length===7");
        await Shot("year-log");
        await Js(@"window.jtab=name=>Array.from($('jrNav').children).find(x=>x.dataset.value===name).click();
          for(let i=0;i<28;i++)Habits.note(state.activity,state.books[i%4],12,new Date(2024,2,i+1,i%24).getTime(),1.5);
          jtab('patterns')");
        await Check("document.querySelectorAll('.jrHeat button').length===366 && document.querySelectorAll('.jrClock button').length===24");
        await Shot("v8-patterns");
        await Js("document.querySelector('.jrClock button').click()");
        await Check("dialog.open");await Js("dialog.close();jtab('records')");
        await Check("$('jrDetail').textContent.includes('1.50') && document.querySelector('.jrBook')");
        await Js("document.querySelector('[data-jr=rewards]').click()");
        await Check("document.querySelectorAll('.jrRewards>div').length===9");
        await Js("dialog.close();jtab('timeline');document.querySelector('[data-jr=share]').click()");
        await WaitJs("$('jrPreview')?.querySelector('canvas')&&!$('jrSave').disabled");
        await Js("$('jrShape').selectedIndex=1;$('jrShape').dispatchEvent(new Event('change'))");
        await WaitJs("$('jrPreview').firstChild.height===1440&&!$('jrSave').disabled");
        await Js("$('jrSave').click()");
        await WaitJs("$('jrMessage').textContent==='PNG saved.'");
        await Js("dialog.close();jtab('series')");
        await Check("document.querySelector('.jrSeries')");
        await Js("jtab('universe');document.querySelector('[data-jr=plus]').click()");
        await Check("document.querySelectorAll('.jrStars button').length===state.books.length");
        await Shot("v8-stars");
        await Js("document.querySelector('.jrStars button').click()");
        await Check("dialog.open");await Js("dialog.close();jtab('devices')");
        await Check("$('jrAccount')&&!errors.length");await Js("jtab('overview')");

        await Js("document.querySelector('[data-do=passport]').click()");
        await Check("dialog.open && document.querySelectorAll('.stamp').length===7 && document.querySelectorAll('.awardList').length===2 && [...document.querySelectorAll('.awardList')].every(list=>list.querySelectorAll('.award').length===6) && document.querySelectorAll('.earned').length>=2");
        await Shot("passport");
        await Js("dialog.close();window.beforeRewards=state.bookcase;navigate('case');addToCase(0);$('pickArt').click();dialog.querySelector('[data-art=cup]').click()");
        await Check("document.querySelector('.caseItem.cup use').getAttribute('href')==='#orn-cup'");
        await Js("state.bookcase=beforeRewards;navigate('stats')");
        File.AppendAllText(Path.Combine(home,"results.txt"),"PASSPORT PASS\n");
        await Js("$('journeyBooks').scrollIntoView({block:'start'})");
        await Shot("year-books");
        await Js("document.querySelector('[data-month=\"1\"]').click()");
        await Check("document.querySelectorAll('.calendar button').length===29 && document.querySelectorAll('.finishTrail button').length===1");
        await Js("document.querySelector('.calendar button:last-child').click();refreshStatistics()");
        await Check("$('dayNote').textContent.includes('1 hr') && document.querySelector('.finishTrail button').dataset.id===state.books[0].id");
        await Js("$('clearDates').click();$('finishSort').value='earliest';$('finishSort').dispatchEvent(new Event('change'))");
        await Check("document.querySelector('.finishTrail button').dataset.id===state.books[0].id && document.querySelectorAll('.finishTrail button').length===7");
        Size before=ClientSize;
        ClientSize=new Size(840,580);
        await Js("applyLook(normaliseLook({scheme:'Midnight',modern:true}));$('collection').scrollTop=0");
        await Shot("year-small");
        await Check("$('collection').scrollWidth<=$('collection').clientWidth && !errors.length");
        ClientSize=before;
        await Js("applyLook();state.activity=realHistory;statsYear=new Date().getFullYear();journeySort='latest';navigate('stats')");
        File.AppendAllText(Path.Combine(home,"results.txt"),"CALENDAR PASS\n");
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
        await Js("dialog.querySelector('[data-do=findCover]').click()");
        string sample=Path.Combine(home,"upload test #1.png");
        File.WriteAllText(sample,"invalid image");
        await ChooseCoverFile(sample);
        await WaitJs("$('coverStatus').textContent.includes('another JPEG') && $('useCover').disabled");
        File.Copy(Path.Combine(home,"chapters.png"),sample,true);
        await ChooseCoverFile(sample);
        await WaitJs("$('coverResults').querySelector('img')?.naturalWidth>0 && !$('useCover').disabled");
        await Js("$('cancelCover').click()");
        await Check("testBook.customCover.endsWith('/openlibrary-44.jpg')");
        await Js("dialog.close();details(finishedBook);dialog.querySelector('[data-do=findCover]').click()");
        await ChooseCoverFile(sample);
        await WaitJs("!$('useCover').disabled");
        await Shot("local-preview");
        File.Delete(sample);
        await Js("$('useCover').click()");
        await WaitJs("finishedBook.customCover?.includes('/local-') && dialog.querySelector('.chosenArt')?.naturalWidth>0");
        await Check("!finishedBook.customCover.includes('upload') && !errors.length");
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
    async Task PreferencesTest(){
        ClientSize=new Size(840,580);
        await Task.Delay(180);
        await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);window.previousLook=state.look.scheme;window.tabPrefs=action=>settingsPanel.querySelector('[data-do='+action+']').click();window.toSettings=()=>dialog.querySelector('.settingsBack').click();$('status').hidden=true;navigate('all');$('settings').click()");
        await Check("settingsPanel.open && settingsPanel.querySelectorAll('[data-do]').length===21 && settingsPanel.querySelector('[data-do=wizHealth]') && settingsPanel.querySelector('[data-do=storage]') && settingsPanel.scrollWidth<=settingsPanel.clientWidth");
        await Shot("settings-small");
        await Js("$('trueBlack').click()");
        await Check("state.look.scheme==='Black' && getComputedStyle(document.documentElement).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle($('player')).backgroundColor==='rgb(0, 0, 0)' && getComputedStyle(document.querySelector('aside')).backgroundColor==='rgb(0, 0, 0)'");
        await Js("tabPrefs('playbackPrefs')");
        await Check("dialog.open && $('smartResume') && $('mediaPriority') && $('fadePref') && $('bedPref') && $('queuePref')");
        await Js("window.oldMode=state.chapterTime;$('chapterPref').click()");
        await Check("state.chapterTime!==oldMode && timeMode.getAttribute('aria-pressed')===String(!oldMode)");
        await Js("$('chapterPref').click();toSettings();tabPrefs('appearance')");
        await Check("!reading && dialog.open && $('readerFont') && $('readerLayout')");
        await Js("dialog.querySelector('[data-theme=black]').click()");
        await Check("state.theme==='black' && !document.body.dataset.paper");
        await Js("dialog.querySelector('[data-theme=sepia]').click();toSettings();tabPrefs('casePrefs')");
        await Check("$('caseHomePref').checked===state.bookcase.home && $('caseSizePref').valueAsNumber===state.bookcase.scale");
        await Js("toSettings();tabPrefs('ambience')");
        await Check("dialog.open && $('sceneVolume')");
        await Js("toSettings();tabPrefs('tracking');dialog.querySelector('[data-do=annualGoals]').click()");
        await Check("dialog.querySelector('[name=hours]') && dialog.querySelector('.settingsBack')");
        await Js("toSettings();tabPrefs('customise');dialog.querySelector('[data-scheme=Blush]').click();toSettings()");
        await Check("settingsPanel.open && state.look.scheme==='Black' && document.documentElement.hasAttribute('data-black')");
        foreach(string section in new[]{"folders","libraryTools","downloads","connections","updates","help"}){
            await Js("tabPrefs('"+section+"')");
            await WaitJs("dialog.open && dialog.dataset.settings==='"+section+"' && dialog.querySelector('.settingsBack')");
            await Js("toSettings()");
            await Check("settingsPanel.open && document.activeElement.dataset.do==='"+section+"'");
        }
        ClientSize=new Size(1280,840);
        await Task.Delay(180);
        await Shot("black-settings");
        await Js("$('dismissSettings').click();$('collection').scrollTop=0");
        await Shot("true-black");
        await Js("$('collection').scrollTop=$('collection').scrollHeight;window.shelfY=$('collection').scrollTop;expandPlayer.click()");
        await Shot("expanded-black");
        await Check("!playerInfo.hidden && getComputedStyle($('player')).backgroundColor==='rgb(0, 0, 0)'");
        await Js("expandPlayer.click()");
        await Check("playerInfo.hidden && $('collection').scrollTop===shelfY");
        await Js("document.dispatchEvent(new KeyboardEvent('keydown',{key:',',ctrlKey:true}))");
        await Check("settingsPanel.open && $('trueBlack').checked");
        await Js("$('trueBlack').click();$('dismissSettings').click()");
        await Check("state.look.scheme===previousLook && state.theme==='sepia' && !errors.length");
        await Js("navigate('case')");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SETTINGS PASS\n");
    }
    async Task AppearanceTest(){
        await Js("state.allSort='rating';navigate('all');window.rootEl=document.documentElement;window.chooseLook=s=>dialog.querySelector('button[data-scheme='+s+']').click();$('customise').click()");
        await Check("dialog.open && dialog.querySelectorAll('button[data-scheme]').length===17 && rootEl.dataset.scheme==='Evergreen'");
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
    async Task DeskTest(){
        await Js("listeningPlan({...testBook,id:uid(),pos:1800,duration:23400,speed:2});dialog.querySelectorAll('[data-days]')[1].click()");
        await Check("$('pacePreview').textContent.includes('26 min left today') && dialog.scrollWidth<=dialog.clientWidth");
        await Shot("planner");
        await Js("dialog.close()");
        await Js("details(testBook);dialog.querySelector('[data-do=plan]').click();dialog.querySelector('[data-days]').click()");
        await Check("$('deadline').value===Library.dayKey(new Date()) && $('pacePreview').textContent.includes('Due today')");
        await Js("dialog.querySelectorAll('[data-days]')[1].click();dialog.querySelector('form').requestSubmit()");
        await Check("testBook.plan.start===testBook.pos && restorePlan(JSON.parse(exportData())).books.find(x=>x.id===testBook.id).plan.by===testBook.plan.by");
        await Js("dialog.close();window.another=state.books.find(b=>b!==testBook&&!b.done);window.extraMark={id:uid(),chapter:'Evening',at:1,note:'The harbour at sunset'};(another.bookmarks??=[]).push(extraMark);pages.dispatchEvent(new KeyboardEvent('keydown',{key:'b',ctrlKey:true,shiftKey:true,bubbles:true}))");
        await Check("dialog.open && $('deskList').textContent.includes('Return here') && $('deskList').textContent.includes('harbour at sunset') && testBook.bookmarks.length===1");
        await Shot("desk");
        await Js("$('deskQuery').value='WELLS return';$('deskQuery').dispatchEvent(new Event('input'));$('deskKind').value='excerpt';$('deskKind').dispatchEvent(new Event('change'))");
        await Check("$('deskList').children.length===1 && $('deskList').textContent.includes('Return here')");
        await Js("dialog.querySelector('[data-open=card]').click();dialog.querySelector('[data-palette=Midnight]').click();$('cardTime').click()");
        await Check("$('quotePreview').ariaLabel===testBook.bookmarks[0].excerpt && $('cardText').value==='quote' && dialog.scrollWidth<=dialog.clientWidth");
        await Js("$('cardText').value='note';$('cardText').dispatchEvent(new Event('change'))");
        await Check("$('quotePreview').ariaLabel==='Return here'");
        await Js("$('cardText').value='quote';$('cardText').dispatchEvent(new Event('change'));$('cardTime').click();$('saveCard').click()");
        await WaitJs("$('cardResult').textContent.includes('PNG saved')");
        using(var card=new Bitmap(Path.Combine(data,"card.png"))){
            if(card.Width!=1440||card.Height!=1800||card.GetPixel(2,2)==card.GetPixel(2,1798))throw new Exception("Invalid exported quote card");
        }
        await Shot("quote-card");
        await Js("$('cardBack').click()");
        await Check("$('deskQuery').value==='WELLS return' && $('deskList').children.length===1");
        await Js("dialog.querySelector('[data-desk=plans]').click()");
        await Check("$('deskList').textContent.includes(testBook.title) && $('deskList').textContent.includes('7 days')");
        await Js("dialog.querySelector('[data-plan]').click();$('clearPlan').click()");
        await Check("!testBook.plan && $('deskList') && !errors.length");
        await Js("another.bookmarks.pop();dialog.close();showMarks(testBook);dialog.querySelector('[data-do=quote]').click()");
        await Check("$('quotePreview').ariaLabel===testBook.bookmarks[0].excerpt");
        await Js("$('cardBack').click()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"READING DESK PASS\n");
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
        await Check("$('settingsPanel').open && $('settingsPanel').querySelector('[data-do=connections]')");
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
    async Task LibraryToolsTest(){
        await Js("window.activeId=current().id;window.initialCount=state.books.length;window.restorePos=current().pos;$('settings').click();$('settingsPanel').querySelector('[data-do=libraryTools]').click()");
        await Check("$('saveBackup') && $('moveLibrary') && $('readBackup')");
        await Shot("library-tools");
        await Check("restorePlan(JSON.parse(exportData())).books.length===initialCount && !exportData().includes('accessToken')");
        await Check("(()=>{const bad=JSON.parse(exportData());bad.books[0].tracks[0].src='https://example.invalid/untrusted';try{restorePlan(bad);return false}catch{return true}})()");
        await Check("(()=>{const t=testBook.tracks[0],m={...t,src:t.src.replace('Glasshouse','new/Glasshouse')};return relinkPlan([testBook],[m,{...m,src:m.src.replace('new','other')}]).length===0})()");
        await Js("$('saveBackup').click()");
        await WaitJs("$('toolsNotice').textContent.includes('Backup saved')");
        await Js("current().rating=1;current().bookmarks=[];state.bookcase.rows=[];state.shelves=[]");
        dynamic doc=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.getDocument","{}"));
        var query=json.Serialize(new {nodeId=doc["root"]["nodeId"],selector="#backupFile"});
        dynamic picker=json.DeserializeObject(await web.CallDevToolsProtocolMethodAsync("DOM.querySelector",query));
        await web.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",json.Serialize(new {nodeId=picker["nodeId"],files=new[]{Path.Combine(data,"export.pagewave")}}));
        await WaitJs("$('restoreNotice') || $('toolsNotice')?.textContent.includes('could not')");
        await Check("$('restoreNotice')");
        await Js("dialog.querySelector('form').requestSubmit()");
        await WaitJs("!dialog.open && book(activeId).rating===6 && book(activeId).bookmarks.length && state.bookcase.rows.length && state.shelves.length");
        await Check("book(activeId).pos===restorePos && state.books.length===initialCount");
        await Js("window.testBook=book(activeId);state.current=activeId;queue=Library.chapters(testBook);loadBookRate(testBook);updatePlayer();navigate('case')");
        scanFixture=Path.Combine(data,"Relink-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(scanFixture);
        File.Copy(Path.Combine(home,"../fixtures/Glasshouse #1.m4b"),Path.Combine(scanFixture,"Glasshouse #1.m4b"));
        await Js("window.keepArt=testBook.customCover;relinkFolder(testBook)");
        await WaitJs("dialog.querySelector('[name=move]')");
        await Js("dialog.querySelector('form').requestSubmit()");
        await Check("testBook.tracks[0].src.includes('Relink-') && testBook.customCover===keepArt && testBook.pos===restorePos && testBook.bookmarks.length && state.books.length===initialCount");
        File.AppendAllText(Path.Combine(home,"results.txt"),"LIBRARY TOOLS PASS\n");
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
    async Task SwitchTest(string id){
        await Js("chooseListener();$('listenerPanel').querySelectorAll('[data-listen]')[people().findIndex(p=>p.id==='"+id+"'||p.name==='"+id+"')].click()");
        await Task.Delay(650);
        await WaitJs("!switchingListener && (listener.id==='"+id+"' || listener.name==='"+id+"')");
    }
    async Task ProfilesTest(){
        await Task.Delay(700);
        await WaitJs("ownerActive() && !scanning && state.books.length>1");
        await Js("chooseListener();editListener(listener);window.artForm=$('personForm');artForm.querySelector('[value=moon]').click()");
        await Check("$('portraitPreview').firstChild.dataset.face==='moon' && listener.avatar==='library' && artForm.querySelectorAll('label .portrait svg').length===8");
        await Shot("profile-editor");
        await Js("document.createElement('canvas').toBlob(blob=>{const files=new DataTransfer();files.items.add(new File([blob],'sample.png',{type:'image/png'}));$('portraitFile').files=files.files;$('portraitFile').dispatchEvent(new Event('change'))})");
        await WaitJs("$('portraitPreview').querySelector('img')?.naturalWidth && !$('removePhoto').hidden");
        await Js("artForm.querySelector('[value=library]').click()");
        await Check("!$('portraitFile').files.length && $('removePhoto').hidden && !$('portraitPreview').querySelector('img')");
        await Js("$('cancelProfile').click();$('listenerPanel').close();listener.photo='pagewave.svg';paintListener();document.body.classList.add('thinNav')");
        await WaitJs("$('listeners').querySelector('img').naturalWidth && $('listeners').querySelector('img').offsetWidth>=36");
        await Js("delete listener.photo;paintListener()");
        await Check("$('listeners').querySelector('.portrait svg').getBoundingClientRect().width>=36");
        await Shot("profile-collapsed");
        await Js("document.body.classList.remove('thinNav')");
        await Js("window.errors=[];stopPlayer();state.scanOnLaunch=false;state.books[0].pos=9;state.books[0].rating=6;state.books[0].bookmarks=[{note:'Owner only',at:3}];$('listeners').click();$('newListener').click();$('personForm').elements.name.value='River';$('personForm').requestSubmit()");
        await WaitJs("household.ask && household.members.length===1 && $('listenerPanel').open");
        await Shot("profiles");
        await Js("editListener(household.members[0]);$('personForm').querySelector('[value=star]').click();$('personForm').requestSubmit()");
        await WaitJs("household.members[0].avatar==='star' && $('newListener')");
        await SwitchTest("River");
        await Check("$('listeners').querySelector('.portrait').dataset.face==='star' && $('listeners').textContent.includes('River')");
        await Shot("profile-sidebar");
        await Check("!ownerActive() && state.books[0].pos===0 && !state.books[0].rating && !state.books[0].bookmarks && !state.current && !state.shelves.length");
        await Js("state.books[0].pos=4;state.books[0].rating=3;state.books[0].bookmarks=[{at:2,note:'Private'}];saved()");
        await SwitchTest("owner");
        await Check("state.books[0].pos===9 && state.books[0].rating===6 && state.books[0].bookmarks[0].note==='Owner only'");
        await SwitchTest("River");
        await Check("state.books[0].pos===4 && state.books[0].rating===3 && state.books[0].bookmarks[0].note==='Private'");
        await SwitchTest("owner");
        await Js("chooseListener();editListener(household.members[0]);window.pf=$('personForm');pf.elements.newPin.value=pf.elements.confirmPin.value='0359';pf.elements.access.value='selected';pf.querySelector('[name=allow][value='+CSS.escape(state.books[0].id)+']').checked=true;pf.requestSubmit()");
        await WaitJs("household.members[0].pin && $('lockListeners')");
        await Check("household.members[0].allowed.length===1 && household.members[0].pin.digest.length>30 && household.members[0].pin.salt.length===36");
        await Js("$('lockListeners').click()");
        await Task.Delay(650);
        await WaitJs("!listener && $('listenerPanel').open");
        await Js("$('listenerPanel').querySelectorAll('[data-listen]')[1].click();window.attempt=value=>{$('unlockForm').querySelector('input').value=value;$('unlockForm').requestSubmit()};attempt('1111')");
        await WaitJs("$('listenerMessage').textContent.includes('Incorrect')");
        await Check("!listener && !state.books.length");
        await Js("attempt('0359')");
        await Task.Delay(650);
        await WaitJs("listener?.name==='River' && state.books.length===1");
        await Check("state.books[0].pos===4 && !allowedAction('remove') && !allowedAction('scan')");
        await SwitchTest("owner");
        await Js("chooseListener();editListener(household.members[0]);window.f=$('personForm');f.elements.child.click();f.elements.minutes.value=15;f.elements.allowReading.checked=false;f.elements.clearPin.checked=true;f.requestSubmit()");
        await WaitJs("$('listenerMessage').textContent.includes('owner profile')");
        await Js("setListenerPin(household.owner,'4242').then(()=>f.requestSubmit())");
        await WaitJs("household.members[0].child && $('setupGuest')");
        await Js("$('setupGuest').click();f=$('personForm');f.elements.guestEnabled.checked=true;f.querySelector('[name=allow][value='+CSS.escape(state.books.find(b=>!b.remote).id)+']').checked=true;f.requestSubmit()");
        await WaitJs("household.guest?.enabled && $('lockListeners')");
        await Check("guardian(household.guest)===household.owner && guardian(household.members[0])===household.members[0]");
        await Shot("family");
        await SwitchTest("River");
        await Check("listener.child && listener.audioOnly && listener.minutes===15 && state.books.length===1 && !state.books[0].reader");
        await Js("state.trackingPaused=true;countChildTime(900,Date.now());start(state.books[0],1);chooseListener()");
        await Check("audio.paused && timeUp() && !$('newListener') && !$('listenerPanel').querySelector('[data-person]')");
        for(int round=0;round<2;round++){
            await Js("chooseListener();$('listenerPanel').querySelector('[data-listen=guest]').click();$('unlockForm').querySelector('input').value='4242';$('unlockForm').requestSubmit()");
            await Task.Delay(850);
            await WaitJs("listener?.guest && state.books.length===1");
            await Check("!state.books[0].pos && !state.books[0].rating && !household.guest.items");
            await Js("state.books[0].pos=3;state.books[0].rating=5;saved()");
            await SwitchTest("River");
            await Check("timeUp() && state.books[0].pos===4");
        }
    }
    async Task IntelligenceTest(){
        var fixture=new Uri(Path.GetFullPath(Path.Combine(home,"../fixtures/Glasshouse #1.m4b"))).AbsoluteUri;
        var damaged=Path.Combine(home,"broken-test.mp3");
        File.WriteAllText(damaged,"Not an audio file");
        if(Audio.CheckAudio(new Uri(damaged).AbsoluteUri,System.Threading.CancellationToken.None)!="decode"||
           Audio.CheckAudio("http://example.invalid/file.mp3",System.Threading.CancellationToken.None)!="skipped")
            throw new Exception("Audio integrity checks");
        await Js(@"window.errors=[];window.onerror=m=>errors.push(m);
          window.beforeExplore=state;
          window.ix=(op,key)=>Array.from(document.querySelectorAll('[data-ex]')).find(v=>v.dataset.ex===op&&(key==null||v.dataset.key===key));
          state={...state,explore:{},shelves:[],current:null,books:['The Glass Sea','The Lantern Keeper','City of Rain','The Long Crossing','A Distant Shore','The Glass Sea (GraphicAudio)'].map((title,i)=>({
            id:uid(),title,author:'Mae Vale',genre:'Epic fantasy',narrator:'T. Gale',series:i===5?'':'The Tide Archives',volume:[1,1.5,2,3,5][i],
            duration:4200,tracks:[{seconds:4200,src:i===0?"+json.Serialize(fixture)+@":i===1?"+json.Serialize(fixture+"-missing.mp3")+@":'https://stream.pagewave.invalid/'+i}],
            rating:i===0?6:0,played:i<3?42:0,pos:i===2?23:0,done:i<2,shelves:[],bookmarks:[]}))};
          navigate('all');document.querySelector('[data-id=explore]').click()");
        await Check("page==='explore'&&document.querySelectorAll('.ixPath li').length===5&&document.querySelector('.ixNext strong').textContent==='City of Rain'");
        await Shot("ix-universe");
        await Js(@"ix('route').click();const addStory=$('ixRoute').querySelector('[name=related]');
          addStory.value=state.books[5].id;addStory.dispatchEvent(new Event('change',{bubbles:true}));
          $('ixRoute').querySelector('[data-shift=""1""]').click();
          dialog.querySelector('form').requestSubmit()");
        await Check("document.querySelectorAll('.ixPath li').length===6&&document.querySelector('.ixPath strong').textContent==='The Lantern Keeper'");
        await Js("ix('tab','dna').click();ix('rank').click()");
        await Check("dialog.open&&dialog.querySelectorAll('.ixRow').length===3");
        await Js("dialog.close();ix('tab','editions').click();ix('prefer',state.books[5].id).click();ix('group').click();navigate('all')");
        await Check("state.books[5].preferredEdition&&$('collection').querySelectorAll('article').length===5&&document.querySelector('.ixBadge')");
        await Js("document.querySelector('.ixBadge').click();ix('match').click();dialog.querySelector('input:not(:disabled)').click();dialog.querySelector('form').requestSubmit()");
        await Check("Insights.works(state.books).length===6&&state.books[2].pos===23");
        await Js(@"window.oldIxCall=call;state.absSync={account:'test-calendar'};
          call=async op=>op==='wizSeries'?{linked:true,editions:[{name:'The Tide Archives',books:[{title:'Horizon',date:'2200-01-01',author:'Mae Vale'},{title:'Archived',date:'2000-01-01',author:'Mae Vale'}]}]}:null;
          ix('tab','calendar').click()");
        await WaitJs("document.querySelector('.ixRelease')?.textContent.includes('Horizon')");
        await Js("ix('past').click()");
        await Check("document.querySelector('.ixRelease')?.textContent.includes('Archived')");
        await Js("ix('upcoming').click();ix('follow').click();dialog.querySelector('input[name=series]').click();dialog.querySelector('form').requestSubmit()");
        await Check("!document.querySelector('.ixRelease')");
        await Js("call=oldIxCall;delete state.absSync;ix('tab','doctor').click();ix('scan').click()");
        await WaitJs("$('ixProgress')?.textContent.includes('2 files checked')");
        await Check("!$('collection').textContent.includes('Could not decode')");
        await Js("ix('tab','sets').click();ix('pin','epic').click()");
        await Check("shelf().rule.preset==='epic'&&$('collection').querySelectorAll('article').length===6&&!errors.length");
        await Js("state.books=state.books.slice(0,2);state.books[0].themes='Water';window.ixPlan=restorePlan(JSON.parse(exportData()))");
        await Check("ixPlan.books[0].themes==='Water'&&ixPlan.explore.routes[0].ids.length===2&&!ixPlan.explore.catalogue&&ixPlan.combineEditions");
        await Js("state=beforeExplore;navigate('all');saved()");
    }

    string shutdownMode;
    int shutdownReads,shutdownWrites,shutdownPages;
    async Task<object> ShutdownFixture(string op,System.Collections.Generic.Dictionary<string,object> args){
        if(op=="absRead"){
            shutdownReads++;
            if(shutdownMode=="offline")await Task.Delay(10000);
            if(shutdownMode=="busy")await Task.Delay(150);
            if(shutdownMode=="error")throw new IOException("Offline test");
            return new {user="reader",progress=new[]{new {libraryItemId="item",currentTime=shutdownMode=="conflict"?23:shutdownWrites==0?5:17,isFinished=false,lastUpdate=100}}};
        }
        if(op=="absWrite"){
            if(Convert.ToDouble(args["pos"])!=17)throw new Exception("Wrong final position");
            shutdownWrites++;return true;
        }
        if(op=="absReading"){shutdownPages++;return true;}
        throw new Exception("Unexpected request "+op);
    }
    async Task ShutdownTest(){
        await WaitJs("ownerActive() && !!state.activity");
        shutdownMode=Environment.GetCommandLineArgs().Last();
        await Js(@"window.fixtureBook={id:uid(),title:'Exit test',absId:'item',absKey:'fixture',tracks:[{src:'file:///book.m4b',name:'Book',seconds:42}],duration:42,played:1,pos:5,done:false,shelves:[],absBase:{pos:5,done:false,revision:'100'}};
          state.books=[fixtureBook];state.current=fixtureBook.id;state.absSync={account:'fixture',user:'reader'}");
        if(shutdownMode=="page")await Js("fixtureBook.absEpub='file';fixtureBook.reader={ino:'file',pendingPage:12000}");
        else if(shutdownMode!="idle")await Js("fixtureBook.pos=17");
        if(shutdownMode=="busy"){await Js("AbsShelf.refresh(false,false);true");await Task.Delay(25);}
        var watch=System.Diagnostics.Stopwatch.StartNew();
        FormClosed+=(sender,e)=>{
            long elapsed=watch.ElapsedMilliseconds;
            var doc=File.ReadAllText(library);
            File.WriteAllText(Path.Combine(home,"shutdown-"+shutdownMode+".json"),json.Serialize(new {
                mode=shutdownMode,ms=elapsed,reads=shutdownReads,writes=shutdownWrites,
                pages=shutdownPages,snapshot=json.DeserializeObject(doc)
            }));
        };
        Close();
    }
    async Task PerformanceTest(){
        var start=System.Diagnostics.Process.GetCurrentProcess().StartTime;
        for(int i=0;i<200;i++){
            if(await web.ExecuteScriptAsync("!!document.querySelector('.homeLead') && $('collection').offsetHeight>0 && !!displayedRange")=="true")break;
            await Task.Delay(5);
        }
        var launch=(DateTime.Now-start).TotalMilliseconds;
        string result=await web.ExecuteScriptAsync(@"(()=>{
          const b=current(),area=$('collection');
          if(!b||!area.querySelector('.homeLead')||!displayedRange)return null;
          const nav=performance.getEntriesByType('navigation')[0];
          const measure=fn=>{const t=performance.now();fn();void area.offsetHeight;return performance.now()-t;};
          const observer=new MutationObserver(()=>{});
          observer.observe(document.body,{attributes:true,childList:true,subtree:true});
          const ticks=measure(()=>{for(let i=0;i<80;i++){b.pos+=.25;reportPosition();}});
          const mutations=observer.takeRecords().length;
          observer.disconnect();
          const grid=measure(()=>{
            navigate('all');
            if(!area.querySelector('.open').offsetWidth)throw Error('First book is missing');
          });
          const count=area.querySelectorAll('article').length;
          const last=area.lastElementChild.querySelector('.open');
          last.scrollIntoView({block:'center'});
          last.focus();
          const reachable=last===document.activeElement&&last.offsetWidth>0&&last.getBoundingClientRect().top<area.getBoundingClientRect().bottom;
          area.scrollTop=0;
          const type=q=>{$('search').value=q;$('search').dispatchEvent(new Event('input'));};
          const search=measure(()=>{for(const q of ['v','vol','volume 1'])type(q);});
          const hits=area.querySelectorAll('article').length;
          type('');
          if(area.querySelectorAll('article').length!==count)throw Error('Search did not widen');
          $('authorFilter').value='Author 1';
          $('authorFilter').dispatchEvent(new Event('change'));
          type('volume');
          const filtered=area.querySelectorAll('article').length;
          type('no such volume');
          if(!area.classList.contains('empty'))throw Error('Missing empty state');
          type('');
          if(area.querySelectorAll('article').length!==filtered)throw Error('Lost filter');
          const home=measure(()=>navigate('home'));
          return {count,hits,filtered,reachable,documentMs:nav.domContentLoadedEventEnd,ticks,mutations,grid,search,home};
        })()");
        if(result=="null")throw new Exception("Performance fixture failed to open");
        await Js("for(const pos of [166,167,168,169]){current().pos=pos;saved();}current().pos=170;call('beforeRestore').then(()=>window.backedUp=true);true");
        await WaitJs("window.backedUp");
        File.WriteAllText(Path.Combine(home,"performance.json"),json.Serialize(new {launch,metrics=json.DeserializeObject(result)}));
        Close();
    }
    async Task RunTests() {
        if(Environment.GetCommandLineArgs().Contains("friends")){
            await Task.Delay(450);
            await Js("window.errors=[];window.onerror=m=>errors.push(m);connections()");
            await WaitJs("dialog.querySelector('[data-do=friends]')");
            await Js("dialog.querySelector('[data-do=friends]').click()");
            await WaitJs("$('friendsForm')");
            await Js("$('friendsDomain').value='listen.example.test';$('friendsForm').elements.user.value='alice';$('friendsForm').elements.pass.value='fixture';$('friendsForm').requestSubmit()");
            await WaitJs("state.absSync?.last&&state.books.some(b=>b.friendBook&&b.absBase)");
            await Js("window.story=state.books.find(b=>b.friendBook)");
            await Check("story.title==='The Orchard'&&story.pos===65&&!relayBook(story)&&story.tracks[0].seconds===100");
            await Js("story.pos=70;AbsShelf.flush().then(()=>connections())");
            await WaitJs("$('absNow')");
            await Js("[$('absStatus').textContent,story.pos,story.absBase,story.absConflict]");
            await WaitJs("story.absBase?.pos===70");
            await Js("connections()");
            await WaitJs("$('absNow')");
            await Check("!errors.length&&$('absUndo').hidden&&$('absJournal').checked");
            File.AppendAllText(Path.Combine(home,"results.txt"),"FRIENDS PASS\n");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Contains("perf")){await PerformanceTest();return;}
        if(Environment.GetCommandLineArgs().Contains("shutdown")){await ShutdownTest();return;}
        if(Environment.GetCommandLineArgs().Contains("pi")){
            await PiTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Contains("abs")){
            await Task.Delay(450);
            await IntelligenceTest();
            await Js("window.errors=[];window.onerror=m=>errors.push(m);window.sample={id:uid(),title:'ABS demo',author:'A. Writer',tracks:[{src:'file:///book.m4b',name:'book.m4b',seconds:42}],duration:42,played:123,pos:13,done:false,rating:6,shelves:[],bookmarks:[{at:3,note:'Keep'}]};state.books=[sample,{...sample,id:'other',author:'Someone',title:'Other',tracks:[{name:'other.mp3',seconds:42,src:'file:///other.mp3'}]}];state.current=sample.id;render();saved();connections()");
            await WaitJs("accounts&&dialog.open&&$('notice')");
            await Js("connect('abs',{server:'http://127.0.0.1:"+Environment.GetEnvironmentVariable("TEST_PORT")+"/abs',user:'guest',pass:'test'})");
            await WaitJs("dialog.querySelector('[data-do=enter]')");
            await WaitJs("$('absSetup')");
            await Js("sample.reader={epub:'test-epub',section:2,word:23};sample.shelves=['saved-shelf'];state.shelves=[{id:'saved-shelf',name:'Reading'}];sample.speed=1.5;$('absSetup').click()");
            await WaitJs("$('absRows') && $('absRows').children.length");
            await Check("state.books.length===2 && !sample.remote && $('absSummary').textContent.startsWith('1 matched')");
            await Shot("abs-migration");
            await Js("dialog.querySelector('form').requestSubmit()");
            await WaitJs("state.absSync?.last && sample.absBase?.revision");
            await WaitJs("sample.cover?.startsWith('file:') && sample.absArt?.hash && sample.absArt.etag");
            if(Sources.DashboardHost("http://192.168.1.20:13378/")!="192.168.1.20")throw new Exception("Missing home server");
            foreach(var invalid in new[]{"http://127.0.0.1:13378/","http://example.com:13378/","http://192.168.1.1:9000/","http://192.168.1.1:13378/abs","https://10.0.0.1:13378/"})
                if(Sources.DashboardHost(invalid)!=null)throw new Exception("Invalid dashboard host");
            var data=new System.Collections.Generic.Dictionary<string,object>{{"enabled",true},{"authenticated",false},{"pagewave","7.4.0"},{"isInit",true}};
            if(Sources.ServiceState(8790,data)!="protected"||Sources.ServiceState(46328,data)!="v7.4.0"||Sources.ServiceState(13378,data)!="ready")throw new Exception("Service detection");
            data["enabled"]="true";data["pagewave"]="invalid";
            if(Sources.ServiceState(8790,data)!="unknown"||Sources.ServiceState(46328,data)!="unknown")throw new Exception("Malformed response");
            await Js("serverDashboard()");
            await WaitJs("$('serviceReport')?.textContent.includes('direct home network')");
            await Js("$('serviceReport').innerHTML=dashboardReport({host:'192.168.1.20',abs:'ready',companion:'v7.4.0',wizarrd:'protected'})");
            await Check("dialog.querySelectorAll('[data-ready=true]').length===3 && dialog.scrollWidth<=dialog.clientWidth");
            await Shot("server-dashboard");
            await Js("dialog.querySelector('[data-do=serverDashboard]').click()");
            await WaitJs("$('serviceReport')?.textContent.includes('direct home network')");
            await Js("showSettings('storage');settingsPanel.querySelector('[data-do=storage]').click()");
            await WaitJs("$('storageReport')?.textContent.includes(diskSize(23400000000)) && dialog.querySelector('[data-storage=local] meter')");
            await Check("dialog.scrollWidth<=dialog.clientWidth && $('storageReport').textContent.includes('25 items')");
            await Shot("storage");
            await Js("$('refreshStorage').click()");
            await WaitJs("$('storageReport')?.textContent.includes('Unavailable') && dialog.querySelector('[data-storage=local] meter')");
            await Js("dialog.querySelector('[data-do=settingsHome]').click()");
            await Check("settingsPanel.open&&!settingsPanel.querySelector('[data-do=storage]').hidden");
            await Js("$('dismissSettings').click()");
            await Js("window.initialCover=sample.cover;window.testImage=new Image();testImage.src=initialCover;sample.customCover='file:///personal.jpg'");
            await WaitJs("testImage.naturalWidth>=32");
            await Js("window.checkArt=async()=>{const request=(item,extra={})=>call('absCover',{kind:'abs',account:sample.absKey,item,...extra});window.unchanged=await request('book',sample.absArt);window.missing=await request('missing');try{await request('corrupt')}catch{window.invalid=true}};checkArt()");
            await WaitJs("window.unchanged?.unchanged && unchanged.src===initialCover && window.missing===null && window.invalid");
            await Check("state.books.length===1 && sample.pos===13 && sample.remote && current()===sample && sample.rating===6 && sample.bookmarks[0].note==='Keep'");
            await Check("sample.absEpub==='456' && sample.reader.epub==='test-epub'");
            await Js("call('absEpub',{kind:'abs',item:sample.absId,account:sample.absKey,ino:sample.absEpub}).then(readDocument).then(doc=>window.epubTest=doc)");
            await WaitJs("window.epubTest?.sections.length===2 && epubTest.words>45");
            await Check("sample.reader.word===23 && sample.shelves[0]==='saved-shelf' && sample.speed===1.5 && sample.absOriginals[0]==='file:///book.m4b'");
            await Js("window.readPos=async()=>{const c=state.absSync;window.row=(await call('absRead',{kind:'abs',account:c.account})).progress[0]};readPos()");
            await WaitJs("window.row?.currentTime===13");
            await Js("window.changeRemote=async pos=>{await readPos();const {user,account}=state.absSync;await call('absWrite',{kind:'abs',user,account,item:'book',pos,duration:42,done:false,revision:String(row.lastUpdate)})}");
            await Js("window.writeText=(expected,value)=>call('absReading',{kind:'abs',account:sample.absKey,user:state.absSync.user,item:'book',expected,value});writeText(0,210000).then(readPos)");
            await WaitJs("row.ebookProgress===.21 && row.currentTime===13");
            string java=Environment.GetEnvironmentVariable("PAGEWAVE_TEST_JAVA");
            if(String.IsNullOrEmpty(java))await Js("changeRemote(18).then(()=>AbsShelf.refresh())");
            else{
                string dir=Path.GetFullPath(Path.Combine(home,"..","android"));
                var info=new System.Diagnostics.ProcessStartInfo(java,"-cp \""+dir+"\\test;"+dir+"\\json.jar\" app.pagewave.tv.ProviderTest "+Environment.GetEnvironmentVariable("TEST_PORT")){
                    UseShellExecute=false,CreateNoWindow=true};
                using(var proc=System.Diagnostics.Process.Start(info)){
                    if(!await Task.Run(()=>proc.WaitForExit(15000))||proc.ExitCode!=0)throw new Exception("Direct handoff failed");
                }
                await Js("readPos()");
                await WaitJs("row.ebookProgress===.54 && row.currentTime===18");
                await Js("writeText(210000,800000).then(ok=>window.staleText=!ok)");
                await WaitJs("window.staleText");
                await Js("AbsShelf.refresh()");
            }
            await WaitJs("sample.pos===18");
            await Check("AbsShelf.playerState(sample)==='synced'");
            await Js("navigate('home')");
            await Check("document.querySelector('.homeLead').textContent.includes('Audiobookshelf') && document.querySelector('.homeLead [data-do=play]').textContent.includes('Continue here') && audio.paused");
            await Shot("handoff");
            await CompanionTest();
            await Js("sample.pos=22;changeRemote(25).then(()=>AbsShelf.refresh()).then(connections)");
            await WaitJs("sample.absConflict?.pos===25 && $('absReview')");
            await Check("AbsShelf.playerState(sample)==='conflict'");
            await Js("$('absReview').click();dialog.querySelector('select').value='local';dialog.querySelector('form').requestSubmit()");
            await WaitJs("sample.absBase?.pos===22 && !sample.absConflict");
            await Js("readPos();connections()");
            await WaitJs("row.currentTime===22 && $('absOnly')");
            await Js("$('absNow').click()");
            await WaitJs("state.books.length===2 && state.books.some(b=>b.absId==='new') && sample.pos===22 && $('absStatus').textContent.includes('linked')");
            await WaitJs("sample.cover!==initialCover && sample.cover.includes('/abs-') && state.books.find(b=>b.absId==='new').cover===sample.cover");
            await Check("sample.customCover==='file:///personal.jpg' && sample.pos===22 && sample.rating===6 && sample.bookmarks[0].note==='Keep'");
            await Js("window.oldRatingsCall=call;window.originalRatingConnection=state.ratingConnection;state.ratingConnection=state.absSync.account;call=(name,data)=>name==='journey'?Promise.resolve({rows:JSON.parse(data.message).rows.map(([id,q])=>id===sample.absId?[17,'aaaaaaaaaaaaaaaa',q===24]:[0,'',false])}):oldRatingsCall(name,data);SharedRatings.sync()");
            await WaitJs("sample.rating===6 && sample.ratingSync?.other?.score===4.25 && !$('reviewRatings').hidden");
            await Js("$('reviewRatings').click();dialog.querySelector('[data-do=piStars]').click()");
            await WaitJs("sample.rating===4.25 && !sample.ratingSync.other");
            await Js("call=oldRatingsCall;state.ratingConnection=originalRatingConnection;delete sample.ratingSync;sample.rating=6;dialog.close();connections()");
            await WaitJs("!!$('absMetadata')");
            await Js("window.testJournalMark=sample.bookmarks[0];window.prevJournal=sample.journal;window.jlog=[];testJournalMark.excerpt='Private passage';state.journalConnection=state.absSync.account;call=(name,data)=>{if(name!=='journey')return oldRatingsCall(name,data);const msg=JSON.parse(data.message);jlog.push(msg);return Promise.resolve({journals:msg.books.map(([id])=>id===sample.absId?{rev:'bbbbbbbbbbbbbbbb',dnf:false,marks:[{id:testJournalMark.id,note:'From Pi',at:2000,created:1000}]}:null)})};SharedJournal.sync()");
            await WaitJs("sample.bookmarks[0]?.note==='From Pi' && sample.journal?.rev==='bbbbbbbbbbbbbbbb'");
            await Check("!JSON.stringify(jlog).includes('Private passage') && sample.bookmarks[0].excerpt==='Private passage' && sample.pos===22");
            await Js("call=oldRatingsCall;delete state.journalConnection;sample.journal=prevJournal;delete testJournalMark.excerpt;testJournalMark.note='Keep';saved()");
            await Js("sample.title='Local';sample.author='Edited';sample.narrator='Guest';sample.series='Wrong series';sample.volume=8;sample.genre='Fantasy';sample.seriesEdited=sample.narratorEdited=true;$('absMetadata').click()");
            await Check("!state.absSync.serverMetadata && sample.title==='Local'");
            await Js("dialog.querySelector('form').requestSubmit()");
            await WaitJs("state.absSync.serverMetadata && state.absSync.metadataBackup && sample.title==='ABS demo' && !sample.customCover && $('absStatus')?.textContent.includes('linked')");
            await Check("sample.series==='The Demo Series' && sample.volume===2.5 && sample.narrator==='Wren Scott, C. Banks' && sample.genre==='Mystery' && sample.author==='A. Writer'");
            await Check("sample.pos===22 && sample.rating===6 && sample.shelves[0]==='saved-shelf' && sample.bookmarks[0].note==='Keep' && sample.speed===1.5 && sample.reader.epub==='test-epub'");
            await Js("window.newEntry=state.books.find(b=>b.absId==='new');newEntry.series='Old';newEntry.volume=2;newEntry.genre='Old';newEntry.narrator='Old';sample.title='Changed again';$('absNow').click()");
            await WaitJs("sample.title==='ABS demo' && newEntry.series==='' && newEntry.volume===null && !newEntry.narrator && !newEntry.genre && $('absStatus').textContent.includes('linked')");
            await Shot("abs-metadata");
            await Js("$('absMetadata').click();sample.title='Retained';AbsShelf.refresh(true).then(()=>window.kept=true)");
            await WaitJs("window.kept && !state.absSync.serverMetadata && sample.title==='Retained'");
            await Js(@"dialog.close();navigate('series');window.normalCall=call;
              window.wizData={linked:true,paired:true,editions:[
                {name:'The Demo Series',books:[{item:sample.absId,status:'owned'},
                 {book:'22',asin:'A000000022',title:'The Midnight Crossing',author:'A. Writer',volume:'2',date:'2024-03-14',status:'missing'},
                 {book:'30',asin:'A000000030',title:'Beyond the Lanterns',author:'A. Writer',volume:'10',date:'2026-04-03',status:'missing'},
                 {title:'The Long Road',author:'A. Writer',volume:'11',date:'2200-01-01',status:'upcoming'},
                 {book:'25',title:'Harbour Lights',author:'A. Writer',volume:'5',date:'',status:'review'}]},
                {name:'Unrelated',books:[{item:'not-local',status:'owned'},{title:'Excluded',volume:'1',status:'missing'}]}
              ]};
              call=(op,...args)=>op==='wizSeries'?Promise.resolve(wizData):normalCall(op,...args);
              document.querySelector('[data-view=missing]').click()");
            await WaitJs("document.querySelectorAll('.gapSeries li').length===2");
            await Check("document.querySelector('.gapVolume').textContent==='#2'&&!$('collection').textContent.includes('Excluded')");
            await Shot("missing-books");
            await Js(@"window.beforeBatch=call;window.batchSteps=[];
              call=async(op,p)=>{
                if(op!=='wizRelease')return beforeBatch(op,p);
                if(p.action==='allowance')return {state:'allowance',rows:[{source:'Test',status:'limited',hours:24,limit:24,left:0,nextIn:600}]};
                batchSteps.push(p.action+p.book);
                return {state:'ready',ticket:'series'+p.book,rows:[{choice:'example',source:'Test',title:'Sample '+p.book,size:200000000,confident:true}]}
              };
              document.querySelector('[data-do=wizSeriesSearch]').click()");
            await WaitJs("dialog.open&&dialog.querySelectorAll('.seriesVolume').length===2");
            await Js("dialog.querySelectorAll('.seriesOption').forEach(el=>el.click());dialog.querySelector('.seriesFoot .rqGo').click()");
            await Check("batchSteps.join(',')==='start22,start30'&&dialog.textContent.includes('0 of 24 downloads left')&&dialog.textContent.includes('Approve 2 downloads')");
            await Shot("series-review");
            await Js("dialog.close();call=beforeBatch");
            await Check("document.querySelectorAll('.gapSearch').length===2");
            await Js(@"window.beforeSingle=call;window.soloQueue=0;
              call=async(op,p)=>{
                if(op==='wizStatus')return {linked:true,paired:true};
                if(op!=='wizRelease')return beforeSingle(op,p);
                if(p.action==='searchHealth')return {state:'searchHealth',manager:'online',latency:25,vpn:'healthy',rows:[]};
                if(p.action==='allowance')return {state:'allowance',rows:[{source:'Test source',availability:window.pausedFixture?'paused':'ready',cooldown:120,status:'limited',hours:24,limit:24,left:16,nextIn:3662}]};
                if(p.action==='externalSearch'&&p.query==='An Amber Window'&&!p.live)return {state:'external',rows:[{title:'Shared fixture',format:'M4B'}]};
                if(p.action==='catalogue')window.searchCount=(window.searchCount||0)+1;
                if(p.action==='catalogue'&&p.query==='Amber'&&!window.testSearchBusy){window.testSearchBusy=true;return {state:'busy'}}
                if(p.action==='catalogue'&&p.query==='Amber')return {state:'catalogue',ticket:'catalog',rows:[
                  {title:'An Amber Window',author:'Della Grove',narrator:'Lee Moss',lang:'en',series:'Amber Coast',volume:'2.5',minutes:630,choice:'book',subtitle:'A novel',genres:['Fantasy'],rating:4.7,ratings:123,cover:'NOT_AN_IMAGE'}]};
                if(p.action==='recordings'&&p.ticket==='catalog'&&p.choice==='book')return {state:'ready',ticket:'recordings',rows:[
                  {title:'An Amber Window <test>',choice:'recording',confident:true,source:'Test',size:320000000}]};
                if(p.action==='approveSingle'&&p.ticket==='recordings'&&p.choice==='recording'){soloQueue++;return {state:'queued'}}
                return {state:'activity',rows:soloQueue?[{single:true,book:'777',title:'An Amber Window',author:'Della Grove',anchors:[],transfer:'777@test',status:'queued'}]:[]}
              };
              document.querySelector('.gapBar [data-do=wizFind]').click();dialog.close();navigate('all');$('libraryFind').click()");
            await WaitJs("dialog.open&&dialog.querySelector('.rqSearch input')&&page==='all'");
            await Js(@"dialog.querySelector('.rqSearch input').value='Sample';window.pausedFixture=true;
                dialog.querySelector('.rqShortcuts button').click()");
            await WaitJs("dialog.querySelector('.rqSummary strong')?.textContent==='Source paused'");
            await Check("dialog.textContent.includes('16 of 24 downloads left') && dialog.querySelectorAll('[role=timer]').length===2");
            await Js("window.pausedFixture=false;dialog.querySelector('.rqHealth .rqActions button').click()");
            await WaitJs("dialog.querySelector('.rqClear strong')?.textContent==='Ready to search'");
            await Js("dialog.querySelector('.rqHealth .rqBody>button').click()");
            await Check("dialog.querySelector('.rqSearch input').value==='Sample'");
            await Js(@"window.testBackdrop=(panel,field)=>{
                field.value='Amber';field.select();
                const event=(node,type,x)=>node.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,clientX:x,clientY:1}));
                event(field,'pointerdown',400);event(panel,'pointerup',1);event(panel,'click',1);
                return panel.open && field.value==='Amber';
            }");
            await Check("testBackdrop(dialog,dialog.querySelector('.rqSearch input'))");
            await Js("dialog.querySelector('input').value='Amber';dialog.querySelector('form').requestSubmit()");
            await WaitJs("dialog.textContent.includes('Find recordings')");
            await Check("dialog.textContent.includes('Amber Coast · Book 2.5')&&dialog.textContent.includes('4.7')&&dialog.textContent.includes('Fantasy')&&dialog.textContent.includes('A novel')&&!dialog.querySelector('.rqEdition img')");
            await WaitJs("dialog.querySelector('.rqBudget')?.textContent.includes('16 of 24 downloads left')&&dialog.querySelector('[role=timer]').textContent.includes('Next slot')");
            await Shot("standalone");
            await Js("dialog.querySelector('.rqEdition button+button').click()");
            await WaitJs("dialog.textContent.includes('Shared fixture')");
            await Check("!dialog.querySelector('[data-release]')&&!dialog.querySelector('.rqQuota').offsetHeight&&soloQueue===0");
            await Js("dialog.querySelector('.rqBody button').click()");
            await WaitJs("!!dialog.querySelector('.rqEdition')");
            await Js("dialog.close();$('libraryFind').click()");
            await WaitJs("dialog.open&&dialog.querySelector('.rqEdition')");
            await Check("searchCount===2&&dialog.querySelector('.rqSearch input').value==='Amber'&&dialog.querySelector('.rqRecent button').textContent==='Amber'");
            await Js("window.searchFilters=()=>dialog.querySelector('.rqFilters');searchFilters().open=true;searchFilters().querySelector('input').value='Moss';searchFilters().querySelectorAll('input')[1].value='22:15';searchFilters().querySelector('.rqGo').click()");
            await Check("dialog.textContent.includes('No editions match')&&!dialog.querySelector('.rqEdition')&&searchCount===2");
            await Js("searchFilters().open=true;searchFilters().querySelector('button').click()");
            await Check("!!dialog.querySelector('.rqEdition')&&searchCount===2");
            await Js("dialog.querySelector('.rqEntry button').click()");
            await WaitJs("dialog.textContent.includes('<test>')&&!dialog.querySelector('test')");
            await Js("dialog.querySelector('.rqEntry button').click()");
            await Check("soloQueue===0&&dialog.textContent.includes('Approve download')");
            await Js("dialog.close();$('libraryFind').click()");
            await WaitJs("dialog.open&&dialog.textContent.includes('Back to books')");
            await Check("soloQueue===0&&!dialog.textContent.includes('Approve download')");
            await Js("dialog.querySelector('.rqEntry button').click()");
            await Js("dialog.querySelector('.rqGo').click()");
            await WaitJs("soloQueue===1&&!dialog.open&&$('collection').textContent.includes('An Amber Window')");
            await Js(@"window.soloOps=[];BookRequests.openCatalogue(dialog,'lost-confirmation',async p=>{
                if(p.action==='allowance')return {state:'allowance',rows:[]};
                soloOps.push(p.action);
                if(p.action==='approveSingle')return {state:'uncertain',issue:'network'};
                if(p.action==='singleStatus')return {state:'uncertain'};
                return call('wizRelease',p);
            },()=>{});dialog.querySelector('input').value='Amber';dialog.querySelector('form').requestSubmit()");
            await WaitJs("dialog.querySelector('.rqEdition')");
            await Js("dialog.querySelector('.rqEntry button').click()");
            await WaitJs("dialog.querySelector('[data-release=review]')");
            await Js("dialog.querySelector('[data-release=review]').click();dialog.querySelector('[data-release=approve]').click()");
            await WaitJs("dialog.textContent.includes('Possible matching transfer')&&dialog.textContent.includes('lost contact')");
            await Check("soloOps.join()==='catalogue,recordings,approveSingle,singleStatus,activity'&&soloQueue===1");
            await Js("dialog.close();BookRequests.endSession()");
            await Js("call=beforeSingle;delete wizData.singles;document.querySelector('[data-view=missing]').click()");
            await Js(@"window.approvals=0;window.hits=[
              {title:'The Midnight Crossing · Unabridged',source:'The Audio Library',size:686000000,confident:true,choice:'first'},
              {title:'The Midnight Crossing <alternate narration>',source:'Field Recordings',size:821000000,confident:false,choice:'second'}];
              call=async(op,p)=>{if(op==='wizSeries')return wizData;
                if(op==='wizRelease'&&p.action==='activity')return {state:'activity',rows:[]};
                if(op!=='wizRelease')return normalCall(op,p);
                if(p.action==='start')return {state:'searching',ticket:'job'};
                if(p.action==='approve'){approvals++;window.sentChoice=p;return {state:'queued'}}
                return {state:'ready',rows:hits}};
              document.querySelector('.gapSearch').click()");
            await WaitJs("dialog.open&&dialog.querySelectorAll('[data-release]').length===2");
            await Check("approvals===0&&dialog.textContent.includes('<alternate narration>')&&!dialog.querySelector('alternate')");
            await Shot("find-recording");
            await Js("dialog.querySelector('[data-release]').click()");
            await Check("approvals===0&&dialog.textContent.includes('Approve this download?')");
            await Shot("approve-recording");
            await Js("dialog.querySelector('[data-release=back]').click();dialog.querySelectorAll('[data-release]')[1].click();dialog.close()");
            await Check("approvals===0");
            await Js(@"window.lostOps=[];BookRequests.open(dialog,async p=>{
                if(p.action==='allowance')return {state:'allowance',rows:[]};
                lostOps.push(p.action);
                if(p.action==='start')return {state:'ready',ticket:'t',rows:[{title:'Example',choice:'r'}]};
                if(p.action==='approve')throw Error('lost reply');
                if(p.action==='poll')return {state:'uncertain',issue:'timeout'};
                if(p.action==='activity')return {state:'activity',rows:lostOps.length>4?[{book:'23',status:'downloading'}]:[]};
              },()=>{}, {book:'23',title:'Example'})");
            await WaitJs("dialog.querySelector('[data-release=review]')");
            await Js("dialog.querySelector('[data-release=review]').click();dialog.querySelector('[data-release=approve]').click()");
            await WaitJs("dialog.textContent.includes('No matching transfer')&&dialog.textContent.includes('timed out')");
            await Js("dialog.querySelector('[data-check-approval]').click()");
            await WaitJs("dialog.textContent.includes('downloading')");
            await Check("lostOps.join()==='start,approve,poll,activity,poll,activity'");
            await Js("dialog.close();document.querySelector('.gapSearch').click()");
            await WaitJs("dialog.open&&dialog.querySelectorAll('[data-release]').length===2");
            await Js("dialog.querySelector('[data-release]').click();window.approveButton=dialog.querySelector('[data-release=approve]');approveButton.click();approveButton.click()");
            await WaitJs("approvals===1&&!dialog.open&&document.querySelector('.gapSeries')?.textContent.includes('Review needed')");
            await Check("sentChoice.book==='22'&&sentChoice.ticket==='job'&&sentChoice.choice==='first'&&!sentChoice.guid&&!sentChoice.title");
            await Js("document.querySelector('[data-view=upcoming]').click()");
            await Check("$('collection').textContent.includes('Date to be confirmed')&&!$('collection').textContent.includes('2200')");
            await Js("document.querySelector('[data-view=activity]').click()");
            await Check("$('collection').textContent.includes('Review needed')");
            await Js(@"window.progressAlerts=0;window.demoBook=wizData.editions[0].books.find(b=>b.book==='25');
              window.snapshotRow={book:'25',title:'Harbour Lights',transfer:'25@test',control:'a'.repeat(32),anchors:[sample.absId],status:'downloading',progress:0.42,size:750000000,speed:1250000,live:true};
              window.liveCall=call;window.controls=[];
              window.controlButton=op=>document.querySelector('[data-do=wizTransfer][data-op='+op+']');
              call=async(op,p)=>{
                if(op==='wizAlert'){progressAlerts++;return true}
                if(op==='wizRelease'&&p.action==='activity')return {state:'activity',cleanup:window.fixtureCleanup,rows:[{...snapshotRow},{...snapshotRow,transfer:'other',ready:true,anchors:['other-library']}]};
                if(op==='wizRelease'&&p.action.endsWith('Transfer')){
                  if(p.ticket!==snapshotRow.control||p.book!=='25')throw Error('Incorrect target');
                  controls.push(p.action);
                  snapshotRow.status=({pauseTransfer:'paused',resumeTransfer:'downloading',cancelTransfer:'arrived'})[p.action];
                  snapshotRow.control=String(controls.length).repeat(32);
                  return {state:p.action==='cancelTransfer'?'cancelled':p.action==='pauseTransfer'?'paused':'resumed'}
                }
                return liveCall(op,p)};
              MissingBooks.watch()");
            await WaitJs("document.querySelector('.transferMeter')?.textContent.includes('42%')");
            await Check("$('collection').textContent.includes('315 MB')&&$('collection').textContent.includes('1.25 MB/s')&&progressAlerts===0");
            await Shot("live-download");
            await Js("controlButton('pause').click()");
            await WaitJs("!!controlButton('resume')&&controls.length===1");
            await Js("controlButton('resume').click()");
            await WaitJs("!!controlButton('pause')&&controls.length===2");
            await Js("controlButton('cancel').click()");
            await Check("dialog.open&&document.activeElement.textContent==='Keep transfer'&&dialog.textContent.includes('partial files')");
            await Js("document.activeElement.click()");
            await Check("!dialog.open&&controls.length===2");
            await Js("controlButton('cancel').click();dialog.querySelector('.actions .primary').click()");
            await WaitJs("controls.join(',')==='pauseTransfer,resumeTransfer,cancelTransfer'&&!dialog.open");
            await Js("snapshotRow.status='arrived';delete snapshotRow.progress;delete snapshotRow.speed");
            await WaitJs("$('collection').textContent.includes('Verifying')");
            await Check("!controlButton('cancel')&&progressAlerts===0&&$('importNotice').hidden&&!$('collection').textContent.includes('NaN')");
            await Js("navigate('all');snapshotRow.status='review';snapshotRow.ready=true;MissingBooks.watch()");
            await WaitJs("!$('importNotice').hidden&&progressAlerts===1");
            await Check("$('importTitle').textContent==='Harbour Lights'");
            await Shot("import-ready");
            await Js("$('noticeActivity').click()");
            await WaitJs("$('gapAlerts')&&document.querySelector('[data-do=wizImport]')&&$('importNotice').hidden");
            await Js("MissingBooks.watch()");
            await Check("progressAlerts===1");
            await Js("$('gapAlerts').click();snapshotRow.transfer='26@test';MissingBooks.watch()");
            await WaitJs("state.importNotices.seen.includes('26@test')");
            await Check("!state.importAlerts&&$('importNotice').hidden&&progressAlerts===1");
            await Js("$('gapAlerts').click();window.fixtureCleanup={ids:['ready'],size:1048576};MissingBooks.watch()");
            await WaitJs("!$('importNotice').hidden&&$('importHeading').textContent==='Ready for cleanup'&&progressAlerts===2");
            await Js("$('dismissImport').click();MissingBooks.watch()");
            await Task.Delay(200);
            await Check("$('importNotice').hidden&&progressAlerts===2");
            await Js("call=liveCall;delete demoBook.transfer;delete window.fixtureCleanup");
            web.IsMuted=true;
            await Js("start(sample,22)");
            await WaitJs("current()===sample&&!audio.paused&&audio.currentTime>22.1");
            await Js(@"window.transfer=wizData.editions[0].books.find(b=>b.book==='25');
              window.filesApproved=0;window.importOutcomes=[];window.statusChecks=0;
              call=async(op,p)=>{
                if(op==='wizAlert'){importOutcomes.push(p.outcome);return true}
                if(op==='wizSeries')return wizData;
                if(op==='wizRelease'&&p.action==='activity')return {state:'activity',rows:[]};
                if(op!=='wizRelease')return normalCall(op,p);
                if(p.action==='reviewImport')return {state:'checking',ticket:'import-job',track:126,total:308,eta:121};
                if(p.action==='importStatus'&&window.awaitingFiles){
                  if(p.ticket!=='import-job'||p.book!=='25'||p.choice)throw Error('Incorrect status request');
                  if(++statusChecks===1)throw Error('Network interrupted');
                  window.awaitingFiles=false;transfer.status='imported';return {state:'imported'};
                }
                if(p.action==='importStatus')return {state:'review',choice:'checked',details:{
                  title:'Harbour Lights',author:'A. Writer',series:'The Demo Series',volume:'5',narrator:'Robin Reed',
                  release:'Harbour Lights · Unabridged',source:'The Audio Library',size:643000000,audio:1,files:2,
                  destination:'The Demo Series/05 - Harbour Lights',warning:true,checks:[
                    {status:'ok',name:'Audio',text:'One M4B file'},
                    {status:'warn',name:'Runtime',text:'12 minutes longer than the catalogue edition.'}]}};
                if(p.action==='approveImport'){
                  filesApproved++;window.importMessage=p;
                  if(filesApproved===1)return {state:'blocked',message:'Destination unavailable.'};
                  window.awaitingFiles=true;
                  if(filesApproved===3)throw Error('Approval response lost');
                  return {state:'importing'};
                }
                throw new Error('Unexpected request')};
              document.querySelector('[data-do=wizImport]').click()");
            await WaitJs("dialog.textContent.includes('Checking track 126 of 308')&&dialog.textContent.includes('About 3 min left')");
            await Js("dialog.querySelector('#importPreview button').click()");
            await Check("!dialog.open&&filesApproved===0");
            await Js("document.querySelector('[data-do=wizImport]').click()");
            await WaitJs("dialog.querySelector('[data-import=approve]')?.disabled");
            await Check("filesApproved===0&&dialog.textContent.includes('12 minutes')&&dialog.textContent.includes('05 - Harbour Lights')");
            await Shot("review-import");
            await Js("dialog.querySelector('.actions [data-do=close]').click()");
            await Check("!dialog.open&&filesApproved===0");
            await Js("document.querySelector('[data-do=wizImport]').click()");
            await WaitJs("dialog.querySelector('.importAck input')");
            await Js("dialog.querySelector('.importAck input').click();window.importButton=dialog.querySelector('[data-import=approve]');importButton.click();importButton.click()");
            await WaitJs("!dialog.open&&filesApproved===1&&importOutcomes.join()==='attention'&&document.querySelector('[data-do=wizImport]')");
            await Check("!$('importNotice').hidden&&$('importDetail').textContent==='Destination unavailable.'");
            await Js("$('dismissImport').click();document.querySelector('[data-do=wizImport]').click()");
            await WaitJs("dialog.querySelector('.importAck input')");
            await Js("dialog.querySelector('.importAck input').click();window.playingBefore=audio.currentTime;window.importButton=dialog.querySelector('[data-import=approve]');importButton.click();importButton.click()");
            await Check("!dialog.open&&filesApproved===2&&$('collection').textContent.includes('Importing…')&&!document.querySelector('[data-do=wizImport]')");
            await Js("navigate('all');MissingBooks.watch()");
            await WaitJs("!$('importNotice').hidden&&importOutcomes.join()==='attention,imported'");
            await Check("page==='all'&&!dialog.open&&current()===sample&&!audio.paused&&audio.currentTime>playingBefore+1&&statusChecks===2&&filesApproved===2");
            await Check("$('importTitle').textContent==='Harbour Lights'&&$('importHeading').textContent==='Import complete'");
            await Shot("background-import");
            await Js("start(sample,22,false);$('noticeActivity').click()");
            await WaitJs("$('importNotice').hidden&&$('collection').textContent.includes('Awaiting sync')&&sample.pos===22");
            await Check("!document.querySelector('[data-do=wizImport]')&&importMessage.book==='25'&&importMessage.ticket==='import-job'&&importMessage.choice==='checked'&&!importMessage.path&&!importMessage.overwrite");
            await Js("$('gapAlerts').click();transfer.status='review';render();document.querySelector('[data-do=wizImport]').click()");
            await WaitJs("dialog.querySelector('.importAck input')");
            await Js("dialog.querySelector('.importAck input').click();dialog.querySelector('[data-import=approve]').click();navigate('all');navigate('series');document.querySelector('[data-view=missing]').click()");
            await WaitJs("document.querySelector('[data-view=activity]')");
            await Js("document.querySelector('[data-view=activity]').click()");
            await Check("$('collection').textContent.includes('Importing…')&&!document.querySelector('[data-do=wizImport]')");
            await WaitJs("$('collection').textContent.includes('Awaiting sync')&&statusChecks===3");
            await Check("filesApproved===3&&$('importNotice').hidden&&importOutcomes.length===2&&!dialog.open");
            await Js("$('gapAlerts').click();document.querySelector('[data-view=missing]').click();$('search').value='crossing';render()");
            await Check("document.querySelectorAll('.gapSeries li').length===1");
            await Js(@"$('search').value='';window.epubRows=[
              {book:'1',title:'Jane Eyre',author:'Charlotte Brontë',item:sample.absId,
                catalogue:[{source:'Apple Books UK',title:'Jane Eyre',kind:'store',price:'Paid · £4.99',ref:'apple-gb:1234'},
                  {source:'Internet Archive',title:'Jane Eyre',kind:'epub',ref:'ia:example'}],
                public:[{source:'Project Gutenberg',title:'Jane Eyre',ref:'1260'}],index:[{title:'Jane Eyre · Charlotte Brontë EPUB',source:'Books',size:2400000}]},
              {book:'2',title:'Pending download',author:'A. Writer',item:'',waiting:true,public:[],index:[]},
              {book:'3',title:'Private book',author:'Private',item:'another-library',public:[],index:[]}];
              window.epubCalls=[];
              call=async(op,p)=>{
                if(op==='wizOpen'){window.editionRef=p.reference;return true}
                if(op==='wizSeries')return wizData;
                if(op==='wizRelease'&&p.action==='activity')return {state:'activity',rows:[]};
                if(op==='wizRelease'&&p.action.startsWith('epub')&&p.action!=='epubs'){
                  window.epDecisions.push(p.action);
                  if(p.ticket!==epubRows[0].ticket||String(p.book)!=='1')throw Error('Bad review');
                  if(p.action==='epubDownload'&&p.choice==='b'.repeat(32)){
                    epubRows[0].review={state:'ready',title:'Jane Eyre',source:'Project Gutenberg',discard:'d'.repeat(32)};
                    return {state:'fetching'};
                  }
                  if(p.action==='epubPreview')return {state:'preview',choice:'c'.repeat(32),preview:{
                    title:'Jane Eyre',author:'Charlotte Brontë',language:'en',count:2,words:182500,size:2400000,
                    sections:['Chapter I','Chapter II'],sample:['There was no possibility of taking a walk that day.','<b>Second</b>']}};
                  if(p.action==='epubImport'&&p.choice==='c'.repeat(32)){
                    delete epubRows[0].review;return {state:'importing'};
                  }
                  throw Error('Wrong review approval')
                }
                if(op==='wizRelease'&&p.action==='epubs'){
                  epubCalls.push(p.action);
                  return {state:'epubs',review:true,rows:epubRows,checked:Date.now()/1000,attached:2,indexers:['Books'],problems:[]};
                }
                throw Error('Unexpected action')};
              document.querySelector('[data-view=epubs]').click()");
            await WaitJs("document.querySelector('.epubMatch')");
            await Check("!$('collection').textContent.includes('Private book')&&$('collection').textContent.includes('Search pending')&&!document.querySelector('[data-do=wizImport]')");
            await Check("$('collection').textContent.includes('Paid · £4.99')&&$('collection').textContent.includes('EPUB export unconfirmed')");
            await Js("document.querySelector('.editionPrice').closest('li').querySelector('button').click()");
            await Check("editionRef==='apple-gb:1234'");
            await Js(@"window.epDecisions=[];epubRows[0].ticket='a'.repeat(32);epubRows[0].public[0].choice='b'.repeat(32);
              window.reviewClick=action=>document.querySelector('[data-ereview='+action+']').click();render();
              reviewClick('save');document.querySelector('[data-ereview][data-filter=saved]').click()");
            await Check("document.querySelectorAll('.epubMatch li').length===1&&epDecisions.length===0");
            await Js("reviewClick('restore');document.querySelector('[data-ereview][data-filter=all]').click()");
            await Shot("epub-discovery");
            await Js("reviewClick('download');dialog.querySelector('.actions .primary').click()");
            await Check("dialog.open&&epDecisions.length===0&&dialog.querySelector('.epConsent input').required");
            await Js("dialog.querySelector('.epConsent input').click();dialog.querySelector('.actions .primary').click()");
            await WaitJs("document.querySelector('[data-ereview=preview]')");
            await Check("!dialog.open&&epDecisions.join()==='epubDownload'");
            await Js("reviewClick('preview')");
            await WaitJs("$('epSample')");
            await Shot("epub-preview");
            await Js("$('epSample').selectedIndex=1;$('epSample').onchange();dialog.querySelector('.actions .primary').click()");
            await Check("dialog.open&&epDecisions.join()==='epubDownload,epubPreview'&&dialog.querySelector('.epSample').textContent==='<b>Second</b>'&&!dialog.querySelector('.epSample b')");
            await Js("dialog.querySelector('.epConsent input').click();dialog.querySelector('.actions .primary').click()");
            await WaitJs("!dialog.open&&document.querySelector('[data-reference]')");
            await Check("epDecisions.join()==='epubDownload,epubPreview,epubImport'&&sample.pos===22");
            await Js("document.querySelector('[data-reference]').click();epubRows[0].public=[];epubRows[0].index=[];epubRows[0].catalogue=[];document.querySelector('[data-do=wizReload]').click()");
            await WaitJs("document.querySelector('.epubReport')?.textContent.includes('No EPUB matches')");
            await Check("editionRef==='1260'&&epubCalls.length===4&&document.querySelector('.epubList').open");
            await Js("document.querySelector('[data-view=missing]').click();call=()=>new Promise(r=>window.finishWiz=r);document.querySelector('[data-do=wizReload]').click();navigate('all');finishWiz(wizData);call=normalCall");
            await Check("!MissingBooks.active()&&!document.querySelector('.gapSeries')&&sample.pos===22");
            await Js("dialog.close();window.localReader=sample.reader;delete sample.reader;importServerEpub(sample)");
            await WaitJs("reading?.b===sample && sample.reader.ino==='456' && sample.reader.section===1");
            await Js("turnPage(-1);$('sectionSelect').value='0';$('sectionSelect').dispatchEvent(new Event('change'));leaveReader();AbsShelf.flush().then(readPos)");
            await WaitJs("row.ebookProgress===0 && row.currentTime===22");
            await Js("sample.reader=localReader;connections()");
            await WaitJs("$('absOnly')");
            await Js("$('absOnly').click()");
            await Check("state.books.length===3 && !errors.length");
            await Js(@"window.finishTest=async()=>{
              const c=state.absSync,auth={kind:'abs',account:c.account,user:c.user,item:'book'};
              await readPos();
              if(!await call('absWrite',{...auth,pos:42,duration:42,done:true,revision:String(row.lastUpdate)}))throw Error('fixture finish');
              await readPos();
              const edit={...auth,revision:String(row.lastUpdate),expected:0,finishedAt:1709294400000};
              if(!await call('absFinish',edit)||await call('absFinish',{...edit,finishedAt:1709208000000}))throw Error('date revision');
              sample.done=true;sample.pos=42;delete sample.absFinish;
              state.activity.completed[sample.id]={2024:'2024-02-29'};
              await AbsShelf.flush();await readPos();
              window.dateCheckReady=true;
            };finishTest()");
            await WaitJs("window.dateCheckReady&&sample.absFinish?.conflict&&!$('absDates').hidden");
            await Check("row.finishedAt===1709294400000&&Library.finishDate(state.activity,sample.id)==='2024-02-29'");
            await Js("$('absDates').click();dialog.querySelector('select').value='local';dialog.querySelector('form').requestSubmit();AbsShelf.flush().then(readPos)");
            await WaitJs("row.finishedAt===1709208000000&&row.currentTime===42&&row.isFinished&&!sample.absFinish.conflict");
            await Js(@"window.serverEdit=async()=>{
              const c=state.absSync;
              await call('absFinish',{kind:'abs',account:c.account,user:c.user,item:'book',expected:row.finishedAt,revision:String(row.lastUpdate),finishedAt:1709294400000});
              await AbsShelf.flush();
              await connections()
            };serverEdit()");
            await WaitJs("Library.finishDate(state.activity,sample.id)==='2024-03-01'&&$('absUndo')");
            await Check("sample.done&&sample.pos===42&&!sample.absConflict");
            await Js("$('absUndo').click();dialog.querySelector('form').requestSubmit()");
            await Task.Delay(950);
            await WaitJs("!state.absSync && state.books.length===2 && current().pos===13 && !current().remote && !current().absArt && current().rating===6");
            File.AppendAllText(Path.Combine(home,"results.txt"),"ABS PASS\n");
            Close();return;
        }
        web.IsMuted=true;
        if(Environment.GetCommandLineArgs().Contains("people")){await ProfilesTest();Close();return;}
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="nav6"){
            await Task.Delay(550);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);navigate('all');");
            await Navigation6();
            await Check("!errors.length");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="nav7"){
            await Task.Delay(550);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);navigate('all');");
            await Navigation7();
            await Check("!errors.length");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="nav8"){
            await Task.Delay(550);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);navigate('all');");
            await Navigation8();
            await Check("!errors.length");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="nav9"){
            await Task.Delay(550);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);navigate('all');");
            await Navigation9();
            await Js("errors");
            await Check("!errors.length");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="nav10"){
            await Task.Delay(550);
            await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);navigate('all');");
            await Navigation10();
            await Check("!errors.length");
            Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="world"){
            await Task.Delay(500);
            await Js("window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));start(testBook,14)");
            await WaitJs("!audio.paused && audio.currentTime>=14");
            await WorldTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="captions"){
            await Task.Delay(500);
            string capId=Epub.Parse(Path.GetFullPath(Path.Combine(home,"../fixtures/read.epub")),data);
            await Js("window.errors=[];window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));testBook.reader={epub:"+json.Serialize(capId)+"};start(testBook,12,false)");
            await WaitJs("audio.readyState>0");
            await CaptionTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="studio"){
            await Task.Delay(500);
            await Js("window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));start(testBook,14)");
            await WaitJs("!audio.paused && audio.currentTime>=14");
            await StudioTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="expanded"){
            await Task.Delay(500);
            var sample=new Uri(Path.GetFullPath(Path.Combine(home,"../fixtures/Glasshouse #1.m4b"))).AbsoluteUri;
            await Js("navigate('all');window.sampleBook=state.books.find(b=>b.title.includes('Glasshouse'));sampleBook.tracks[0].src="+json.Serialize(sample)+";state.chapterTime=true;start(sampleBook,14)");
            await WaitJs("!audio.paused && audio.currentTime>=14");
            await ExpandedTest();Close();return;
        }
        if(Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="preferences"){
            await Task.Delay(400);
            await PreferencesTest();Close();return;
        }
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
        bool connectOnly=Environment.GetCommandLineArgs().Length>1&&Environment.GetCommandLineArgs()[1]=="connect";
        if (Environment.GetCommandLineArgs().Length>1&&!connectOnly) {
            await Task.Delay(400);
            await WaitJs("!scanning && state.books.some(b=>b.tracks[0].name==='Opening day')");
            await Check("page==='case' && state.scanOnLaunch && !state.books.some(b=>b.tracks[0].name==='New book') && !dialog.open && !$('scan').disabled");
            await Check("$('nav').firstChild.dataset.id==='progress' && $('mystery').hidden && $('nav').querySelector('[data-side=fav]').hidden");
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
            await Check("state.look.scheme==='Black' && state.previousScheme==='Midnight' && document.documentElement.hasAttribute('data-black')");
            await Js("$('settings').click();$('trueBlack').click();$('dismissSettings').click()");
            await Check("state.rate===1.25 && audio.defaultPlaybackRate===1.25 && speedRange.value==='1.25'");
            await Check("state.chapterTime && timeMode.textContent==='Ch. 2/2' && Math.abs(scrubber.valueAsNumber-(current().pos-12))<.1");
            await Check("state.trackingPaused && current().progressHidden && current().narrator==='Jo Rivers' && state.allSort==='series'");
            await Check("current().reader.characters[0].name==='Elin'");
            await Check("state.look.scheme==='Midnight' && state.look.accent==='#81c9ed' && state.look.covers===175 && !state.look.boards && state.look.modern && document.documentElement.dataset.tone==='dark'");
            await Check("!state.autoNext && book(state.upNext[0]).title==='Solstice' && state.soundLevel===.25 && !mini && !sleepPlan");
            await Check("current().pos>=12 && state.books.some(b=>b.shelves.length===1) && audio.paused && current().reader.section===1");
            await Check("current().rating===6 && state.books.some(b=>b.dnf && b.rating===3) && state.stackSeries");
            await Js("window.uploadBook=state.books.find(b=>b.title==='Kingfisher');details(uploadBook)");
            await WaitJs("uploadBook.customCover?.includes('/local-') && dialog.querySelector('.chosenArt')?.naturalWidth>0");
            await Js("dialog.querySelector('[data-do=findCover]').click();$('restoreCover').click()");
            await Check("!uploadBook.customCover");
            await Js("dialog.close()");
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
            await Js("dialog.querySelector('[data-theme=black]').click()");
            await Check("document.body.dataset.paper==='black' && getComputedStyle($('reader')).backgroundColor==='rgb(0, 0, 0)' && current().reader.word===resumeWord");
            await Js("dialog.querySelector('[data-theme=sepia]').click();dialog.close();leaveReader()");
            await Check("document.documentElement.dataset.tone==='dark' && state.theme==='sepia'");
            File.AppendAllText(Path.Combine(home,"results.txt"),"REOPEN PASS\n");
            Close();
            return;
        }
        File.WriteAllText(Path.Combine(home,"results.txt"),"Running\n");
        await Task.Delay(450);
        await WaitJs("!scanning");
        await Js("delete state.bookcase;state.historyOpen=state.shelvesClosed=false;state.stackSeries=false;state.chapterTime=false;state.scanOnLaunch=true;state.skipOnLaunch=[];state.allSort='series';state.trackingPaused=false;page='all';state.look=normaliseLook();applyLook();state.defaultRate=1;configureSpeeds(false);setSpeed(1)");
        await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);state.books=[];state.shelves=[];state.current=null;state.view='grid';state.fontSize=21;state.readingMode='pages';state.sort='recent';state.activity={days:{},completed:{},goals:{},earlier:[]};state.margin=32;state.theme='paper';state.turns=true;render();updatePlayer()");
        await Js("delete state.sidebar;render()");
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
        if(connectOnly){
            await Js("window.makePart=n=>({...state.books.find(b=>b.title==='Kingfisher'),id:uid(),title:'Morning Star ('+n+' of 2)',series:'Red Rising (GraphicAudio)',volume:3+n/10,done:false,pos:n===2?5:0});window.ga1=makePart(1);window.ga2=makePart(2);state.books.push(ga1,ga2);state.upNext=[state.books[0].id];start(ga1,19.4)");
            await WaitJs("ga1.done&&current()===ga2&&!audio.paused&&audio.currentTime>=5");
            await Check("state.upNext.length===1 && !ga2.done");
            await Js("stopPlayer();state.upNext=[];state.books.splice(-2);delete state.activity.completed[ga1.id];saved();render()");
            await ConnectTest();Close();return;
        }
        await ShelfTest();
        await Import(new[]{folder},"auto");
        await Task.Delay(350);
        await Check("state.books.length===9 && $('status').textContent.includes('already')");
        await Js("window.finishedBook=state.books.find(b=>b.title==='Kingfisher');start(finishedBook,19.65)");
        await Task.Delay(1300);
        await Check("finishedBook.done && audio.paused && finishedBook.pos===finishedBook.duration");
        await Check("Object.keys(state.activity.completed).length===1 && Object.values(state.activity.days).reduce((a,b)=>a+b,0)<1");
        await Js("window.initialFinish=Library.finishDate(state.activity,finishedBook.id);window.originalPos=finishedBook.pos;modal('Edit finish date',finishField(finishedBook),'Save',d=>saveFinishField(finishedBook,d));dialog.querySelector('[name=finishedOn]').value='2020-02-29';dialog.querySelector('form').requestSubmit()");
        await Check("!dialog.open&&Library.finishDate(state.activity,finishedBook.id)==='2020-02-29'&&finishedBook.done&&finishedBook.pos===originalPos");
        await Js("Library.changeFinishDate(state.activity,finishedBook.id,initialFinish);saved()");
        await Js("window.pickStars=n=>dialog.querySelector('[data-value='+CSS.escape(''+n)+']').click();window.abandoned=state.books.find(b=>b.title==='The Lost Coast');start(abandoned,7);details(abandoned)");
        await WaitJs("isPlaying(abandoned)");
        await Js("window.originalScore=abandoned.rating;window.starEvent=(kind,n,x)=>{const star=dialog.querySelectorAll('.stars button')[n-1],r=star.getBoundingClientRect();star.dispatchEvent(new PointerEvent(kind,{bubbles:true,detail:1,clientX:r.left+r.width*x}))};starEvent('pointermove',5,.12)");
        await Check("abandoned.rating===originalScore && dialog.querySelector('.ratingBar output').textContent==='4.25 / 6'");
        await Js("starEvent('click',5,.12)");
        await Check("abandoned.rating===4.25 && !!dialog.querySelector('.stars .partial') && restorePlan(JSON.parse(exportData())).books.some(b=>b.id===abandoned.id && b.rating===4.25)");
        await Js("$('ratingFilter').value='4.25';dialog.querySelector('.stars button').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))");
        await Check("$('ratingFilter').value==='4.25' && abandoned.rating===4");
        await Js("$('ratingFilter').value=''");
        await Js("pickStars(1);pickStars(5);pickStars(0);");
        await Check("!abandoned.rating");
        await Js("pickStars(3);dialog.querySelector('.dnf').click();");
        await Check("audio.paused && abandoned.dnf && abandoned.pos>=7 && !abandoned.done && !filters[1][3](abandoned)");
        await Js("dialog.close();navigate('dnf')");
        await Check("!$('historyNav').hidden && $('historyNav').querySelector('[aria-current]').dataset.id==='dnf'");
        await Check("document.querySelectorAll('article').length===1 && document.querySelector('.score').textContent==='3'");
        await Js("start(abandoned)");
        await WaitJs("isPlaying(abandoned)&&!abandoned.dnf");
        await Js("details(abandoned);dialog.querySelector('.dnf').click();dialog.close();navigate('all')");
        await Js("navigate('series');$('search').value='islands';render()");
        await Check("document.querySelector('.seriesList article .primary').closest('article').dataset.id===state.books.find(b=>b.title==='The Mapmakers').id");
        await Check("document.querySelector('.edSeries [data-do=play]').dataset.id===document.querySelector('.seriesList article .primary').closest('article').dataset.id");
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
        await Js("document.querySelector('.seriesList article .primary').click()");
        await WaitJs("!audio.paused && audio.currentTime>0.15 && document.querySelector('.seriesList article .primary').textContent==='Pause'");
        await Js("document.querySelector('.seriesList article .primary').click()");
        await WaitJs("audio.paused && document.querySelector('.seriesList article .primary').textContent==='Resume'");
        await Js("start(current(),19.4)");
        await WaitJs("current().volume===4 && !audio.paused && state.upNext.length===1");
        await Js("$('soundscapes').click();window.sceneButton=n=>dialog.querySelector('[data-scene='+n+']').click();sceneButton('fire');sceneButton('surf');sceneButton('rain');$('sceneVolume').value='25';$('sceneVolume').dispatchEvent(new Event('input'))");
        await WaitJs("sceneName==='rain' && sceneSource.buffer.numberOfChannels===2 && state.soundLevel===.25 && sceneGain.gain.value>0");
        await Shot("soundscapes");
        await Js("dialog.close();expandPlayer.click();$('compact').click()");
        await WaitJs("mini && innerWidth<500 && !audio.paused && document.body.scrollHeight<=innerHeight && playerInfo.hidden && !expandPlayer.offsetWidth");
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
        await CalendarTest();
        await Js("navigate('all')");
        await Js("window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));start(testBook,3)");
        await Task.Delay(1200);
        await Js("JSON.stringify({error:audio.error?.message,src:audio.src,ready:audio.readyState,t:audio.currentTime,paused:audio.paused,vol:audio.volume,chapters:queue})");
        await Check("audio.currentTime>3.1&&!audio.paused&&queue.length===2&&document.documentElement.dataset.fox==='listening'");
        await Js("playerAction('next')");
        await Task.Delay(450);
        await Check("audio.currentTime>=12 && testBook.pos>=12");
        await Check("$('now').querySelector('.meta span').textContent==='Two keys'");
        await Js("start(testBook,11.1);state.bedBookmark=false;setSleep('chapter')");
        await WaitJs("audio.paused && !sleepPlan && Math.abs(testBook.pos-12)<.05 && audio.volume===state.volume");
        await ChapterTest();
        await Js("start(testBook,14)");
        await WaitJs("!audio.paused && audio.currentTime>=14");
        await StudioTest();
        await Js("start(testBook,14)");
        await WaitJs("!audio.paused && audio.currentTime>=14");
        await WorldTest();
        await Js("start(testBook,14)");
        await WaitJs("!audio.paused && audio.currentTime>=14");
        await ExpandedTest();
        await Js("navigate('all');state.bedBookmark=true;start(testBook,12.3);$('status').hidden=true");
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
        await Navigation6();
        await Navigation7();
        await Navigation8();
        await Navigation9();
        await Navigation10();
        await SidebarTest();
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
        await Check("expandPlayer.offsetWidth===0 && playerInfo.hidden");
        await Js("toggleFollow(true);$('status').hidden=true");
        await WaitJs("testBook.reader.section===1 && $('prose').querySelector('.spoken')");
        await Shot("reader");
        await Check("reading.page===0 && !audio.paused");
        await Js("audio.playbackRate=3");
        await WaitJs("reading.page===1 && !audio.paused");
        await Check("testBook.reader.follow && testBook.pos>18");
        await Js("audio.playbackRate=1;turnPage(-1)");
        await Check("!audio.paused && !testBook.reader.follow && reading.page===0");
        await Js("audio.pause();seek(12);window.clickReader=a=>document.querySelector('#reader [data-do='+a+'], #player [data-do='+a+']').click()");
        await Js("window.paragraph=prose.querySelectorAll('p')[1]||prose.querySelector('p');paragraph.click();menu.querySelector('[data-do=syncHere]').click()");
        await Check("testBook.reader.follow && Number.isFinite(testBook.reader.correction) && reading.active===paragraph");
        await Js("window.syncedText=paragraph.textContent;leaveReader();expandPlayer.click()");
        await Check("!playerInfo.hidden && expandPlayer.offsetWidth>0 && testBook.reader.epub");
        await CaptionTest();
        await Js("openReader(testBook)");
        await WaitJs("reading && playerInfo.hidden && expandPlayer.offsetWidth===0 && !document.querySelector('main').inert");
        await WaitJs("reading?.active?.textContent===syncedText && testBook.reader.follow");
        File.AppendAllText(Path.Combine(home,"results.txt"),"SYNC REOPEN PASS\n");
        await Js("readerAction('resetAlign');toggleFollow(false);showSection(1,reading.sections[1].start)");
        await NameFinderTest();
        await TimingTest();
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
        await DeskTest();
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
        await Js("audio.pause();window.miniWord=reading.sections[1].start+48;showSection(1,miniWord)");
        await Js("pages.dispatchEvent(new KeyboardEvent('keydown',{key:'M',ctrlKey:true,shiftKey:true,bubbles:true}))");
        await WaitJs("mini && innerWidth<500");
        await Check("timeMode.textContent==='Ch. 2/2' && timeMode.offsetWidth>0 && document.body.scrollHeight<=innerHeight && scrubber.offsetWidth>120 && chapterEnd.offsetWidth>0 && chapterEnd.getBoundingClientRect().right<=innerWidth");
        await Shot("chapter-mini");
        await Js("$('rate').click();$('faster').click()");
        await Check("audio.playbackRate===1.05 && $('speedPanel').matches(':popover-open') && $('speedPanel').scrollHeight<=$('speedPanel').clientHeight && $('rate').offsetWidth>0");
        await Shot("speed-mini");
        await Js("$('slower').click();$('rate').click()");
        await Js("$('now').click()");
        await WaitJs("!mini && innerWidth>800 && reading && reading.page===pageOf(miniWord) && testBook.reader.word===miniWord");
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
        await PreferencesTest();
        await JourneyTest();
        await CoverTest();
        await LibraryToolsTest();
        await Js("navigate('all');$('stackView').click();navigate('case');saved()");
        await ScanTest();
        await Js("$('settings').click();$('trueBlack').click();$('dismissSettings').click()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"PASS\n");
        Close();
    }
}
