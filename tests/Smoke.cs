using System;
using System.IO;
using System.Threading.Tasks;
using System.Drawing;
using Microsoft.Web.WebView2.Core;

sealed partial class Bookrest {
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
        await Js("seek("+(kind=="drive"?"290":"6")+")");
        await WaitJs("!audio.seeking&&!audio.paused&&audio.currentTime>"+(kind=="drive"?"290":"6"));
        await Js("audio.pause();offline(current()).then(()=>call('disconnect',{kind:'"+kind+"'})).then(()=>start(current())).catch(e=>errors.push(e.message))");
        await WaitJs("current().offline&&!audio.paused&&audio.src.startsWith('file:')&&audio.currentTime>6");
        await Js("audio.pause()");
    }
    async Task RunTests() {
        web.IsMuted=true;
        if (Environment.GetCommandLineArgs().Length>1) {
            await Task.Delay(400);
            await Check("current().pos>=12 && state.books.some(b=>b.shelves.length===1) && audio.paused && current().reader.section===1");
            await Js("playerAction('toggle')");
            await Task.Delay(700);
            await Check("audio.currentTime>12 && !audio.paused");
            await Js("openReader(current())");
            await WaitJs("reading && $('sectionSelect').value==='1' && !$('reader').hidden");
            File.AppendAllText(Path.Combine(home,"results.txt"),"REOPEN PASS\n");
            Close();
            return;
        }
        File.WriteAllText(Path.Combine(home,"results.txt"),"Running\n");
        await Task.Delay(450);
        await Js("window.errors=[];window.onerror=(m,s,l)=>errors.push(m+' '+l);state.books=[];state.shelves=[];state.current=null;state.view='grid';render();updatePlayer()");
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
        await Check("state.books.find(b=>b.title==='Solstice').cover");
        await Import(new[]{folder},"auto");
        await Task.Delay(350);
        await Check("state.books.length===9 && $('status').textContent.includes('already')");
        await Js("window.finishedBook=state.books.find(b=>b.title==='Kingfisher');start(finishedBook,19.65)");
        await Task.Delay(1300);
        await Check("finishedBook.done && audio.paused && finishedBook.pos===finishedBook.duration");
        await Js("window.testBook=state.books.find(b=>b.title.includes('Glasshouse'));start(testBook,3)");
        await Task.Delay(1200);
        await Js("JSON.stringify({error:audio.error?.message,src:audio.src,ready:audio.readyState,t:audio.currentTime,paused:audio.paused,vol:audio.volume,chapters:queue})");
        await Check("audio.currentTime>3.1&&!audio.paused&&queue.length===2");
        await Js("playerAction('next')");
        await Task.Delay(450);
        await Check("audio.currentTime>=12 && testBook.pos>=12");
        await Check("$('now').querySelector('.meta span').textContent==='Two keys'");
        await Shot("shelf");
        await Js("details(testBook)");
        await Shot("chapters");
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
        await Shot("small");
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
        await Js("toggleFollow(false);leaveReader();audio.pause();connections()");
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
        File.AppendAllText(Path.Combine(home,"results.txt"),"PASS\n");
        Close();
    }
}
