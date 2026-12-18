using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Drawing;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed partial class Bookrest : Form {
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    readonly string home = AppDomain.CurrentDomain.BaseDirectory;
#if TEST
    readonly string data = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,
        Environment.GetCommandLineArgs().Contains("perf")?"test-perf":
        (Environment.GetCommandLineArgs().Contains("abs")||Environment.GetCommandLineArgs().Contains("shutdown"))?"test-abs-"+Guid.NewGuid().ToString("N"):"test-data");
#else
    readonly string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Bookrest");
#endif
    string library, page;
    string initialLoad;
    string nextListener;
    bool started;
    bool scanning, ready, closing;
    // Wake the owner view even when Chromium throttles background JS timers.
    readonly System.Windows.Forms.Timer activityClock=new System.Windows.Forms.Timer();
    readonly System.Windows.Forms.Timer alertClock=new System.Windows.Forms.Timer{Interval=30000};
    NotifyIcon importAlert;
    void ClearImportAlert(){
        alertClock.Stop();
        if(importAlert==null)return;
        importAlert.Visible=false;
        importAlert.Dispose();
        importAlert=null;
    }
    void ActivityClicked(){
        if(!ready||closing)return;
        ClearImportAlert();
        ShowDesktop();
        Send(new {type="showActivity"});
    }
    void AlertImport(string outcome){
#if !TEST
        ClearImportAlert();
        if(Visible&&WindowState!=FormWindowState.Minimized&&ContainsFocus)return;
        try{
            importAlert=new NotifyIcon{Icon=Icon,Text="Pagewave",Visible=true};
            importAlert.BalloonTipClicked+=(s,e)=>ActivityClicked();
            importAlert.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)ActivityClicked();};
            string message=outcome=="verified"?"Recording checked. Open Activity to review the import.":
                outcome=="source"?"Download source available again. Open Find a book to review your recordings.":
                outcome=="cleanup"?"Downloads ready for cleanup. Open Pagewave to review verified duplicates.":
                outcome=="imported"?"Import complete. Sync your library after Audiobookshelf scans the folder.":
                outcome=="attention"?"Import needs attention. Open Activity to check the recording.":
                "Ready to import. Open Activity to review completed downloads.";
            importAlert.ShowBalloonTip(12000,"Pagewave",message,outcome=="attention"?ToolTipIcon.Warning:ToolTipIcon.Info);
            alertClock.Start();
        }catch{ClearImportAlert();} // The in-app alert remains available.
#endif
    }
    TaskCompletionSource<bool> absClosing;
    CoreWebView2 web;
    Sources sources;
    Updates updates;
    Covers covers;
    ConnectServer connect;
    CancellationTokenSource waveJob,audioCheck;
    async Task<string> CheckTrack(Dictionary<string,object> args){
        int index;
        if(!int.TryParse(Sources.S(args,"index"),out index)||index<0)return "skipped";
        var id=json.Serialize(Sources.S(args,"book"));
        var script="ownerActive() && !switchingListener ? (book("+id+")?.tracks?.["+index+"]?.src || null) : null";
        var source=json.Deserialize<string>(await web.ExecuteScriptAsync(script));
        if(audioCheck!=null||String.IsNullOrEmpty(source)||source!=Sources.S(args,"src"))return "skipped";
        using(var job=new CancellationTokenSource()){
            audioCheck=job;
            try{return await Task.Run(()=>Audio.CheckAudio(source,job.Token));}
            finally{audioCheck=null;}
        }
    }
    async Task<string> WaveTile(Dictionary<string,object> args){
        if(waveJob!=null)waveJob.Cancel();
        int index;
        if(!int.TryParse(Sources.S(args,"tile"),out index))return null;
        string source=Sources.S(args,"src");
        using(var job=new CancellationTokenSource()){
            waveJob=job;
            try{
                return await Task.Run(()=>Audio.Waveform(source,index,Path.Combine(data,"Waveforms"),job.Token));
            }catch(OperationCanceledException){return null;}
            finally{if(waveJob==job)waveJob=null;}
        }
    }
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool RegisterHotKey(IntPtr window,int id,uint modifiers,uint key);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool UnregisterHotKey(IntPtr window,int id);
    static readonly Keys[] MediaKeys={Keys.MediaPlayPause,Keys.MediaNextTrack,Keys.MediaPreviousTrack,Keys.MediaStop};
    static readonly string[] MediaActions={"toggle","next","prev","pause"};
    int registered;
    bool MediaPriority(bool enabled){
        while(registered>0){
            registered--;
#if !TEST
            UnregisterHotKey(Handle,4200+registered);
#endif
        }
        if(!enabled)return true;
        for(int i=0;i<MediaKeys.Length;i++){
#if !TEST
            if(!RegisterHotKey(Handle,4200+i,0x4000,(uint)MediaKeys[i])){
                MediaPriority(false);
                return false;
            }
#endif
            registered++;
        }
        return true;
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x312&&registered>0){
            int index=m.WParam.ToInt32()-4200;
            if(index>=0&&index<registered){
                Send(new {type="mediaKey",action=MediaActions[index]});
                return;
            }
        }
        base.WndProc(ref m);
    }
    protected override void OnHandleDestroyed(EventArgs e){
        MediaPriority(false);
        base.OnHandleDestroyed(e);
    }
    Rectangle fullBounds;
    Size fullMinimum;
    bool maximised, compact;
    bool immersive,wasMaximised;
    Rectangle originalBounds;
    Point? compactLocation;

    [STAThread]
    static void Main() {
        System.Net.ServicePointManager.SecurityProtocol=System.Net.SecurityProtocolType.SystemDefault;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
#if TEST
        const string instance = @"Local\Pagewave-IntegrationTests";
#else
        const string instance = @"Local\Bookrest-Bookrest";
#endif
        using (var single = new Mutex(true, instance, out first)) {
            if (first) Application.Run(new Bookrest());
            else MessageBox.Show("Pagewave is already open. Check the taskbar or the Pagewave icon by the clock. Close the open copy before starting another one.", "Pagewave");
        }
    }

    Bookrest() {
        activityClock.Tick+=(s,e)=>{activityClock.Stop();if(ready&&!closing)Send(new {type="activityTick"});};
        alertClock.Tick+=(s,e)=>ClearImportAlert();
        Text = "Pagewave";
#if CONNECT_PREVIEW
        Text += " · Connect preview";
#endif
        BackColor = Color.FromArgb(250,248,241);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        var screen = Screen.PrimaryScreen.WorkingArea;
        float scale;
        using (var g = CreateGraphics()) scale = g.DpiX / 96;
        MinimumSize = new Size((int)(820*scale), (int)(540*scale));
        Size = new Size(Math.Min((int)(1280*scale), screen.Width), Math.Min((int)(860*scale),screen.Height));
        Controls.Add(view);
    }

    protected override async void OnShown(EventArgs args) {
        base.OnShown(args);
        try {
            Directory.CreateDirectory(data);
            library = Path.Combine(data,"library.json");
#if TEST
            if(Environment.GetCommandLineArgs().Contains("people")){
                string testLibrary=Path.Combine(data,"profiles-test.json");
                File.Copy(library,testLibrary,true);
                library=testLibrary;
            }
#endif
            page = new Uri(Path.Combine(home,"app","index.html")).AbsoluteUri;
            // Overlap local I/O, validation and account setup with WebView startup.
            // Only touch the WinForms control on the UI thread.
            var browser = StartBrowser();
            var prepare = Task.Run(()=>{
                updates = new Updates(data);
                covers = new Covers(data);
                sources = new Sources(data,Send,covers);
                return LoadMessage(null,Environment.GetCommandLineArgs().Contains("--connect"));
            });
            await Task.WhenAll(browser,prepare);
            if(IsDisposed)return;
            initialLoad=await prepare;
            web = view.CoreWebView2;
            web.AddWebResourceRequestedFilter(Sources.Origin+"*",CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += sources.Stream;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.PermissionRequested += (s,e) => e.State = CoreWebView2PermissionState.Deny;
            web.DownloadStarting += (s,e) => e.Cancel = true;
            web.NavigationStarting += (s,e) => e.Cancel = e.Uri != page;
            web.NewWindowRequested += (s,e) => e.Handled = true;
            web.WebMessageReceived += Message;
            web.Navigate(page);
        } catch (Exception ex) { if(!IsDisposed)Fail(ex); }
    }

    async Task StartBrowser(){
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"WebView"));
        if(!IsDisposed)await view.EnsureCoreWebView2Async(env);
    }

    string LoadMessage(string listener,bool background){
        string contents=File.Exists(library)?File.ReadAllText(library):"null";
        if(contents!="null"){
            var root=json.Deserialize<Dictionary<string,object>>(contents);
            if(root==null)throw new InvalidDataException("Could not read library.json. Check the backup in " + data);
            var backup=Path.Combine(data,"before-profiles.json");
            if(!root.ContainsKey("householdVersion")&&!File.Exists(backup))File.Copy(library,backup);
        }
        return json.Serialize(new {type="load",contents,listener,updates=updates.Status(),background});
    }

    void Fail(Exception ex) {
#if TEST
        File.WriteAllText(Path.Combine(home,"failure.txt"),ex.ToString());
        Environment.Exit(1);
#else
        MessageBox.Show(this,ex.Message,"Pagewave",MessageBoxButtons.OK,MessageBoxIcon.Error);
        ready = false;
        Close();
#endif
    }

    void Send(object value) {
        if (!IsDisposed && !closing) web.PostWebMessageAsJson(json.Serialize(value));
    }

    // Suppress background notifications during shutdown, but the final
    // position check must still receive its own success and error replies.
    void Reply(string op,object value) {
        if(!closing){Send(value);return;}
        if(absClosing!=null && ready && !IsDisposed &&
           (op=="absRead"||op=="absWrite"||op=="absReading"||op=="absFinish"))
            web.PostWebMessageAsJson(json.Serialize(value));
    }

    // Queue immutable snapshots in message order. The worker never needs the UI
    // thread, so a profile switch, backup or final save can safely drain the queue.
    Task writes=Task.FromResult(true);
    Task QueueSave(string contents) {
        return writes=writes.ContinueWith(_=>WriteSnapshot(contents),TaskScheduler.Default);
    }
    void Save(string contents) {
        QueueSave(contents).GetAwaiter().GetResult();
    }
    void WriteSnapshot(string contents) {
        string tmp = library + ".tmp";
        File.WriteAllText(tmp,contents);
        if (File.Exists(library)) File.Replace(tmp,library,library+".bak");
        else File.Move(tmp,library);
    }

    async void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
        if (e.Source != page) return;
        string msg = e.TryGetWebMessageAsString();
        try {
            if(msg=="absFlushed"&&absClosing!=null){absClosing.TrySetResult(true);return;}
            if(ready&&msg.StartsWith("liveDelay:",StringComparison.Ordinal)){
                int seconds;
                activityClock.Stop();
                if(int.TryParse(msg.Substring(10),out seconds)&&seconds>=2&&seconds<=120){
                    activityClock.Interval=seconds*1000;
                    activityClock.Start();
                }
                return;
            }
            if(ready&&msg=="clearImportAlert"){ClearImportAlert();return;}
            if (msg == "ready") {
                activityClock.Stop();ClearImportAlert();
                bool first=!started;
                started=true;
                // Profile switches and rollbacks must always read the latest on-disk snapshot.
                if(!closing&&!IsDisposed)web.PostWebMessageAsJson(initialLoad??LoadMessage(nextListener,false));
                initialLoad=null;
                nextListener=null;
                ready = true;
#if TEST
                if(first)await RunTests();
#endif
            } else if (msg.StartsWith("studio:") && ready) {
                var track=json.Deserialize<Dictionary<string,object>>(msg.Substring(7));
                sources.StudioTrack(Sources.S(track,"id"),Sources.S(track,"src"));
            } else if (msg.StartsWith("call:") && ready) {
                var args=json.Deserialize<Dictionary<string,object>>(msg.Substring(5));
                string id=Sources.S(args,"id"),op=Sources.S(args,"op");
                try {
                    string path=null;
                    if(e.AdditionalObjects!=null)path=e.AdditionalObjects.OfType<CoreWebView2File>().Select(f=>f.Path).FirstOrDefault();
                    object result;
                    if((op=="journey"||op=="wizAlert"||op=="wizRelease"||op=="wizSeries"||op=="wizRemove"||op=="wizOpen")&&await web.ExecuteScriptAsync("Boolean(ownerActive() && state.absSync)")!="true")
                        throw new InvalidOperationException("Only the library owner can use Wizarrd.");
                    if(op=="wizAlert"){AlertImport(Sources.S(args,"outcome"));result=true;}
                    else if(op=="checkAudio")result=await CheckTrack(args);
                    else if(op=="cancelAudioCheck"){if(audioCheck!=null)audioCheck.Cancel();result=true;}
                    else if(op=="coverTint")result=await Task.Run(()=>covers.Tint(Sources.S(args,"src")));
                    else if(op=="waveTile")result=await WaveTile(args);
                    else if(op=="attach"){
                        if(path==null||!path.EndsWith(".epub",StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("Choose an EPUB file.");
                        result=await Task.Run(()=>Epub.Parse(path,data));
                    }else if(op=="read")result=await Task.Run(()=>Epub.Load(Sources.S(args,"epub"),data));
                    else if(op=="framePhoto")result=await Task.Run(()=>FramePhoto(path));
                    else if(op=="previewLocalCover")result=await covers.PreviewLocal(path);
                    else if(op=="exportLibrary")result=ExportLibrary(Sources.S(args,"contents"));
                    else if(op.StartsWith("share",StringComparison.Ordinal))result=Sharing(op,args);
                    else if(op=="saveCard")result=SaveCard(Sources.S(args,"png"));
                    else if(op=="switchListener"){
                        if(scanning||closing)throw new InvalidOperationException("Wait for the library to finish saving.");
                        Save(Sources.S(args,"contents"));
                        nextListener=Sources.S(args,"listener");
                        MediaPriority(false);
                        StopSharing();
                        ready=false;
                        web.Reload();
                        return;
                    }
                    else if(op=="mediaPriority")result=MediaPriority(Sources.S(args,"enabled")=="True");
                    else if(op=="absSnapshot"){
                        var contents=Sources.S(args,"contents");
                        if(!contents.StartsWith("{")||scanning||closing)throw new InvalidOperationException("Finish scanning before migration.");
                        var key=Guid.NewGuid().ToString("N");
                        File.WriteAllText(Path.Combine(data,"before-abs-"+key+".json"),contents);
                        result=key;
                    }
                    else if(op=="absRollback"){
                        var key=Guid.ParseExact(Sources.S(args,"snapshot"),"N").ToString("N");
                        if(scanning||closing)throw new InvalidOperationException("Wait for the scan to finish.");
                        var previous=File.ReadAllText(Path.Combine(data,"before-abs-"+key+".json"));
                        if(!json.Deserialize<Dictionary<string,object>>(previous).ContainsKey("householdVersion"))
                            throw new InvalidDataException("Invalid snapshot.");
                        File.WriteAllText(Path.Combine(data,"after-abs-"+key+".json"),Sources.S(args,"contents"));
                        Save(previous);
                        StopSharing();ready=false;web.Reload();return;
                    }
                    else if(op=="beforeRestore"){
                        writes.GetAwaiter().GetResult();
                        if(File.Exists(library))File.Copy(library,Path.Combine(data,"before-restore.json"),true);
                        result=true;
                    }
                    else if(op=="relinkFolder"){
                        string folder=PickReplacement();
                        result=folder==null?null:await Task.Run(()=>Audio.Scan(new[]{folder},Path.Combine(data,"Covers"),null));
                    }
                    else if(op=="saveLocalCover")result=covers.SaveLocal(Sources.S(args,"key"));
                    else if(op=="coverSearch" || op=="coverPreview" || op=="coverSave")result=await covers.Call(op,args);
                    else if(op=="libraryFolders")result=LibraryFolders();
                    else if(op=="addFolder")result=ChooseLibraryFolder();
                    else if(op=="forgetFolder"){
                        var folders=LibraryFolders();
                        folders.RemoveAll(f=>String.Equals(f,Sources.S(args,"folder"),StringComparison.OrdinalIgnoreCase));
                        SaveFolders(folders);
                        result=folders;
                    }else if(op=="scanFolders"){
                        if(scanning)throw new InvalidOperationException("A scan is already in progress.");
                        var folders=LibraryFolders();
                        string folder=Sources.S(args,"folder");
                        if(!String.IsNullOrEmpty(folder))folders.RemoveAll(f=>!String.Equals(f,folder,StringComparison.OrdinalIgnoreCase));
                        if(folders.Count==0)throw new InvalidOperationException("Choose a library folder first.");
                        var known=new HashSet<string>(json.ConvertToType<string[]>(args["known"]),StringComparer.OrdinalIgnoreCase);
                        await Import(folders.ToArray(),Sources.S(args,"mode")=="startup"?"startup":"rescan",known);
                        result=true;
                    }
                    else if(op=="immersive")result=SetImmersive(Sources.S(args,"enabled")=="True");
                    else if(op=="miniPlayer"){SetImmersive(false);result=SetCompact(!compact);}
                    else if(op=="updateInstall"){
                        await InstallUpdate();
                        return;
                    }else if(op.StartsWith("update",StringComparison.Ordinal))result=await updates.Call(op);
#if TEST
                    else if(shutdownMode!=null&&op.StartsWith("abs",StringComparison.Ordinal))
                        result=await ShutdownFixture(op,args);
#endif
                    else result=await sources.Call(args,path);
                    Reply(op,new {type="reply",id,result});
                }catch(Exception ex){
                    Reply(op,new {type="reply",id,error=op=="attach"?"Could not read that EPUB. Choose a valid, unencrypted text EPUB. "+ex.Message:ex.Message});
                }
            } else if (msg.StartsWith("save:") && ready && !closing) {
                await QueueSave(msg.Substring(5));
            } else if (msg.StartsWith("import:") && !scanning) {
                var paths = e.AdditionalObjects.OfType<CoreWebView2File>().Select(f=>f.Path).ToArray();
                await Import(paths,msg.Substring(7));
            }
        } catch(Exception ex) {
            if (msg=="ready") Fail(ex);
            else Send(new { type="error", message=ex.Message });
        }
    }

    // Only keep a small, local copy of the picture. Do not include EXIF metadata.
    string FramePhoto(string path) {
        if(path==null||!new[]{".jpeg",".jpg",".png"}.Contains(Path.GetExtension(path),StringComparer.OrdinalIgnoreCase))
            throw new InvalidDataException("Choose a JPEG or PNG picture.");
        string folder=Path.Combine(data,"Frames");
        Directory.CreateDirectory(folder);
        string output=Path.Combine(folder,Guid.NewGuid().ToString("N")+".jpg");
        using(var source=Image.FromFile(path)){
            if(source.PropertyIdList.Contains(274)){
                int orientation=source.GetPropertyItem(274).Value[0];
                if(orientation==6)source.RotateFlip(RotateFlipType.Rotate90FlipNone);
                if(orientation==3)source.RotateFlip(RotateFlipType.Rotate180FlipNone);
                if(orientation==8)source.RotateFlip(RotateFlipType.Rotate270FlipNone);
            }
            double scale=Math.Min(1,960.0/Math.Max(source.Width,source.Height));
            using(var thumb=new Bitmap(Math.Max(1,(int)(source.Width*scale)),Math.Max(1,(int)(source.Height*scale)))){
                using(var g=Graphics.FromImage(thumb)){
                    g.Clear(Color.FloralWhite);
                    g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.DrawImage(source,0,0,thumb.Width,thumb.Height);
                }
                thumb.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
            }
        }
        return new Uri(output).AbsoluteUri;
    }

    bool SetImmersive(bool enable){
        if(immersive==enable||compact)return immersive;
        if(enable){
            var screen=Screen.FromControl(this).Bounds;
            wasMaximised=WindowState==FormWindowState.Maximized;
            originalBounds=wasMaximised?RestoreBounds:Bounds;
            WindowState=FormWindowState.Normal;
            FormBorderStyle=FormBorderStyle.None;
            Bounds=screen;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable;
            Bounds=originalBounds;
            if(wasMaximised)WindowState=FormWindowState.Maximized;
        }
        return immersive=enable;
    }

    bool SetCompact(bool enable) {
        if(enable){
            maximised=WindowState==FormWindowState.Maximized;
            fullBounds=maximised?RestoreBounds:Bounds;
            fullMinimum=MinimumSize;
            var area=Screen.FromControl(this).WorkingArea;
            WindowState=FormWindowState.Normal;
            MinimumSize=Size.Empty;
            MaximizeBox=false;
            FormBorderStyle=FormBorderStyle.FixedSingle;
            using(var g=CreateGraphics())ClientSize=new Size((int)(436*g.DpiX/96),(int)(160*g.DpiY/96));
            Location=compactLocation.HasValue&&area.Contains(new Rectangle(compactLocation.Value,Size))
                ?compactLocation.Value:new Point(area.Right-Width-22,area.Bottom-Height-22);
        }else{
            compactLocation=Location;
            FormBorderStyle=FormBorderStyle.Sizable;
            MaximizeBox=true;
            MinimumSize=fullMinimum;
            Bounds=fullBounds;
            if(maximised)WindowState=FormWindowState.Maximized;
        }
        TopMost=compact=enable;
        return compact;
    }

    async Task InstallUpdate() {
        if(scanning||closing)throw new InvalidOperationException("Wait for Pagewave to finish saving or importing books.");
        closing=true;
        try {
            string snapshot=await web.ExecuteScriptAsync("window.finalState()");
            if(!snapshot.StartsWith("{"))throw new IOException("Could not save your library. Setup was cancelled.");
            Save(snapshot);
            updates.Launch();
            ready=false;
            BeginInvoke((Action)Close);
        }catch{closing=false;throw;}
    }

    List<string> LibraryFolders() {
        string file=Path.Combine(data,"folders.json");
        return File.Exists(file)?json.Deserialize<List<string>>(File.ReadAllText(file)):new List<string>();
    }
    string PickReplacement(){
#if TEST
        return scanFixture;
#else
        using(var picker=new FolderBrowserDialog{Description="Find moved audiobooks in this folder and its subfolders",ShowNewFolderButton=false})
            return picker.ShowDialog(this)==DialogResult.OK?picker.SelectedPath:null;
#endif
    }
    bool SaveCard(string png){
        if(String.IsNullOrEmpty(png)||png.Length>6000000)throw new InvalidDataException("Invalid card size.");
        byte[] bytes=Convert.FromBase64String(png);
        if(bytes.Length<24||BitConverter.ToString(bytes,0,16)!="89-50-4E-47-0D-0A-1A-0A-00-00-00-0D-49-48-44-52"||
           !new[]{"00-00-05-A0-00-00-07-08","00-00-05-A0-00-00-05-A0","00-00-04-38-00-00-07-80"}.Contains(BitConverter.ToString(bytes,16,8)))
            throw new InvalidDataException("Expected a Pagewave PNG card.");
#if TEST
        string destination=Path.Combine(data,"card.png");
#else
        string destination;
        using(var picker=new SaveFileDialog{Title="Save Pagewave card",FileName="Pagewave-card-"+DateTime.Now.ToString("yyyy-MM-dd-HHmmss")+".png",
            DefaultExt="png",Filter="PNG image (*.png)|*.png",OverwritePrompt=true}){
            if(picker.ShowDialog(this)!=DialogResult.OK)return false;
            destination=picker.FileName;
        }
#endif
        if(!destination.EndsWith(".png",StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("Choose a .png filename.");
        string temp=destination+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            using(var stream=new MemoryStream(bytes))
            using(var bitmap=new Bitmap(stream))bitmap.Save(temp,System.Drawing.Imaging.ImageFormat.Png);
            if(File.Exists(destination))File.Replace(temp,destination,null);
            else File.Move(temp,destination);
        }finally{if(File.Exists(temp))File.Delete(temp);}
        return true;
    }
    bool ExportLibrary(string contents){
        if(contents.Length>32000000)throw new InvalidDataException("This library exceeds the backup size limit.");
#if TEST
        string destination=Path.Combine(data,"export.pagewave");
#else
        string destination;
        using(var picker=new SaveFileDialog{Title="Export library",FileName="Pagewave-"+DateTime.Today.ToString("yyyy-MM-dd")+".pagewave",
            DefaultExt="pagewave",Filter="Pagewave library (*.pagewave)|*.pagewave",OverwritePrompt=true}){
            if(picker.ShowDialog(this)!=DialogResult.OK)return false;
            destination=picker.FileName;
        }
#endif
        if(!destination.EndsWith(".pagewave",StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Use the .pagewave file extension.");
        string temp=destination+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            File.WriteAllText(temp,contents);
            if(File.Exists(destination))File.Replace(temp,destination,null);
            else File.Move(temp,destination);
        }finally{if(File.Exists(temp))File.Delete(temp);}
        return true;
    }
    void SaveFolders(List<string> folders) {
        string file=Path.Combine(data,"folders.json");
        File.WriteAllText(file+".tmp",json.Serialize(folders));
        if(File.Exists(file))File.Replace(file+".tmp",file,null);
        else File.Move(file+".tmp",file);
    }
    string ChooseLibraryFolder() {
        string root;
#if TEST
        root=scanFixture;
#else
        using(var picker=new FolderBrowserDialog{Description="Choose an audiobook folder to remember and scan, including its subfolders.",ShowNewFolderButton=false}){
            if(picker.ShowDialog(this)!=DialogResult.OK)return null;
            root=picker.SelectedPath;
        }
#endif
        if(String.IsNullOrEmpty(root))return null;
        var folders=LibraryFolders();
        if(!folders.Contains(root,StringComparer.OrdinalIgnoreCase)){
            folders.Add(root);
            SaveFolders(folders);
        }
        return root;
    }

    async Task Import(string[] paths,string mode,HashSet<string> known=null) {
        scanning = true;
        try {
            IProgress<int[]> progress=null;
            if(mode!="startup"){
                Send(new { type="scanning", done=0, total=0 });
                progress = new Progress<int[]>(p => Send(new { type="scanning",done=p[0],total=p[1] }));
            }
            var result = await Task.Run(()=> Audio.Scan(paths,Path.Combine(data,"Covers"),progress,known));
            Send(new { type="import", mode, result });
        } finally { scanning = false; }
    }

    protected override void OnFormClosed(FormClosedEventArgs e){
        if(waveJob!=null)waveJob.Cancel();
        if(audioCheck!=null)audioCheck.Cancel();
        StopSharing();
        ClearImportAlert();alertClock.Dispose();activityClock.Dispose();
        base.OnFormClosed(e);
    }
    protected override async void OnFormClosing(FormClosingEventArgs e) {
        base.OnFormClosing(e);
        if (!ready || e.CloseReason != CloseReason.UserClosing) return;
        e.Cancel = true;
        if (closing) return;
        closing = true;
        try {
            absClosing=new TaskCompletionSource<bool>();
            string pending=await web.ExecuteScriptAsync("window.finishPlayback();AbsShelf.beginClose()");
            if(pending!="true"&&pending!="false")throw new IOException("Could not capture the current position.");
            if(pending=="true")await Task.WhenAny(absClosing.Task,Task.Delay(1200));
            absClosing=null;
            string snapshot=await web.ExecuteScriptAsync("profileSnapshot()");
            if(!snapshot.StartsWith("{"))throw new IOException("Could not read the final library state.");
            Save(snapshot);
        } catch(Exception ex) {
            absClosing=null;
            if (MessageBox.Show(this,"Could not save the latest position. " + ex.Message +
                "\nClose anyway?",Text,MessageBoxButtons.YesNo) != DialogResult.Yes) {
                closing = false;
            }
        }
        if(!closing){
            await web.ExecuteScriptAsync("AbsShelf.cancelClose()");
            return;
        }
        ready = false;
        BeginInvoke((Action)Close);
    }
}
