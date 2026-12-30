using System.Buffers.Binary;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using NAudio.Wave;
using QRCoder;

static class Protocol
{
    public const int Limit = 16 * 1024 * 1024 + 8;
    public static bool Private(IPAddress ip)
    {
        if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
        var b = ip.GetAddressBytes();
        return b[0] == 10 || b[0] == 192 && b[1] == 168 || b[0] == 172 && b[1] >= 16 && b[1] <= 31;
    }
    public static async Task<(byte Type, byte[] Body)> Read(Stream s, int limit, CancellationToken ct)
    {
        var header = new byte[5]; await s.ReadExactlyAsync(header, ct);
        int length = BinaryPrimitives.ReadInt32BigEndian(header.AsSpan(1));
        if (length < 0 || length > limit) throw new InvalidDataException("Invalid frame length.");
        byte[] body = new byte[length]; await s.ReadExactlyAsync(body, ct); return (header[0], body);
    }
    public static async Task Write(Stream s, byte type, byte[] body, CancellationToken ct)
    {
        byte[] head = new byte[5]; head[0] = type; BinaryPrimitives.WriteInt32BigEndian(head.AsSpan(1), body.Length);
        await s.WriteAsync(head, ct); await s.WriteAsync(body, ct); await s.FlushAsync(ct);
    }
    public static async Task<bool> Test()
    {
        using var m = new MemoryStream();
        await Write(m, 7, new byte[] { 1, 2 }, CancellationToken.None); m.Position = 0;
        var frame = await Read(m, 10, CancellationToken.None);
        if (frame.Type != 7 || !frame.Body.SequenceEqual(new byte[] { 1, 2 })) return false;
        m.Position = 0; try { await Read(m, 1, CancellationToken.None); return false; } catch (InvalidDataException) { }
        return Private(IPAddress.Parse("192.168.1.1")) && Private(IPAddress.Parse("10.0.0.2")) && !Private(IPAddress.Parse("8.8.8.8"));
    }
}
sealed class Session : IDisposable
{
    public readonly SslStream Stream;
    public readonly CancellationTokenSource Life = new();
    readonly SemaphoreSlim gate = new(1);
    public Session(SslStream s) { Stream = s; }
    public async Task Send(byte type, byte[] body)
    {
        await gate.WaitAsync(Life.Token);
        try { await Protocol.Write(Stream, type, body, Life.Token); }
        finally { gate.Release(); }
    }
    public void Dispose() { Life.Cancel(); Stream.Dispose(); }
}
sealed class Server : IDisposable
{
    readonly TcpListener listener;
    readonly X509Certificate2 cert;
    readonly byte[] secret = RandomNumberGenerator.GetBytes(32);
    readonly CancellationTokenSource life = new();
    public string Code { get; }
    public event Action<Session, byte[], long>? Audio;
    public event Action<Session>? Cancel;
    public event Action<Session>? Connected;
    public event Action? Disconnected;
    public event Action<string>? Error;
    public Server(IPAddress address)
    {
        using var rsa = RSA.Create(2048);
        var request = new CertificateRequest("CN=Vonkai Connect", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        cert = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddDays(1));
        listener = new TcpListener(address, 0); listener.Start(1);
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        Code = $"VKC1|{address}|{port}|{Convert.ToHexString(SHA256.HashData(cert.RawData))}|{Convert.ToHexString(secret)}";
    }
    public async Task Run()
    {
        // Pair once for the lifetime of this listener; restarting rotates the secret and certificate.
        while (!life.IsCancellationRequested)
        {
            try
            {
                using var client = await listener.AcceptTcpClientAsync(life.Token);
                if (client.Client.RemoteEndPoint is not IPEndPoint peer || !Protocol.Private(peer.Address)) continue;
                using var ssl = new SslStream(client.GetStream(), false);
                using var handshake = CancellationTokenSource.CreateLinkedTokenSource(life.Token);
                handshake.CancelAfter(TimeSpan.FromSeconds(12));
                await ssl.AuthenticateAsServerAsync(new SslServerAuthenticationOptions { ServerCertificate = cert, EnabledSslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13 }, handshake.Token);
                var hello = await Protocol.Read(ssl, 32, handshake.Token);
                if (hello.Type != 1 || !CryptographicOperations.FixedTimeEquals(hello.Body, secret)) continue;
                using var session = new Session(ssl);
                await session.Send(1, Array.Empty<byte>());
                Connected?.Invoke(session);
                var heartbeat = Task.Run(async () =>
                {
                    try { while (true) { await Task.Delay(4000, session.Life.Token); await session.Send(5, Array.Empty<byte>()); } }
                    catch { session.Dispose(); }
                });
                try
                {
                    while (!life.IsCancellationRequested)
                    {
                        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(life.Token, session.Life.Token);
                        timeout.CancelAfter(TimeSpan.FromSeconds(20));
                        var f = await Protocol.Read(ssl, Protocol.Limit, timeout.Token);
                        if (f.Type == 2 && f.Body.Length >= 52)
                            Audio?.Invoke(session, f.Body.AsSpan(8).ToArray(), BinaryPrimitives.ReadInt64BigEndian(f.Body));
                        else if (f.Type == 3 && f.Body.Length == 0) Cancel?.Invoke(session);
                        else if (f.Type != 6 || f.Body.Length != 0) throw new InvalidDataException("Unknown audio message.");
                    }
                }
                finally { session.Dispose(); await heartbeat; Cancel?.Invoke(session); Disconnected?.Invoke(); }
                // A paired connection ended; require an explicit new pairing.
                break;
            }
            catch (OperationCanceledException) when (life.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                if (!life.IsCancellationRequested) Error?.Invoke(ex is AuthenticationException ? "Pairing authentication failed." : "Connection ended. Start a new pairing if necessary.");
                // After an established connection fails, stop the listener rather than reuse its credentials.
                if (!life.IsCancellationRequested) { Disconnected?.Invoke(); break; }
            }
        }
        listener.Stop();
    }
    public void Dispose() { life.Cancel(); listener.Stop(); }
}
sealed class Player : Form
{
    readonly ComboBox addresses = new() { DropDownStyle = ComboBoxStyle.DropDownList, Dock = DockStyle.Fill };
    readonly PictureBox qr = new() { Dock = DockStyle.Fill, SizeMode = PictureBoxSizeMode.Zoom, BackColor = Color.White };
    readonly Label status = new() { Text = "Choose your Wi-Fi address", AutoSize = true, ForeColor = Color.LightSteelBlue };
    readonly Label hint = new() { Text = "Scan from More → Vonkai Connect on your phone.", AutoSize = true };
    readonly Button pair = Button("Start pairing"), copy = Button("Copy code"), stop = Button("Disconnect"), prev = Button("Previous"), play = Button("Play"), pause = Button("Pause"), next = Button("Next");
    readonly NotifyIcon tray = new() { Icon = SystemIcons.Application, Text = "Vonkai Connect", Visible = true };
    readonly ContextMenuStrip menu = new();
    readonly List<ToolStripItem> controls = new();
    Server? server;
    Session? session;
    WaveOutEvent? output;
    WaveFileReader? reader;
    bool exiting;
    static Button Button(string s) => new() { Text = s, AutoSize = true, Padding = new Padding(7, 4, 7, 4), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(43, 51, 59), ForeColor = Color.White };
    static FlowLayoutPanel Row(params Control[] items) { var r = new FlowLayoutPanel { Dock = DockStyle.Fill }; r.Controls.AddRange(items); return r; }
    public Player()
    {
        Text = "Vonkai Connect · 0.1 preview"; Size = new Size(490, 610); MinimumSize = new Size(490, 610); StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(24, 30, 35); ForeColor = Color.Gainsboro; Font = new Font("Segoe UI", 10);
        var grid = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(18), ColumnCount = 1, RowCount = 7 };
        foreach (int h in new[] { 42, 32, 32, 43 }) grid.RowStyles.Add(new RowStyle(SizeType.Absolute, h));
        grid.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute, 43)); grid.RowStyles.Add(new RowStyle(SizeType.Absolute, 30)); Controls.Add(grid);
        grid.Controls.Add(new Label { Text = "Vonkai Connect", Font = new Font("Segoe UI", 21, FontStyle.Bold), AutoSize = true }, 0, 0);
        grid.Controls.Add(hint, 0, 1); grid.Controls.Add(addresses, 0, 2);
        pair.BackColor = Color.FromArgb(35, 108, 81); grid.Controls.Add(Row(pair, copy, stop), 0, 3); grid.Controls.Add(qr, 0, 4); grid.Controls.Add(Row(prev, play, pause, next), 0, 5); grid.Controls.Add(status, 0, 6);
        foreach (var ip in NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback).SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(a => a.Address).Where(Protocol.Private).Distinct()) addresses.Items.Add(ip);
        if (addresses.Items.Count > 0) addresses.SelectedIndex = 0;
        pair.Click += (_, _) => StartPair(); copy.Click += (_, _) => { if (server != null) Clipboard.SetText(server.Code); }; stop.Click += (_, _) => Reset("Disconnected");
        prev.Click += async (_, _) => await Command("previous"); play.Click += async (_, _) => await Command("play"); pause.Click += async (_, _) => await Command("pause"); next.Click += async (_, _) => await Command("next");
        menu.Items.Add("Open Vonkai", null, (_, _) => ShowWindow());
        foreach (var command in new[] { "previous", "play", "pause", "next" }) controls.Add(menu.Items.Add(command, null, async (_, _) => await Command(command)));
        menu.Items.Add("Disconnect", null, (_, _) => Reset("Disconnected")); menu.Items.Add("Exit", null, (_, _) => { exiting = true; Close(); }); tray.ContextMenuStrip = menu; tray.DoubleClick += (_, _) => ShowWindow();
        Resize += (_, _) => { if (WindowState == FormWindowState.Minimized) Hide(); };
        FormClosing += (_, e) => { if (!exiting && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); return; } exiting = true; Reset(""); tray.Dispose(); };
        Buttons();
    }
    void ShowWindow() { Show(); WindowState = FormWindowState.Normal; Activate(); }
    void Ui(Action action) { if (!exiting && !IsDisposed) try { BeginInvoke(action); } catch (InvalidOperationException) { } }
    void Buttons() { pair.Enabled = server == null && addresses.Items.Count > 0; copy.Enabled = server != null && session == null; stop.Enabled = server != null; addresses.Enabled = server == null; foreach (var b in new[] { prev, play, pause, next }) b.Enabled = session != null; foreach (var t in controls) t.Enabled = session != null; }
    void StartPair()
    {
        if (addresses.SelectedItem is not IPAddress ip) { status.Text = "No private IPv4 address. Join Wi-Fi first."; return; }
        try
        {
            var s = new Server(ip); server = s;
            using var generator = new QRCodeGenerator(); using var data = generator.CreateQrCode(s.Code, QRCodeGenerator.ECCLevel.M);
            using var code = new QRCode(data); qr.Image?.Dispose(); qr.Image = code.GetGraphic(7);
            s.Connected += c => Ui(() => { if (server != s) return; session = c; qr.Image?.Dispose(); qr.Image = null; status.Text = "Phone connected. Press Play in Vonkai."; Buttons(); });
            s.Audio += (c, bytes, id) => Ui(() => { if (session == c) StartAudio(c, bytes, id); });
            s.Cancel += c => Ui(() => { if (session == c) CancelAudio(); });
            s.Disconnected += () => Ui(() => { if (server == s) Reset("Phone disconnected. Start pairing again."); });
            s.Error += error => Ui(() => { if (server == s) status.Text = error; });
            status.Text = $"Waiting for phone on {ip}"; Buttons(); _ = s.Run();
        }
        catch (Exception e) { Reset("Could not start pairing: " + e.Message); }
    }
    async Task Command(string command)
    {
        var c = session; if (c == null) return;
        // Stop the old clip locally while the phone processes a seek or pause.
        if (command != "play") CancelAudio();
        try { await c.Send(4, Encoding.UTF8.GetBytes(command)); }
        catch { if (session == c) Reset("Phone disconnected."); }
    }
    void StartAudio(Session c, byte[] wav, long id)
    {
        CancelAudio();
        try
        {
            var r = new WaveFileReader(new MemoryStream(wav, false)); var player = new WaveOutEvent { DesiredLatency = 150 };
            reader = r; output = player; player.Init(r);
            player.PlaybackStopped += (_, e) => Ui(async () =>
            {
                if (output != player || session != c) return;
                CancelAudio();
                if (e.Exception != null) { Reset("Audio output failed."); return; }
                byte[] ack = new byte[8]; BinaryPrimitives.WriteInt64BigEndian(ack, id);
                try { await c.Send(7, ack); status.Text = "Waiting for next speech segment"; }
                catch { if (session == c) Reset("Phone disconnected."); }
            });
            player.Play(); status.Text = "Playing from phone";
        }
        catch { Reset("Unsupported or invalid speech audio. Try a different local voice."); }
    }
    void CancelAudio()
    {
        var o = output; var r = reader; output = null; reader = null;
        if (o != null) { try { o.Stop(); } catch { } o.Dispose(); } r?.Dispose();
    }
    void Reset(string text) { var old = server; server = null; session?.Dispose(); session = null; old?.Dispose(); CancelAudio(); qr.Image?.Dispose(); qr.Image = null; status.Text = text; Buttons(); }
}
static class Program
{
    [STAThread] static void Main(string[] args)
    {
        if (args.Contains("--self-test")) { Environment.ExitCode = Protocol.Test().GetAwaiter().GetResult() ? 0 : 1; return; }
        ApplicationConfiguration.Initialize(); Application.Run(new Player());
    }
}
