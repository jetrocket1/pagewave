using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

sealed partial class Bookrest {
    async Task TvWait(CoreWebView2 tv,string condition){
        for(int i=0;i<65;i++){
            if(await tv.ExecuteScriptAsync("Boolean("+condition+")")=="true")return;
            await Task.Delay(100);
        }
        throw new Exception("TV check failed "+condition+" "+await tv.ExecuteScriptAsync("[location.pathname,document.title,document.body.innerText.slice(0,350),window.testResult]"));
    }
    async Task TvShot(CoreWebView2 tv,string name){
        await Task.Delay(300);
        using(var file=File.Create(Path.Combine(home,name+".png")))await tv.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
    }
    async Task TrustTest(){
        string scope=Guid.NewGuid().ToString();
        string token="";
        using(var http=new System.Net.Http.HttpClient(new System.Net.Http.HttpClientHandler{UseProxy=false})){
            for(int phase=0;phase<3;phase++){
                using(var host=new ConnectServer(home,DesktopQuery,data,scope)){
                    host.Start("127.0.0.1");
                    var state=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(json.Serialize(host.Status()));
                    string url=state["url"]+"/tv/";
                    if(phase==0){
                        var r=await http.PostAsync(url+"pair",new System.Net.Http.StringContent((string)state["code"]));
                        token=json.Deserialize<System.Collections.Generic.Dictionary<string,string>>(await r.Content.ReadAsStringAsync())["session"];
                    }
                    var check=await http.PostAsync(url+"session",new System.Net.Http.StringContent(token+":"));
                    if(check.IsSuccessStatusCode!=(phase!=2))throw new Exception("Remember / forget failed");
                    if(phase==2)break;
                    var item=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(json.Serialize(host.Status()));
                    var devices=(System.Collections.ArrayList)item["devices"];
                    var id=Sources.S((System.Collections.Generic.Dictionary<string,object>)devices[0],"id");
                    if(phase==0){
                        host.Trust(id);
                        string book=Guid.NewGuid().ToString();
                        host.SendTo(id,book);
                        var offer=await http.PostAsync(url+"session",new System.Net.Http.StringContent(token+":"));
                        if(!(await offer.Content.ReadAsStringAsync()).Contains(book))throw new Exception("Missing handoff");
                        var next=await http.PostAsync(url+"session",new System.Net.Http.StringContent(token+":"));
                        if((await next.Content.ReadAsStringAsync()).Contains(book))throw new Exception("Duplicate handoff");
                    }else host.Remove(id);
                }
            }
        }
    }
    async Task PiTest(){
        using(var screen=new WebView2{Size=new Size(390,806)}){
            Controls.Add(screen);screen.BringToFront();
            await screen.EnsureCoreWebView2Async(web.Environment);
            var tv=screen.CoreWebView2;
            tv.IsMuted=true;tv.Navigate("http://127.0.0.1:"+Int32.Parse(Environment.GetEnvironmentVariable("TEST_PORT")));
            await TvWait(tv,"screen==='pairing' && direct && !$('keypad').offsetWidth && direct.offsetWidth && document.documentElement.scrollWidth<=innerWidth");
            await TvShot(tv,"pi-login");
            await tv.ExecuteScriptAsync("$('user').value='reader';$('pass').value='fixture';direct.querySelector('[required][type=checkbox]').click();direct.requestSubmit()");
            await TvWait(tv,"screen==='library' && books[0].pos===15000 && !$('handoff').hidden");
            await TvShot(tv,"pi-library");
            await tv.ExecuteScriptAsync("$('handoff').click()");
            await TvWait(tv,"screen==='playing' && !audio.paused && position()>15 && position()<22");
            await tv.ExecuteScriptAsync("audio.pause();seek(48,false)");
            await TvWait(tv,"selected.pos===48000 && part===1 && !$('savedMark').hidden && $('savedMark').title.includes('Audiobookshelf') && !$('sync').textContent");
            await TvShot(tv,"pi-player");
            await tv.ExecuteScriptAsync("leaveBook()");
            await TvWait(tv,"screen==='library' && books[0].pos===48000");
            await tv.ExecuteScriptAsync("$('leave').click()");
            await TvWait(tv,"screen==='pairing' && books.length===0 && !$('pass').value");
        }
    }
    async Task CompanionTest(){
        await Js("showConnect()");
        await WaitJs("$('shareStart') && $('shareStart').disabled && !$('shareAbs').checked");
        await Js("$('shareAbs').click();$('shareStart').click()");
        await WaitJs("$('shareCode') && $('shareCode').textContent.length===6");
        string address=json.Deserialize<string>(await web.ExecuteScriptAsync("$('shareUrl').textContent"));
        if(!address.StartsWith("http://127.0.0.1:"))throw new Exception("Expected loopback");
        string pin=await web.ExecuteScriptAsync("$('shareCode').textContent");
        using(var screen=new WebView2{Size=new Size(390,800)}){
            Controls.Add(screen);screen.BringToFront();
            await screen.EnsureCoreWebView2Async(web.Environment);
            var tv=screen.CoreWebView2;
            tv.IsMuted=true;tv.Navigate(address);
            await TvWait(tv,"screen==='pairing' && compact.matches");
            await TvShot(tv,"companion-pair");
            await tv.ExecuteScriptAsync("Promise.all([fetch('/companion.webmanifest').then(r=>r.json()),fetch('/companion.png').then(r=>r.headers.get('Content-Type')),fetch('/books').then(r=>r.status)]).then(v=>window.setup=v)");
            await TvWait(tv,"window.setup && setup[0].display==='standalone' && setup[1]==='image/png' && setup[2]===401");
            await tv.ExecuteScriptAsync("for(const k of "+pin+")key(k);key('Pair')");
            await TvWait(tv,"screen==='library' && books.length===1 && !$('handoff').hidden && !JSON.stringify(books).match(/stream.pagewave|127.0.0.1|Bearer|remoteSrc|absKey/)");
            await TvShot(tv,"companion-shelf");
            await tv.ExecuteScriptAsync("window.url='/audio/'+books[0].id+'/0';fetch(url,{headers:{Range:'bytes=0-1'}}).then(async r=>window.probe=[r.status,(await r.arrayBuffer()).byteLength,r.headers.get('Content-Type')])");
            await TvWait(tv,"window.probe && probe[0]===206 && probe[1]===2 && probe[2]==='audio/mp4'");
            await tv.ExecuteScriptAsync("$('findBook').value='absent';$('findBook').oninput()");
            await TvWait(tv,"!$('shelf').children.length");
            await tv.ExecuteScriptAsync("$('findBook').value='Writer';$('findBook').oninput()");
            await TvWait(tv,"$('shelf').children.length===1");
            await tv.ExecuteScriptAsync("$('handoff').click()");
            await TvWait(tv,"screen==='playing' && !audio.paused && position()>18 && position()<26 && $('parts').selectedIndex===1");
            await tv.ExecuteScriptAsync("audio.pause();$('parts').selectedIndex=0;$('parts').onchange()");
            await TvWait(tv,"audio.paused && position()<.2 && $('parts').selectedIndex===0");
            await tv.ExecuteScriptAsync("$('skip').click();$('rate').click()");
            await TvWait(tv,"Math.abs(selected.pos-15000)<50 && speed===1.75 && !conflict");
            await WaitJs("Math.abs(sample.pos-15)<.05 && Math.abs(sample.absBase.pos-15)<.05");
            await Js("readPos()");
            await WaitJs("Math.abs(row.currentTime-15)<.05");
            await tv.ExecuteScriptAsync("leaveBook()");
            await TvWait(tv,"screen==='library' && $('handoff').hidden && books[0].pos===15000");
            await Js("sample.absUnavailable=true");
            await tv.ExecuteScriptAsync("fetch(url).then(r=>window.removed=r.status)");
            await TvWait(tv,"window.removed===404");
            await Js("delete sample.absUnavailable");
        }
        await Js("$('shareStop').click()");
        await WaitJs("$('shareStart') && !shareSet");
        await Js("dialog.close()");
    }
    async Task ConnectTest(){
        ClientSize=new Size(1280,720);
        await Js("state.dashboard={name:'Reed',tone:'Cosy'};navigate('home')");
        await Check("$('heading').textContent.includes('Reed') && document.querySelector('.homeLead')");
        await Js("homePreferences();$('roomScene').value='aurora';dialog.querySelector('form').requestSubmit()");
        await Check("state.dashboard.room==='aurora' && document.querySelector('canvas.roomBackdrop') && !errors.length");
        await Check("$('fitMinutes') && $('fitPick').textContent.length>0");
        await Shot("personal-home");
        await Js("Celebrate.finish(state.books[0])");
        await Check("dialog.open && dialog.querySelector('.lastPage .stars')");
        await Js("dialog.querySelector('.lastPage [data-do=passport]').click()");
        await Check("dialog.querySelectorAll('#passport .awardList .award').length===12");
        await Shot("personal-passport");
        await Js("dialog.close();window.oldActivity=state.activity;window.testDay=Library.dayKey(new Date());state.activity={days:{[testDay]:3270},goals:{},completed:{[state.books[0].id]:{[statsYear]:testDay}}};Habits.note(state.activity,state.books[0],10,Date.now(),1);navigate('stats');document.querySelector('.statHeading [data-do=wrapped]').click()");
        await Check("$('wrapHistory').children.length===1 && !$('wrapNames').checked");
        await Shot("wrapped");
        await Js("$('wrapSave').click()");
        await WaitJs("$('wrapStatus').textContent.includes('saved')");
        await Js("state.activity=window.oldActivity");
        await Js("dialog.close()");
        await Js("navigate('all')");
        await Js("window.sharedSample=state.books.find(b=>b.title.includes('Glasshouse'));sharedSample.pos=13;window.privateSample=state.books.find(b=>b.title==='Kingfisher');state.shelves=[{id:uid(),name:'Living room'}];for(const b of state.books)if(b!==privateSample)b.shelves=[state.shelves[0].id];$('settings').click();settingsPanel.querySelector('[data-do=sharePanel]').click()");
        await WaitJs("$('shareStart') && !$('shareStart').disabled");
        if(connect!=null)throw new Exception("Sharing enabled without opt-in");
        using(var bitmap=new Bitmap(123,165))
        using(var bytes=new MemoryStream()){
            bitmap.Save(bytes,System.Drawing.Imaging.ImageFormat.Jpeg);
            string hash;
            await Js("sharedSample.cover="+json.Serialize(covers.StoreAbs(bytes.ToArray(),out hash)));
        }
        await Js("household.members=[];window.river={name:'River',id:uid(),avatar:'moon',allowed:[sharedSample.id]};household.members.push(river)");
        bool picker=Environment.GetEnvironmentVariable("PAGEWAVE_TEST_AVD_PROFILES")=="1";
        if(picker)await Js("household.members.push({id:uid(),name:'Jules',avatar:'phones'},{id:uid(),name:'Skye',avatar:'waves'})");
        await Js("$('shareScope').selectedIndex=1;$('shareScope').dispatchEvent(new Event('change'));$('shareStart').click()");
        await WaitJs("$('shareCode') && $('shareCode').textContent.length===6");
        string address=json.Deserialize<string>(await web.ExecuteScriptAsync("$('shareUrl').textContent"));
        if(Environment.GetEnvironmentVariable("PAGEWAVE_TEST_AVD")=="1"){
            if(address!="http://10.0.2.2:46327")throw new Exception("Unexpected emulator host");
            if(picker){
                await Js("for(const input of $('shareListeners').querySelectorAll('input'))input.checked=true;$('newPair').click()");
                await WaitJs("$('pairFor').textContent.includes('Skye')");
            }
            await Js("sharedSample.played=Date.now()");
            string signal=Path.Combine(home,"avd-ready.txt");
            File.WriteAllText(signal,json.Deserialize<string>(await web.ExecuteScriptAsync("$('shareCode').textContent")));
            for(int i=0; i<600&&File.ReadAllText(signal)!="stop"; i++){
                await Task.Delay(1000);
                if(await web.ExecuteScriptAsync("sharedSample.pos>13")=="true"){
                    File.AppendAllText(Path.Combine(home,"results.txt"),"AVD PROGRESS PASS\n");
                    break;
                }
            }
            for(int i=0; i<480&&File.ReadAllText(signal)!="stop"; i++)await Task.Delay(1000);
            StopSharing();
            await Js("household.members=[];saved()");
            return;
        }
        if(!address.StartsWith("http://127.0.0.1:"))throw new Exception("Non-test address");
        await Shot("connect");
        using(var screen=new WebView2{Dock=DockStyle.Fill}){
            Controls.Add(screen);screen.BringToFront();
            await screen.EnsureCoreWebView2Async(web.Environment);
            var tv=screen.CoreWebView2;tv.IsMuted=true;tv.Navigate(address);
            await TvWait(tv,"screen==='pairing' && document.activeElement===$('keypad').firstChild");
            await tv.ExecuteScriptAsync("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))");
            await TvWait(tv,"document.activeElement.textContent==='2'");
            await TvShot(tv,"pair");
            await tv.ExecuteScriptAsync("fetch('/books').then(r=>window.testResult=r.status)");
            await TvWait(tv,"window.testResult===401");
            await tv.ExecuteScriptAsync("request('/portrait/owner').then(r=>window.photoStatus=r.status)");
            await TvWait(tv,"photoStatus===401 && Object.keys(portraitArt).length===8");
            await tv.ExecuteScriptAsync("request('/tv/pair','000000').then(r=>window.testResult=r.status)");
            await TvWait(tv,"window.testResult===403");
            string pin=await web.ExecuteScriptAsync("$('shareCode').textContent");
            await tv.ExecuteScriptAsync("for(const k of "+pin+")key(k);key('Pair')");
            await TvWait(tv,"screen==='library' && books.length===8 && !JSON.stringify(books).match(/Kingfisher|file:|epub|remoteSrc|bookmarks/)");
            await TvWait(tv,"$('shelfTitle').textContent.includes('Reed') && profile.tone==='Cosy'");
            string river=await web.ExecuteScriptAsync("river.id");
            await tv.ExecuteScriptAsync("request('/books/'+"+river+").then(r=>window.scopeDenied=r.status)");
            await TvWait(tv,"scopeDenied===403 && profiles.length===1 && profile.id==='owner'");
            await tv.ExecuteScriptAsync("request('/portrait/'+"+river+").then(r=>window.photoStatus=r.status)");
            await TvWait(tv,"photoStatus===403 && $('switchProfile').hidden && $('singleProfile').querySelector('svg')");
            await tv.ExecuteScriptAsync("request('/pair',"+pin+").then(r=>window.testResult=r.status)");
            await TvWait(tv,"window.testResult===403");
            await TvShot(tv,"tv-library");
            await tv.ExecuteScriptAsync("window.sample=books.find(b=>b.title.includes('Glasshouse'));fetch('/audio/'+sample.id+'/0',{headers:{Range:'bytes=1-37'}}).then(async r=>{window.testResult=[r.status,(await r.arrayBuffer()).byteLength]})");
            await TvWait(tv,"testResult[0]===206 && testResult[1]===37 && sample.pos===13000");
            await tv.ExecuteScriptAsync("window.testArt=new Image();testArt.src='/cover/'+sample.id");
            await TvWait(tv,"sample.cover===true && testArt.naturalWidth===123 && testArt.naturalHeight===165");
            await Js("sharedSample.shelves=[]");
            await Check("connectBooks(true,river.id,[river.id]).length===0");
            await Check("connectFile(sharedSample.id,-1)===null && connectFile(sharedSample.id,0)===null && !connectBooks().some(b=>b.id===sharedSample.id)");
            await tv.ExecuteScriptAsync("fetch('/cover/'+sample.id).then(r=>window.removedCover=r.status)");
            await TvWait(tv,"window.removedCover===404");
            await Js("sharedSample.shelves=[state.shelves[0].id]");
            await Check("connectBooks(true,river.id,[river.id]).length===1");
            await tv.ExecuteScriptAsync("fetch('/audio/'+sample.id+'/0',{headers:{Range:'bytes=9999999999-'}}).then(r=>window.testResult=r.status)");
            await TvWait(tv,"testResult===416");
            string other=await web.ExecuteScriptAsync("privateSample.id");
            await tv.ExecuteScriptAsync("fetch('/audio/'+"+other+"+'/0').then(r=>window.testResult=r.status)");
            await TvWait(tv,"testResult===404");
            await tv.ExecuteScriptAsync("openBook(sample)");
            await TvWait(tv,"!audio.paused && audio.currentTime>13 && chapterIndex(position())===1");
            await TvShot(tv,"tv-player");
            screen.Dock=DockStyle.None;screen.Size=new Size(390,800);
            await TvWait(tv,"compact.matches && $('parts').options.length>1 && document.documentElement.scrollWidth<=innerWidth");
            await TvShot(tv,"companion-player");
            screen.Size=new Size(320,620);await Task.Delay(200);
            await TvWait(tv,"document.documentElement.scrollWidth<=innerWidth && $('play').offsetWidth>=80 && $('skip').offsetWidth>=60 && $('rewind').offsetWidth>=60 && $('parts').offsetHeight>=48 && $('speedChoice').offsetHeight>=44");
            screen.Dock=DockStyle.Fill;
            await tv.ExecuteScriptAsync("audio.pause();seek(19,false)");
            await TvWait(tv,"Math.abs(sample.pos-19000)<50 && !conflict && !$('savedMark').hidden && $('savedMark').title==='Saved on PC' && !$('sync').textContent && $('play').getAttribute('aria-label')==='Play'");
            await WaitJs("Math.abs(sharedSample.pos-19)<.05 && audio.paused && !errors.length");
            await Check("Welcome.handoff(sharedSample)==='browser' && connectBooks(false,'owner',['owner'],sharedSample.handoff.device).find(b=>b.id===sharedSample.id).from==='' && !JSON.stringify(connectBooks()).includes(sharedSample.handoff.device)");
            await Js("sharedSample.pos=24;saved()");
            await tv.ExecuteScriptAsync("seek(22,false)");
            await TvWait(tv,"conflict && audio.paused && $('savedMark').hidden && $('notice').textContent");
            await Check("sharedSample.pos===24");
            await tv.ExecuteScriptAsync("leaveBook()");
            await TvWait(tv,"screen==='library' && books.find(b=>b.id===sample.id).pos===24000");
            await Js("$('shareTray').click()");
            await WaitJs("!dialog.open && shareSet && document.body.classList.contains('sharing')");
            if(Visible)throw new Exception("Tray command did not hide the window.");
            await tv.ExecuteScriptAsync("fetch('/books').then(r=>r.json()).then(rows=>window.trayBooks=rows.length)");
            await TvWait(tv,"window.trayBooks===8");
            ShowDesktop();
            await Js("showConnect()");
            await WaitJs("$('shareStop')");
            await tv.ExecuteScriptAsync("openBook(books.find(b=>b.tracks.length>1));seek(6,true)");
            await TvWait(tv,"part===1 && !audio.paused && audio.currentTime>0");
            await tv.ExecuteScriptAsync("for(let i=0;i<2;i++)document.dispatchEvent(new KeyboardEvent('keydown',{key:'MediaPause'}))");
            await TvWait(tv,"audio.paused");
            await tv.ExecuteScriptAsync("seek(selected.duration-.4,true)");
            await TvWait(tv,"audio.ended && selected.done && selected.pos===Math.round(selected.duration*1000)");
            await tv.ExecuteScriptAsync("leaveBook()");
            await TvWait(tv,"screen==='library' && books.find(b=>b.tracks.length>1).done");
            await WaitJs("$('shareDevices').querySelector('[data-device]')");
            await Js("$('shareDevices').querySelector('[data-device]').click()");
            await WaitJs("!$('shareDevices').querySelector('[data-device]')");
            await tv.ExecuteScriptAsync("request('/session').then(r=>window.testResult=r.status)");
            await TvWait(tv,"testResult===401");
            string java=Environment.GetEnvironmentVariable("PAGEWAVE_TEST_JAVA");
            if(!String.IsNullOrEmpty(java)){
                var image=Path.Combine(data,"sample-profile.png");
                using(var sample=new Bitmap(100,80))sample.Save(image,System.Drawing.Imaging.ImageFormat.Png);
                await Js("river.photo="+json.Serialize(FramePhoto(image)));
                await Check("!connectPortrait(river.id,['owner']) && !JSON.stringify(connectProfiles([river.id],true)).includes('file:')");
                await Js("$('shareListeners').querySelectorAll('input')[1].checked=true;$('newPair').click()");
                await WaitJs("$('shareCode').textContent.length===6");
                string code=json.Deserialize<string>(await web.ExecuteScriptAsync("$('shareCode').textContent"));
                string dir=Path.GetFullPath(Path.Combine(home,"..","android"));
                var info=new System.Diagnostics.ProcessStartInfo(java,"-cp \""+dir+"\\test;"+dir+"\\json.jar\" app.pagewave.tv.FireTest "+address){
                    UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardError=true,RedirectStandardOutput=true};
                using(var proc=System.Diagnostics.Process.Start(info)){
                    proc.StandardInput.WriteLine(code);
                    proc.StandardInput.WriteLine(json.Deserialize<string>(other));
                    proc.StandardInput.Close();
                    if(!await Task.Run(()=>proc.WaitForExit(30000)))throw new Exception("Fire client timeout");
                    if(proc.ExitCode!=0)throw new Exception(proc.StandardError.ReadToEnd());
                    File.AppendAllText(Path.Combine(home,"results.txt"),proc.StandardOutput.ReadToEnd());
                }
                await Check("sharedSample.done && sharedSample.pos===sharedSample.duration");
            }
            await WaitJs("$('shareCode').textContent.length!==6");
            await Js("household.members.push({id:uid(),name:'Jules',avatar:'phones'},{id:uid(),name:'Skye',avatar:'waves'});call('sharePair',{profiles:people().map(p=>p.id).join(',')}).then(info=>window.browserCode=info.code)");
            await WaitJs("window.browserCode?.length===6");
            string multi=await web.ExecuteScriptAsync("window.browserCode");
            await tv.ExecuteScriptAsync("lock('');for(const k of "+multi+")key(k);key('Pair')");
            await TvWait(tv,"screen==='picker' && document.querySelectorAll('.profileChoice').length===4 && $('cancelPicker').hidden && !JSON.stringify(profiles).includes('file:')");
            if(!String.IsNullOrEmpty(java))await TvWait(tv,"$('profileChoices').querySelector('img')?.naturalWidth===256");
            await tv.ExecuteScriptAsync("window.arrow=k=>document.dispatchEvent(new KeyboardEvent('keydown',{key:k}));arrow('ArrowRight')");
            await TvWait(tv,"document.activeElement===document.querySelectorAll('.profileChoice')[1]");
            await tv.ExecuteScriptAsync("document.activeElement.click()");
            await TvWait(tv,"books.length===1 && profile.name==='River' && books[0].id!==sample.id");
            if(!String.IsNullOrEmpty(java)){
                await TvWait(tv,"$('switchProfile').querySelector('img')?.naturalWidth===256");
                await Js("delete river.photo");
                await tv.ExecuteScriptAsync("request('/portrait/'+profile.id).then(r=>window.missingPhoto=r.status);$('reload').click()");
                await TvWait(tv,"missingPhoto===404 && !profile.photo && $('switchProfile').querySelector('svg')");
            }
            if(!String.IsNullOrEmpty(java))await TvWait(tv,"books[0].pos===5500");
            await tv.ExecuteScriptAsync("request('/position/'+books[0].id,books[0].pos+',7500,0').then(r=>window.wrote=r.status)");
            await TvWait(tv,"wrote===200");
            await Check("river.items[sharedSample.id].pos===7.5 && sharedSample.pos!==7.5 && !connectFile(river.remoteIds[sharedSample.id],0,['owner']) && !connectFile(sharedSample.id,0,[river.id])");
            await TvWait(tv,"$('switchProfile').querySelector('svg') && $('switchProfile').textContent==='River'");
            await tv.ExecuteScriptAsync("$('filter').click();$('switchProfile').click();arrow('ArrowRight')");
            await TvWait(tv,"document.activeElement.textContent.includes('Jules') && document.querySelector('.profileChoice[aria-pressed=true]').textContent.includes('River')");
            await TvShot(tv,"tv-profiles");
            await tv.ExecuteScriptAsync("arrow('Escape')");
            await TvWait(tv,"screen==='library' && filter && profile.name==='River' && document.activeElement===$('switchProfile') && !history.state");
            screen.Dock=DockStyle.None;screen.Size=new Size(375,700);
            await TvWait(tv,"innerWidth<500");
            await tv.ExecuteScriptAsync("$('switchProfile').click();arrow('ArrowDown')");
            await TvWait(tv,"document.activeElement.textContent.includes('Skye') && document.body.scrollWidth<=innerWidth");
            await TvShot(tv,"tv-profiles-small");
            await tv.ExecuteScriptAsync("history.back()");
            await TvWait(tv,"screen==='library' && document.body.scrollWidth<=innerWidth && profile.name==='River'");
            screen.Dock=DockStyle.Fill;
            await tv.ExecuteScriptAsync("$('switchProfile').click();document.querySelector('.profileChoice').click()");
            await TvWait(tv,"books.length===8 && profile.id==='owner'");
            await TvWait(tv,"!filter && $('switchProfile').textContent==='Owner' && !history.state");
            await tv.ExecuteScriptAsync("$('leave').click()");
            await TvWait(tv,"screen==='pairing' && !books.length && $('savedMark').hidden && !$('sync').textContent");
            await tv.ExecuteScriptAsync("request('/session').then(r=>window.loggedOut=r.status)");
            await TvWait(tv,"window.loggedOut===401");
            await TvWait(tv,"!profile && !$('profileChoices').children.length && !$('switchProfile').textContent");
            await Js("river.allowed=[]");
            await Check("!connectFile(river.remoteIds[sharedSample.id],0,[river.id]) && connectBooks(true,river.id,[river.id]).length===0");
            await Js("$('shareStop').click()");
            await WaitJs("$('shareStart') && !shareSet");
            if(connect!=null)throw new Exception("Sharing still enabled");
            await tv.ExecuteScriptAsync("window.offlineCheck=false;fetch('/books').catch(()=>window.offlineCheck=true)");
            await TvWait(tv,"window.offlineCheck");
            Controls.Remove(screen);
        }
        await Js("dialog.close();state.shelves=[];for(const b of state.books){b.pos=b.played=0;b.shelves=[];delete b.pausedAt;}navigate('all');saved()");
        await TrustTest();
        await Js("state.view='spines';state.stackSeries=false;navigate('all')");
        await Check("document.querySelectorAll('.allSpines .spine').length===state.books.length");
        await Js("state.view='grid';navigate('case');caseMode='style';renderCase();$('roomLook').value='midnight';$('roomLook').dispatchEvent(new Event('change'));$('roomFire').click()");
        await Check("state.bookcase.room==='midnight' && state.bookcase.cold && $('roomSound')");
        await Shot("midnight-room");
        await Js("caseMode='';navigate('all')");
        await Js("window.friendsTest={b:{reader:{}},sections:[{blocks:[{text:'Ada met Mila. Ada thanked Mila.'}]}]};relationshipMap(friendsTest,{section:0,index:0,offset:32});dialog.querySelector('[name=relation]').value='Friends';dialog.querySelector('form').requestSubmit()");
        await Check("friendsTest.b.reader.links.length===1 && dialog.querySelector('[data-kin]').textContent.includes('Friends')");
        await Js("dialog.close();start(sharedSample,2,false);sleepDialog();$('sessionPlan').click()");
        await Check("$('sessionSuggestion').textContent.includes('Chapter boundary')");
        await Js("dialog.querySelector('form').requestSubmit();clearSleep();sleepDialog();$('sleepRecover').click()");
        await Check("!!dialog.querySelector('[data-recover]')");
        await Js("dialog.close()");
        await Js("river.allowed=[sharedSample.id];saved()");
        await SwitchTest("River");
        await Check("state.books.length===1 && state.books[0].pos===7.5 && state.current===state.books[0].id");
        if(!String.IsNullOrEmpty(Environment.GetEnvironmentVariable("PAGEWAVE_TEST_JAVA")))await Check("state.books[0].rating===3.75");
        await SwitchTest("owner");
        await Js("household.members=[];saved()");
        File.AppendAllText(Path.Combine(home,"results.txt"),"CONNECT PASS\n");
    }
}
