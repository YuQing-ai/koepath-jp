using System.Diagnostics;
using System.Net.Http;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace KoePathDesktop;

static class Program
{
    [STAThread]
    static void Main()
    {
        using var mutex = new Mutex(true, "KoePath_JP_SingleInstance_Mutex", out bool isNew);
        if (!isNew)
        {
            MessageBox.Show(
                "KoePath 声道已经在运行中，请检查任务栏或右下角系统托盘图标。",
                "KoePath 声道",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information
            );
            return;
        }

        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }
}

sealed class MainForm : Form
{
    private readonly string _projectRoot;
    private readonly int _port = 3210;
    private readonly string _baseUrl;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(2) };
    private readonly WebView2 _webView = new() { Dock = DockStyle.Fill };
    private readonly NotifyIcon _tray = new();
    private readonly System.Windows.Forms.Timer _reminderTimer = new() { Interval = 25_000 };
    private readonly Label _splashLabel;

    private Process? _serverProc;
    private bool _weStartedServer;
    private bool _forceExit;
    private bool _shownTrayTip;
    private string _lastRemindedKey = "";

    public MainForm()
    {
        _projectRoot = FindProjectRoot();
        _baseUrl = $"http://127.0.0.1:{_port}";

        Text = "KoePath 声道 · 日语口语 10 个月蜕变工作室";
        Width = 1380;
        Height = 880;
        MinimumSize = new Size(920, 620);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(15, 41, 66);

        var icoPath = Path.Combine(_projectRoot, "desktop", "assets", "icon.ico");
        if (File.Exists(icoPath))
        {
            Icon = new Icon(icoPath);
            _tray.Icon = new Icon(icoPath);
        }
        else
        {
            _tray.Icon = SystemIcons.Application;
        }

        _splashLabel = new Label
        {
            Dock = DockStyle.Fill,
            Text = "KoePath 声道\n\n正在启动本地教材引擎并索引 4,944 个 MP3…",
            ForeColor = Color.FromArgb(246, 243, 236),
            BackColor = Color.FromArgb(15, 41, 66),
            Font = new Font("Microsoft YaHei UI", 14f, FontStyle.Bold),
            TextAlign = ContentAlignment.MiddleCenter
        };
        Controls.Add(_splashLabel);
        Controls.Add(_webView);
        _splashLabel.BringToFront();

        SetupTray();

        _reminderTimer.Tick += async (_, _) => await CheckDailyReminderAsync();
        Load += async (_, _) => await BootAsync();
        FormClosing += OnClosingToTray;
    }

    private static string FindProjectRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (int i = 0; i < 6 && dir != null; i++)
        {
            if (File.Exists(Path.Combine(dir.FullName, "server", "index.js")))
                return dir.FullName;
            dir = dir.Parent;
        }
        return Directory.GetCurrentDirectory();
    }

    private void SetupTray()
    {
        _tray.Text = "KoePath 声道 · 日语口语 42 周（双击打开）";
        _tray.Visible = true;
        _tray.DoubleClick += (_, _) => RestoreWindow();

        var menu = new ContextMenuStrip();
        menu.Items.Add("打开 KoePath 工作室", null, (_, _) => RestoreWindow());
        menu.Items.Add("今日 60 分钟任务", null, (_, _) => NavigateTab("dashboard"));
        menu.Items.Add("精听跟读工作台", null, (_, _) => NavigateTab("studio"));
        menu.Items.Add("手机扫码互联 / 离线包", null, (_, _) => NavigateTab("settings"));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("测试 21:00 弹窗提醒", null, (_, _) => ShowReminderBalloon(
            "KoePath 声道 · 日语口语打卡提醒",
            "今日 60 分钟口语蜕变时间到！加班太累也可一键切换 30 分钟保底版。"
        ));
        menu.Items.Add("打开 D:\\07.日语口语", null, (_, _) =>
        {
            if (Directory.Exists(@"D:\07.日语口语"))
                Process.Start(new ProcessStartInfo("explorer.exe", @"D:\07.日语口语") { UseShellExecute = true });
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("完全退出（同时停止手机端服务）", null, (_, _) =>
        {
            _forceExit = true;
            Close();
        });

        _tray.ContextMenuStrip = menu;
        _tray.BalloonTipClicked += (_, _) => RestoreWindow();
    }

    private void RestoreWindow()
    {
        Show();
        WindowState = FormWindowState.Normal;
        Activate();
    }

    private void NavigateTab(string tab)
    {
        RestoreWindow();
        if (_webView.CoreWebView2 != null)
        {
            _webView.CoreWebView2.Navigate($"{_baseUrl}/?tab={tab}");
        }
    }

    private void ShowReminderBalloon(string title, string body)
    {
        _tray.BalloonTipTitle = title;
        _tray.BalloonTipText = body;
        _tray.BalloonTipIcon = ToolTipIcon.Info;
        _tray.ShowBalloonTip(8000);
    }

    private async Task<bool> IsServerHealthyAsync()
    {
        try
        {
            using var resp = await _http.GetAsync($"{_baseUrl}/api/health");
            return resp.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private async Task EnsureServerStartedAsync()
    {
        if (await IsServerHealthyAsync()) return;

        var serverJs = Path.Combine(_projectRoot, "server", "index.js");
        if (!File.Exists(serverJs))
        {
            throw new FileNotFoundException($"未找到服务端脚本：{serverJs}");
        }

        var psi = new ProcessStartInfo
        {
            FileName = "node",
            Arguments = $"--no-warnings=ExperimentalWarning \"{serverJs}\"",
            WorkingDirectory = _projectRoot,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        psi.Environment["KOEPATH_PORT"] = _port.ToString();

        _serverProc = Process.Start(psi) ?? throw new InvalidOperationException("无法启动 Node.js 服务端进程。");
        _weStartedServer = true;

        // Drain stdout/stderr asynchronously to prevent pipe buffer blocking
        _serverProc.BeginOutputReadLine();
        _serverProc.BeginErrorReadLine();

        for (int i = 0; i < 60; i++)
        {
            if (_serverProc.HasExited)
                throw new InvalidOperationException($"Node 服务端异常退出（退出码 {_serverProc.ExitCode}）。");
            if (await IsServerHealthyAsync())
                return;
            await Task.Delay(250);
        }
        throw new TimeoutException("等待本地服务端启动超时（15 秒）。");
    }

    private async Task BootAsync()
    {
        try
        {
            await EnsureServerStartedAsync();

            var userDataDir = Path.Combine(_projectRoot, "data", "webview2");
            Directory.CreateDirectory(userDataDir);
            var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            await _webView.EnsureCoreWebView2Async(env);

            var s = _webView.CoreWebView2.Settings;
            s.AreDefaultContextMenusEnabled = true;
            s.AreDevToolsEnabled = true;
            s.IsStatusBarEnabled = false;
            s.IsZoomControlEnabled = true;

            // Auto-allow microphone & notifications for our local trusted study studio
            _webView.CoreWebView2.PermissionRequested += (_, args) =>
            {
                if (args.Uri.StartsWith(_baseUrl, StringComparison.OrdinalIgnoreCase) &&
                    (args.PermissionKind == CoreWebView2PermissionKind.Microphone ||
                     args.PermissionKind == CoreWebView2PermissionKind.Notifications ||
                     args.PermissionKind == CoreWebView2PermissionKind.ClipboardRead))
                {
                    args.State = CoreWebView2PermissionState.Allow;
                }
            };

            // Open external links (Google Drive PDF, raw PDF tab) in system browser
            _webView.CoreWebView2.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                try
                {
                    Process.Start(new ProcessStartInfo(args.Uri) { UseShellExecute = true });
                }
                catch { }
            };

            _webView.CoreWebView2.NavigationCompleted += (_, _) =>
            {
                _splashLabel.Visible = false;
            };

            _webView.CoreWebView2.Navigate(_baseUrl);
            _reminderTimer.Start();
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"启动失败：{ex.Message}\n\n请确认已安装 Node.js 22 及 Edge WebView2 运行时。",
                "KoePath 声道",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            _forceExit = true;
            Close();
        }
    }

    private async Task CheckDailyReminderAsync()
    {
        try
        {
            var json = await _http.GetStringAsync($"{_baseUrl}/api/health");
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (!root.TryGetProperty("reminderEnabled", out var en) || !en.GetBoolean()) return;

            var now = DateTime.Now;
            bool isSun = now.DayOfWeek == DayOfWeek.Sunday;
            string? target = isSun && root.TryGetProperty("sundayReminderTime", out var st)
                ? st.GetString()
                : root.TryGetProperty("reminderTime", out var rt) ? rt.GetString() : "21:00";

            if (string.IsNullOrWhiteSpace(target)) return;
            string current = now.ToString("HH:mm");
            string key = $"{now:yyyy-MM-dd}_{target}";
            if (current == target && _lastRemindedKey != key)
            {
                _lastRemindedKey = key;
                ShowReminderBalloon(
                    "KoePath 声道 · 日语口语打卡提醒",
                    isSun
                        ? "周日 45 分钟复盘时间到：20m 串刷本周 Shadowing + 25m AI 模拟对话！（点击打开）"
                        : "今日 60 分钟口语蜕变时间到！加班太累也可一键切换 30 分钟保底版。（点击打开）"
                );
            }
        }
        catch
        {
            // ignore transient check failure
        }
    }

    private void OnClosingToTray(object? sender, FormClosingEventArgs e)
    {
        if (!_forceExit && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            if (!_shownTrayTip)
            {
                _shownTrayTip = true;
                ShowReminderBalloon(
                    "KoePath 已最小化到系统托盘",
                    "本地服务端仍在后台运行（手机可继续访问，每晚定时弹窗提醒）。右键托盘图标可完全退出。"
                );
            }
            return;
        }

        _reminderTimer.Stop();
        _tray.Visible = false;
        _tray.Dispose();
        if (_weStartedServer && _serverProc != null && !_serverProc.HasExited)
        {
            try { _serverProc.Kill(entireProcessTree: true); } catch { }
        }
    }
}
