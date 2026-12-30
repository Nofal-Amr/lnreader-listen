using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        if (args.Contains("--self-test"))
        {
            Environment.ExitCode = Rules.SelfTest() ? 0 : 1;
            return;
        }
        ApplicationConfiguration.Initialize();
        Application.Run(new Launcher());
    }
}

internal static class Rules
{
    public const string Avd = "VonkaiDesktop";
    public const string Package = "com.nofalamr.lnreaderlisten.test";
    public const string ApkSha = "ca35fb17f69b17fa75ee0c7d11dfc4194924f40fe142f8fb76d1760e2c41b067";
    public static string[] OnlineEmulators(string output) => output.Split(new[] {'\r','\n'}, StringSplitOptions.RemoveEmptyEntries)
        .Select(s => s.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        .Where(s => s.Length >= 2 && s[0].StartsWith("emulator-", StringComparison.Ordinal) && s[1] == "device")
        .Select(s => s[0]).ToArray();
    public static bool IsAvd(string output) => output.Split(new[] {'\r','\n'}, StringSplitOptions.RemoveEmptyEntries)
        .Any(s => s.Trim() == Avd);
    public static bool IsInstalled(string output) => output.Split(new[] {'\r','\n'}, StringSplitOptions.RemoveEmptyEntries)
        .Any(s => s.StartsWith("package:", StringComparison.Ordinal));
    public static bool SelfTest() => OnlineEmulators("List of devices attached\nemulator-5554\tdevice\nphone\tdevice\nemulator-5556\toffline").SequenceEqual(new[]{"emulator-5554"})
        && IsAvd("VonkaiDesktop\r\nOK\r\n") && !IsAvd("OtherVonkaiDesktop\nOK") && IsInstalled("package:/data/app/base.apk") && !IsInstalled("error: device offline");
}

internal sealed class Launcher : Form
{
    readonly TextBox sdk = new() { Dock = DockStyle.Fill };
    readonly TextBox log = new() { Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, BackColor = Color.FromArgb(19,24,28), ForeColor = Color.Gainsboro, BorderStyle = BorderStyle.FixedSingle, Font = new Font("Consolas", 10) };
    readonly ComboBox ram = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 120 };
    readonly Label status = new() { AutoSize = true, Text = "Ready", ForeColor = Color.LightSteelBlue };
    readonly Button setup = Btn("Set up Android"), start = Btn("Start Vonkai"), stop = Btn("Stop emulator"), update = Btn("Repair / update APK"), tts = Btn("Google voice settings"), studio = Btn("Android Studio"), browse = Btn("Browse");
    readonly Button[] actions;
    readonly CancellationTokenSource lifetime = new();
    bool busy;
    string? serial;
    readonly string apk = Path.Combine(AppContext.BaseDirectory, "Vonkai-Test5.apk");
    readonly string configPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VonkaiLauncher", "sdk.txt");
    static Button Btn(string text) => new() { Text = text, AutoSize = true, Padding = new Padding(10,5,10,5), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(40,49,55), ForeColor = Color.White, Margin = new Padding(4) };
    public Launcher()
    {
        Text = "Vonkai Launcher · Android Edition";
        MinimumSize = new Size(720, 490); Size = new Size(850, 580); StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(25,31,35); ForeColor = Color.Gainsboro; Font = new Font("Segoe UI",10);
        actions = new[]{setup,start,stop,update,tts,browse};
        var grid = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(22), ColumnCount = 1, RowCount = 7 };
        grid.RowStyles.Add(new RowStyle(SizeType.Absolute,50)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute,48)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute,32)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute,43)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute,48)); grid.RowStyles.Add(new RowStyle(SizeType.Percent,100)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute,30));
        Controls.Add(grid);
        grid.Controls.Add(new Label{Text="Vonkai · Android Launcher",Font=new Font("Segoe UI",21,FontStyle.Bold),ForeColor=Color.White,AutoSize=true},0,0);
        grid.Controls.Add(new Label{Text="Run the original mobile reader with Google Play and Android text-to-speech.\nFirst use: install Android Studio and SDK Command-line Tools, then set up the virtual device.",AutoSize=true},0,1);
        var row = new TableLayoutPanel { Dock=DockStyle.Fill, ColumnCount=3, RowCount=1 };
        row.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,100)); row.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100)); row.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        row.Controls.Add(new Label{Text="Android SDK",AutoSize=true,Anchor=AnchorStyles.Left},0,0);row.Controls.Add(sdk,1,0);row.Controls.Add(browse,2,0);grid.Controls.Add(row,0,2);
        sdk.Text = FindSdk();
        var config = new FlowLayoutPanel { Dock=DockStyle.Fill, AutoSize=true };
        config.Controls.Add(new Label{Text="Emulator RAM",AutoSize=true,Margin=new Padding(4,10,6,4)});
        ram.Items.AddRange(new object[]{"2048 MB","3072 MB","4096 MB"});ram.SelectedIndex=0;config.Controls.Add(ram);config.Controls.Add(studio);config.Controls.Add(setup);grid.Controls.Add(config,0,3);
        var controls = new FlowLayoutPanel { Dock=DockStyle.Fill, AutoSize=true };
        start.BackColor=Color.FromArgb(40,110,82); controls.Controls.AddRange(new Control[]{start,tts,update,stop});grid.Controls.Add(controls,0,4);
        grid.Controls.Add(log,0,5);grid.Controls.Add(status,0,6);
        browse.Click += (_,_) => { using var f=new FolderBrowserDialog{Description="Choose the Android SDK directory",SelectedPath=Directory.Exists(sdk.Text)?sdk.Text:""};if(f.ShowDialog(this)==DialogResult.OK)sdk.Text=f.SelectedPath; };
        studio.Click += (_,_) => OpenUrl("https://developer.android.com/studio");
        setup.Click += async (_,_) => await RunAction(Setup);
        start.Click += async (_,_) => await RunAction(()=>Launch(false));
        update.Click += async (_,_) => await RunAction(()=>Launch(true));
        stop.Click += async (_,_) => await RunAction(Stop);
        tts.Click += async (_,_) => await RunAction(VoiceSettings);
        FormClosing += (_,_) => lifetime.Cancel();
        Log("Preview 0.2.0 · Android Test 5. No changes to the phone application.");
        Log("Google voices must be selected and tested inside the emulator.");
    }
    void Log(string s) { if (!IsDisposed) {log.AppendText($"[{DateTime.Now:HH:mm:ss}] {s}\r\n");} }
    static void OpenUrl(string url) => Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
    string FindSdk()
    {
        try { if(File.Exists(configPath)){var saved=File.ReadAllText(configPath).Trim();if(Directory.Exists(saved))return saved;} } catch {}
        return new[]{Environment.GetEnvironmentVariable("ANDROID_HOME"),Environment.GetEnvironmentVariable("ANDROID_SDK_ROOT"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Android","Sdk")}.FirstOrDefault(p=>p is not null&&Directory.Exists(p))??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Android","Sdk");
    }
    string SdkPath() => Path.GetFullPath(sdk.Text.Trim());
    string Tool(params string[] parts) => Path.Combine(new[]{SdkPath()}.Concat(parts).ToArray());
    void SaveSdk(){ Directory.CreateDirectory(Path.GetDirectoryName(configPath)!);File.WriteAllText(configPath,SdkPath()); }
    async Task RunAction(Func<Task> fn)
    {
        if(busy)return;
        busy=true;foreach(var b in actions)b.Enabled=false;sdk.Enabled=ram.Enabled=false;status.Text="Working…";
        try{await fn();status.Text="Ready";}
        catch(OperationCanceledException){status.Text="Cancelled";}
        catch(Exception e){Log("ERROR: "+e.Message);status.Text="Action interrupted";MessageBox.Show(this,e.Message,"Vonkai",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
        finally{busy=false;foreach(var b in actions)b.Enabled=true;sdk.Enabled=ram.Enabled=true;}
    }
    string RequireTool(params string[] parts)
    {
        var p=Tool(parts);if(!File.Exists(p))throw new Exception("Android SDK is incomplete. Install Android Studio and SDK Command-line Tools, then choose Set up Android. Missing: "+p);return p;
    }
    ProcessStartInfo Info(string exe,params string[] args)
    {
        var psi=new ProcessStartInfo(exe){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
        foreach(var arg in args)psi.ArgumentList.Add(arg);
        psi.Environment["ANDROID_HOME"]=SdkPath();psi.Environment["ANDROID_SDK_ROOT"]=SdkPath();return psi;
    }
    async Task<(int Code,string Text)> Run(string exe,params string[] args)
    {
        using var p=Process.Start(Info(exe,args))??throw new Exception("Could not start "+exe);
        var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);timeout.CancelAfter(TimeSpan.FromMinutes(3));
        try{await p.WaitForExitAsync(timeout.Token);}catch(OperationCanceledException){try{p.Kill(true);}catch{}throw new Exception("Command timed out or was cancelled: "+Path.GetFileName(exe));}
        return (p.ExitCode,(await stdout)+"\n"+(await stderr));
    }
    async Task<string> Checked(string exe,params string[] args){var r=await Run(exe,args);if(r.Code!=0)throw new Exception(Path.GetFileName(exe)+" failed: "+r.Text.Trim());return r.Text.Trim();}
    string Adb()=>RequireTool("platform-tools","adb.exe");
    async Task<string?> FindRunning()
    {
        var list=await Checked(Adb(),"devices");
        foreach(var s in Rules.OnlineEmulators(list)){var result=await Run(Adb(),"-s",s,"emu","avd","name");if(result.Code==0&&Rules.IsAvd(result.Text))return s;}
        return null;
    }
    async Task Setup()
    {
        SaveSdk();var installed=Tool("emulator","emulator.exe");
        if(File.Exists(installed)&&(await Run(installed,"-list-avds")).Text.Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries).Any(s=>s.Trim()==Rules.Avd))
        {Log("The dedicated AVD already exists. Use Start Vonkai.");return;}
        var candidates=Directory.Exists(Tool("cmdline-tools"))?Directory.EnumerateDirectories(Tool("cmdline-tools")).OrderByDescending(x=>Path.GetFileName(x)=="latest").ThenByDescending(x=>x).ToArray():Array.Empty<string>();
        var tools=candidates.FirstOrDefault(d=>File.Exists(Path.Combine(d,"bin","sdkmanager.bat"))&&File.Exists(Path.Combine(d,"bin","avdmanager.bat")));
        if(tools is null)throw new Exception("Open Android Studio → SDK Manager → SDK Tools → Android SDK Command-line Tools (latest). Install them, then retry.");
        var java=Environment.GetEnvironmentVariable("JAVA_HOME");
        if(string.IsNullOrEmpty(java)||!File.Exists(Path.Combine(java,"bin","java.exe"))){
            java=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Android","Android Studio","jbr");
            if(!File.Exists(Path.Combine(java,"bin","java.exe")))throw new Exception("Java not found. Install Android Studio at the default location or configure JAVA_HOME.");
        }
        var script=Path.Combine(AppContext.BaseDirectory,"Setup-Android.cmd");
        if(!File.Exists(script))throw new Exception("Extract the entire launcher ZIP before running.");
        var psi=new ProcessStartInfo("cmd.exe"){UseShellExecute=false,CreateNoWindow=false,Arguments="/d /s /c \"\""+script+"\"\""};
        psi.Environment["ANDROID_HOME"]=SdkPath();psi.Environment["ANDROID_SDK_ROOT"]=SdkPath();psi.Environment["JAVA_HOME"]=java;
        psi.Environment["VONKAI_SDKMANAGER"]=Path.Combine(tools,"bin","sdkmanager.bat");psi.Environment["VONKAI_AVDMANAGER"]=Path.Combine(tools,"bin","avdmanager.bat");
        Log("Setup console opened. Read and accept Google licenses yourself; wait for downloads.");
        using var process=Process.Start(psi)??throw new Exception("Could not open setup console");
        await process.WaitForExitAsync(lifetime.Token);
        if(process.ExitCode!=0)throw new Exception("Setup failed. See the setup console and Android Studio SDK Manager.");
        Log("Setup finished. Click Start Vonkai.");
    }
    static bool BusyPort(int p){var c=new TcpListener(IPAddress.Loopback,p);try{c.Start();return false;}catch(SocketException){return true;}finally{c.Stop();}}
    [StructLayout(LayoutKind.Sequential)] struct MemStatus {public uint length, load;public ulong total,available,totalPage,availablePage,totalVirtual,availableVirtual,extended;}
    [DllImport("kernel32.dll",SetLastError=true)]static extern bool GlobalMemoryStatusEx(ref MemStatus status);
    bool ConfirmMemory()
    {
        var s=new MemStatus{length=(uint)Marshal.SizeOf<MemStatus>()};int requested=2048+ram.SelectedIndex*1024;
        if(GlobalMemoryStatusEx(ref s)&&s.available<(ulong)(requested+1024)*1024*1024)
        {
            var free=s.available/1024/1024;
            return MessageBox.Show(this,$"Only {free} MB physical memory is free. Close browser tabs or other programs before starting the {requested} MB emulator. Continue anyway?","Low available RAM",MessageBoxButtons.YesNo,MessageBoxIcon.Warning)==DialogResult.Yes;
        }
        return true;
    }
    async Task Launch(bool repair)
    {
        SaveSdk();var emulator=RequireTool("emulator","emulator.exe");var adb=Adb();
        await Checked(adb,"start-server");
        serial=await FindRunning();
        if(serial is null)
        {
            if(!ConfirmMemory()){Log("Start cancelled. Free memory and retry.");return;}
            if(!Rules.IsAvd(await Checked(emulator,"-list-avds")))throw new Exception("VonkaiDesktop does not exist. Click Set up Android first.");
            var accel=await Run(emulator,"-accel-check");Log(accel.Text.Trim());
            if(accel.Code!=0)throw new Exception("Hardware virtualization is unavailable. Enable Windows Hypervisor Platform in Windows Features and restart; check AMD SVM in BIOS if required.");
            int port=Enumerable.Range(0,10).Select(i=>5580+2*i).FirstOrDefault(p=>!BusyPort(p)&&!BusyPort(p+1));if(port==0)throw new Exception("No free emulator port. Close other emulators.");
            serial="emulator-"+port;
            var info=Info(emulator,"-avd",Rules.Avd,"-port",port.ToString(),"-memory",(2048+ram.SelectedIndex*1024).ToString());
            info.RedirectStandardOutput=false;info.RedirectStandardError=false;
            using var launched=Process.Start(info)??throw new Exception("Could not start emulator");
            Log("Starting dedicated Android emulator "+serial+"…");
        }
        var selected=serial!;
        var deadline=DateTime.UtcNow.AddMinutes(8);
        bool booted=false;
        while(DateTime.UtcNow<deadline)
        {
            lifetime.Token.ThrowIfCancellationRequested();
            var name=await Run(adb,"-s",selected,"emu","avd","name");
            if(name.Code==0&&Rules.IsAvd(name.Text))
            {
                var prop=await Run(adb,"-s",selected,"shell","getprop","sys.boot_completed");
                if(prop.Code==0&&prop.Text.Trim()=="1"){booted=true;break;}
            }
            await Task.Delay(3000,lifetime.Token);
        }
        if(!booted)throw new Exception("Android boot did not complete. Check the emulator window and available memory.");
        Log("Android ready. Unlock the emulator and finish any first-start prompts.");
        var p=await Run(adb,"-s",selected,"shell","pm","path",Rules.Package);
        if(repair||!Rules.IsInstalled(p.Text))
        {
            if(!File.Exists(apk))throw new Exception("Vonkai-Test5.apk is missing. Extract the whole launcher ZIP.");
            await using var stream=File.OpenRead(apk);
            if(!Convert.ToHexString(await SHA256.HashDataAsync(stream)).Equals(Rules.ApkSha,StringComparison.OrdinalIgnoreCase))throw new Exception("APK checksum mismatch. Download the original launcher archive again.");
            Log("Installing verified Vonkai APK (existing data is preserved)...");
            var result=await Checked(adb,"-s",selected,"install","-r",apk);
            if(!result.Contains("Success",StringComparison.OrdinalIgnoreCase))throw new Exception("Android did not confirm APK installation: "+result);
        }
        var launchResult=await Checked(adb,"-s",selected,"shell","monkey","-p",Rules.Package,"-c","android.intent.category.LAUNCHER","1");
        if(!launchResult.Contains("Events injected: 1",StringComparison.OrdinalIgnoreCase))throw new Exception("Android did not confirm app launch: "+launchResult);
        Log("Vonkai launched. Select Speech Recognition and Synthesis from Google inside Android TTS settings, then select and test the voice.");
    }
    async Task VoiceSettings()
    {
        var s=await FindRunning()??throw new Exception("Start Vonkai first.");
        var result=await Run(Adb(),"-s",s,"shell","am","start","-a","com.android.settings.TTS_SETTINGS");
        Log(result.Text.Trim());
        if(result.Code!=0||result.Text.Contains("Error",StringComparison.OrdinalIgnoreCase))await Checked(Adb(),"-s",s,"shell","am","start","-a","android.settings.SETTINGS");
        Log("Use Android Settings → Text-to-speech output. If Google TTS is missing, install/update it from Google Play.");
    }
    async Task Stop()
    {
        var s=await FindRunning()??throw new Exception("The Vonkai emulator is not running.");
        await Checked(Adb(),"-s",s,"emu","kill");serial=null;Log("Vonkai emulator stopped. Virtual device data retained.");
    }
}
