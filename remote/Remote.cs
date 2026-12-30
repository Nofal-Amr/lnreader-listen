using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

internal static class Rules {
    internal static bool SafeSerial(string s) { return Regex.IsMatch(s ?? "", @"^[A-Za-z0-9_.:\-\[\]]{1,180}$") && !s.StartsWith("-"); }
    internal static bool IsEndpoint(string s) {
        int port; var m=Regex.Match(s ?? "", @"^(?:[0-9]{1,3}\.){3}[0-9]{1,3}:([0-9]{1,5})$");
        System.Net.IPAddress ip; return m.Success && int.TryParse(m.Groups[1].Value,out port) && port>0 && port<=65535 &&
            System.Net.IPAddress.TryParse(s.Substring(0,s.LastIndexOf(':')),out ip) && ip.AddressFamily==System.Net.Sockets.AddressFamily.InterNetwork;
    }
    internal static List<Device> Devices(string text) {
        var result=new List<Device>();
        foreach(var line in text.Split('\n')) {
            var fields=Regex.Split(line.Trim(),@"\s+");
            if(fields.Length<2 || fields[1]!="device" || !SafeSerial(fields[0]) || fields[0].StartsWith("emulator-")) continue;
            var model=fields.FirstOrDefault(x=>x.StartsWith("model:"));
            result.Add(new Device(fields[0],model==null?"Android":model.Substring(6).Replace('_',' ')));
        }
        return result;
    }
    internal static bool IsVonkaiSession(string text) {
        var tags=Regex.Matches(text,@"(?m)^\s*tag=LNReaderTTS,\s*package=([^\s,]+)\s*$");
        if(tags.Count!=1)return false;
        return new[]{"com.nofalamr.lnreaderlisten","com.nofalamr.lnreaderlisten.test","com.nofalamr.lnreaderlisten.debug"}.Contains(tags[0].Groups[1].Value);
    }
    internal static bool IsCommand(string c) {return new[]{"play","pause","next","previous"}.Contains(c);}
    internal static bool SelfTest() {
        return Devices("List of devices attached\nABC device model:Samsung\nemulator-5554 device\nXYZ unauthorized\n192.168.1.3:8888 device model:Pixel\n").Count==2 &&
            IsVonkaiSession("Sessions:\n tag=LNReaderTTS, package=com.nofalamr.lnreaderlisten.test\n") &&
            !IsVonkaiSession(" tag=LNReaderTTS, package=com.other\n") &&
            !IsVonkaiSession(" tag=LNReaderTTS, package=com.nofalamr.lnreaderlisten.test\n tag=LNReaderTTS, package=com.nofalamr.lnreaderlisten\n") &&
            IsEndpoint("192.168.1.3:8888") && !IsEndpoint("192.168.1.3:0") && !SafeSerial("-x") && !SafeSerial("a & b") && !IsCommand("stop");
    }
}
internal sealed class Device { internal string Serial, Model; internal Device(string s,string m){Serial=s;Model=m;} public override string ToString(){return Model+"  ("+Serial+")";} }
internal static class Program {
    [STAThread] static void Main(string[] args) {
        if(args.Contains("--self-test")) {Environment.ExitCode=Rules.SelfTest()?0:1;return;}
        bool first; using(var mutex=new System.Threading.Mutex(true,"Local\\VonkaiRemotePlayer",out first)){
            if(!first){MessageBox.Show("Vonkai Remote Player is already running. Look in the system tray.");return;}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new Remote());
        }
    }
}
internal sealed class Remote:Form {
    readonly string tools=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"scrcpy");
    readonly ComboBox devices=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Dock=DockStyle.Fill};
    readonly Label state=new Label{AutoSize=true,Text="Not connected"}, hint=new Label{AutoSize=true,MaximumSize=new Size(445,0)};
    readonly TextBox log=new TextBox{Multiline=true,ReadOnly=true,Dock=DockStyle.Fill,ScrollBars=ScrollBars.Vertical,BackColor=Color.FromArgb(24,27,31),ForeColor=Color.Gainsboro};
    readonly Button refresh=Button("Refresh"),wifi=Button("Wi-Fi setup"), audio=Button("Connect audio"), end=Button("Disconnect"), controls=Button("Link controls"), previous=Button("Previous"), play=Button("Play"), pause=Button("Pause"), next=Button("Next");
    readonly NotifyIcon tray=new NotifyIcon{Icon=SystemIcons.Application,Text="Vonkai Remote Player",Visible=true};
    readonly ContextMenuStrip menu=new ContextMenuStrip();
    ToolStripMenuItem[] mediaItems;
    Process stream, monitor;
    string activeSerial;
    bool closing,busy,monitorReady;
    static Button Button(string s){return new Button{Text=s,AutoSize=true,Padding=new Padding(8,5,8,5),FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(43,51,59),ForeColor=Color.White,Margin=new Padding(3)};}
    public Remote() {
        Text="Vonkai Remote Player"; Size=new Size(530,490); MinimumSize=new Size(530,490); StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(27,32,38);ForeColor=Color.Gainsboro;Font=new Font("Segoe UI",10);Icon=SystemIcons.Application;
        var grid=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(18),ColumnCount=1,RowCount=7};
        grid.RowStyles.Add(new RowStyle(SizeType.Absolute,42));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,55));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,42));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,45));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,42));grid.RowStyles.Add(new RowStyle(SizeType.Percent,100));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,28));Controls.Add(grid);
        grid.Controls.Add(new Label{Text="Vonkai  /  Remote Player",Font=new Font("Segoe UI",18,FontStyle.Bold),AutoSize=true,ForeColor=Color.White},0,0);
        hint.Text="Start listening on your phone. Connect over USB or trusted Wi-Fi. Audio only; the phone remains your reader.";grid.Controls.Add(hint,0,1);
        var row=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=3,RowCount=1};row.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));row.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));row.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));row.Controls.Add(devices,0,0);row.Controls.Add(refresh,1,0);row.Controls.Add(wifi,2,0);grid.Controls.Add(row,0,2);
        audio.BackColor=Color.FromArgb(36,105,83);grid.Controls.Add(Row(audio,end,controls),0,3);grid.Controls.Add(Row(previous,play,pause,next),0,4);
        grid.Controls.Add(log,0,5);grid.Controls.Add(state,0,6);
        menu.Items.Add("Open Vonkai",null,delegate{ShowWindow();});
        mediaItems=new[]{MenuCommand("Previous","previous"),MenuCommand("Play","play"),MenuCommand("Pause","pause"),MenuCommand("Next","next")};
        menu.Items.Add(new ToolStripSeparator());menu.Items.Add("Disconnect audio",null,delegate{Disconnect();});menu.Items.Add("Exit",null,delegate{closing=true;Close();});tray.ContextMenuStrip=menu;tray.DoubleClick+=delegate{ShowWindow();};
        refresh.Click+=async delegate{await ActionAsync(RefreshDevices);}; wifi.Click+=async delegate{await ActionAsync(Wifi);};
        audio.Click+=async delegate{await ActionAsync(ConnectAudio);}; end.Click+=delegate{Disconnect();};controls.Click+=async delegate{await ActionAsync(Link);};
        previous.Click+=delegate{Send("previous");};play.Click+=delegate{Send("play");};pause.Click+=delegate{Send("pause");};next.Click+=delegate{Send("next");};
        devices.SelectedIndexChanged+=delegate{Buttons();}; Shown+=async delegate{await ActionAsync(RefreshDevices);};
        Resize+=delegate{if(WindowState==FormWindowState.Minimized) Hide();};
        FormClosing+=delegate(object sender,FormClosingEventArgs e){if(!closing && e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();return;}closing=true;Disconnect();tray.Visible=false;tray.Dispose();};
        Log("Preview 0.1. USB first; Wi-Fi optional. No emulator, no game integration.");
        Buttons();
    }
    static FlowLayoutPanel Row(params Control[] c){var row=new FlowLayoutPanel{Dock=DockStyle.Fill};row.Controls.AddRange(c);return row;}
    ToolStripMenuItem MenuCommand(string label,string command){var item=new ToolStripMenuItem(label);item.Click+=delegate{Send(command);};menu.Items.Add(item);return item;}
    void ShowWindow(){Show();WindowState=FormWindowState.Normal;Activate();}
    void Log(string s){if(closing || IsDisposed)return; if(InvokeRequired){try{BeginInvoke((Action)(()=>Log(s)));}catch(InvalidOperationException){}return;}if(log.TextLength>16000)log.Clear();log.AppendText(DateTime.Now.ToString("HH:mm:ss")+"  "+s+"\r\n");}
    void Buttons(){bool connected=stream!=null&&!stream.HasExited;bool linked=connected&&monitorReady&&monitor!=null&&!monitor.HasExited;refresh.Enabled=wifi.Enabled=devices.Enabled=!busy&&!connected;audio.Enabled=!busy&&!connected&&devices.SelectedItem!=null;end.Enabled=!busy&&connected;controls.Enabled=!busy&&connected&&!linked;foreach(var b in new[]{previous,play,pause,next})b.Enabled=!busy&&linked;foreach(var item in mediaItems)item.Enabled=!busy&&linked;}
    async Task ActionAsync(Func<Task> fn){if(busy||closing)return;busy=true;Buttons();try{await fn();}catch(Exception ex){Log(ex.Message);state.Text="Action failed — see log";}finally{busy=false;if(!closing)Buttons();}}
    string Tool(string name){var file=Path.Combine(tools,name);if(!File.Exists(file))throw new Exception("Missing "+name+". Extract the complete official bundle.");return file;}
    ProcessStartInfo StartInfo(string exe,string args){return new ProcessStartInfo(Tool(exe),args){WorkingDirectory=tools,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};}
    async Task<string> Adb(string args) {
        return await Task.Run(()=>{using(var p=Process.Start(StartInfo("adb.exe",args))){var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();if(!p.WaitForExit(20000)){try{p.Kill();}catch{}throw new Exception("Android connection timed out.");}Task.WaitAll(stdout,stderr);
            var result=(stdout.Result+"\n"+stderr.Result).Trim();if(p.ExitCode!=0)throw new Exception("ADB: "+result);return result;}});
    }
    async Task RefreshDevices(){
        var available=Rules.Devices(await Adb("devices -l"));
        var old=devices.SelectedItem as Device;devices.Items.Clear();foreach(var d in available)devices.Items.Add(d);
        int i=old==null?-1:available.FindIndex(d=>d.Serial==old.Serial);if(i>=0)devices.SelectedIndex=i;else if(available.Count==1)devices.SelectedIndex=0;
        state.Text=available.Count==0?"No authorized phone — connect and allow USB debugging":"Choose your phone";
        Log(available.Count+" authorized physical device(s).");
    }
    async Task Wifi(){
        using(var dialog=new Form{Text="Trusted Wi-Fi / Android 11+",Size=new Size(470,305),StartPosition=FormStartPosition.CenterParent,FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,MinimizeBox=false}){
            var box=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(12)};
            box.Controls.Add(new Label{Text="Phone > Developer options > Wireless debugging.\nOpen Pair device with pairing code. Enter that endpoint and code.\nThen enter the separate IP address & port on the main screen.",AutoSize=true});
            var pair=new TextBox{Width=400};var code=new TextBox{Width=400,UseSystemPasswordChar=true};var connect=new TextBox{Width=400};
            box.Controls.Add(new Label{Text="Pairing IP:port (optional if already paired)",AutoSize=true});box.Controls.Add(pair);box.Controls.Add(new Label{Text="6-digit pairing code",AutoSize=true});box.Controls.Add(code);box.Controls.Add(new Label{Text="Connection IP:port",AutoSize=true});box.Controls.Add(connect);
            var ok=new Button{Text="Connect",DialogResult=DialogResult.OK,AutoSize=true};box.Controls.Add(ok);dialog.Controls.Add(box);dialog.AcceptButton=ok;
            if(dialog.ShowDialog(this)!=DialogResult.OK)return;
            if(!Rules.IsEndpoint(connect.Text.Trim()))throw new Exception("Enter a valid IPv4 connection endpoint.");
            if(pair.Text.Trim().Length>0||code.Text.Length>0){
                if(!Rules.IsEndpoint(pair.Text.Trim())||!Regex.IsMatch(code.Text,@"^[0-9]{6}$"))throw new Exception("Invalid pairing endpoint or code.");
                var result=await Adb("pair "+pair.Text.Trim()+" "+code.Text);code.Clear();if(!result.Contains("Successfully paired"))throw new Exception("Pairing failed. Open a fresh pairing code and retry.");Log("Phone paired.");
            }
            var connection=await Adb("connect "+connect.Text.Trim());Log(connection);await RefreshDevices();
        }
    }
    async Task ConnectAudio(){
        var device=devices.SelectedItem as Device;if(device==null||!Rules.SafeSerial(device.Serial))throw new Exception("Select an authorized phone.");
        activeSerial=device.Serial;
        var api=await Adb("-s "+activeSerial+" shell getprop ro.build.version.sdk");int version;if(!int.TryParse(api.Trim(),out version)||version<30)throw new Exception("Audio sharing requires Android 11 or later.");
        var p=new Process{StartInfo=StartInfo("scrcpy.exe","--serial="+activeSerial+" --no-window --require-audio --audio-buffer=250"),EnableRaisingEvents=true};
        p.StartInfo.EnvironmentVariables["ADB"]=Tool("adb.exe");
        p.OutputDataReceived+=delegate(object o,DataReceivedEventArgs e){if(e.Data!=null)Log(e.Data);};p.ErrorDataReceived+=delegate(object o,DataReceivedEventArgs e){if(e.Data!=null)Log(e.Data);};
        p.Exited+=delegate{Ui(()=>{if(stream==p){stream=null;StopMonitor();state.Text="Audio disconnected";Log("Audio process ended.");Buttons();}p.Dispose();});};
        p.Start();stream=p;p.BeginOutputReadLine();p.BeginErrorReadLine();state.Text="Audio starting — listen for sound";
        await Task.Delay(1200);
        if(stream!=p||p.HasExited)throw new Exception("Audio process exited. Check phone authorization and the log.");
        state.Text="Audio stream running";Log("Audio stream is running. Start Vonkai playback on the phone.");
        try{await Link();}catch(Exception ex){Log(ex.Message);}
    }
    void Ui(Action a){if(closing||IsDisposed)return;try{BeginInvoke(a);}catch(InvalidOperationException){}}
    async Task Link(){
        if(stream==null||stream.HasExited)throw new Exception("Connect audio first.");
        StopMonitor();var sessions=await Adb("-s "+activeSerial+" shell cmd media_session list-sessions");
        if(!Rules.IsVonkaiSession(sessions))throw new Exception("Start listening in one Vonkai version on the phone, then Link controls. Only one LNReaderTTS session is allowed.");
        var info=StartInfo("adb.exe","-s "+activeSerial+" shell -T cmd media_session monitor LNReaderTTS");info.RedirectStandardInput=true;
        var p=new Process{StartInfo=info,EnableRaisingEvents=true};var ready=new TaskCompletionSource<bool>();
        p.OutputDataReceived+=delegate(object o,DataReceivedEventArgs e){if(e.Data==null)return;if(e.Data.IndexOf("Monitoring session LNReaderTTS",StringComparison.OrdinalIgnoreCase)>=0)ready.TrySetResult(true);};
        p.ErrorDataReceived+=delegate(object o,DataReceivedEventArgs e){if(e.Data!=null)Log(e.Data);};
        p.Exited+=delegate{ready.TrySetResult(false);Ui(()=>{if(monitor==p){monitor=null;monitorReady=false;state.Text="Audio running — controls need linking";Buttons();}p.Dispose();});};
        p.Start();monitor=p;p.BeginOutputReadLine();p.BeginErrorReadLine();
        var outcome=await Task.WhenAny(ready.Task,Task.Delay(6000));
        if(outcome!=ready.Task||!ready.Task.Result||monitor!=p){StopMonitor();throw new Exception("Could not link the Vonkai media session on this Android version.");}
        monitorReady=true;state.Text="Audio running / Vonkai controls linked";Log("Connected to Vonkai's own media session.");Buttons();
    }
    void Send(string command){
        if(busy||!Rules.IsCommand(command)||monitor==null||!monitorReady||monitor.HasExited)return;
        try{monitor.StandardInput.WriteLine(command);monitor.StandardInput.Flush();Log("Sent "+command+" to Vonkai.");}catch(Exception ex){Log("Control failed: "+ex.Message);StopMonitor();Buttons();}
    }
    static void Kill(Process p){if(p==null)return;try{if(!p.HasExited)p.Kill();}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}}
    void StopMonitor(){var p=monitor;monitor=null;monitorReady=false;if(p!=null){try{p.StandardInput.WriteLine("q");p.StandardInput.Flush();}catch{}Kill(p);}}
    void Disconnect(){StopMonitor();var p=stream;stream=null;Kill(p);activeSerial=null;state.Text="Disconnected";if(!closing){Log("Audio disconnected. Phone playback state is unchanged.");Buttons();}}
}
