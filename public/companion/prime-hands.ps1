# PRIME HANDS - the Windows part of Prime Drive. Started by prime-companion.mjs only while you have allowed a screen session.
# Reads one JSON request per line, answers one JSON line. It has no network access of its own and stores nothing.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
# Without this, PowerShell sees every classic control only as a nameless pane, and password boxes are not recognised.
try { $a = [System.Reflection.Assembly]::Load('UIAutomationClientsideProviders, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35'); [System.Windows.Automation.ClientSettings]::RegisterClientSideProviderAssembly($a.GetName()) } catch { [Console]::Error.WriteLine("UIA providers: $_") }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Hands {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public int mouseData; public uint dwFlags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
  [StructLayout(LayoutKind.Sequential)] struct LASTINPUT { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll", SetLastError=true)] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUT l);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] struct GUI { public int size; public int flags; public IntPtr active, focus, capture, menu, move, caret; public RECT rc; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUI g);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  // Second, independent check: a classic edit box with the "password" style.
  static bool Hidden(IntPtr h) { return h != IntPtr.Zero && Class(h).ToUpperInvariant().Contains("EDIT") && (GetWindowLong(h, -16) & 0x20) != 0; }
  public static bool PasswordAt(int x, int y) { POINT p; p.X = x; p.Y = y; return Hidden(WindowFromPoint(p)); }
  public static bool PasswordFocused() { uint pid; GUI g = new GUI(); g.size = Marshal.SizeOf(typeof(GUI)); return GetGUIThreadInfo(GetWindowThreadProcessId(GetForegroundWindow(), out pid), ref g) && Hidden(g.focus); }
  static void Send(INPUT[] a) { uint n = SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); if (n != a.Length) throw new Exception("Windows refused the input. The window may belong to an administrator program."); }
  static INPUT Mouse(uint f, int data) { INPUT i = new INPUT(); i.type = 0; i.u.mi.dwFlags = f; i.u.mi.mouseData = data; return i; }
  static INPUT Key(ushort vk, ushort scan, uint f) { INPUT i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = f; return i; }
  public static uint LastInput() { LASTINPUT l = new LASTINPUT(); l.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUT)); GetLastInputInfo(ref l); return l.dwTime; }
  public static IntPtr RootAt(int x, int y) { POINT p; p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2); }
  public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  public static string Title(IntPtr h) { StringBuilder s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
  public static string Class(IntPtr h) { StringBuilder s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
  public static void Move(int x, int y) { POINT p; GetCursorPos(out p); int n = 12; for (int i = 1; i <= n; i++) { SetCursorPos(p.X + (x - p.X) * i / n, p.Y + (y - p.Y) * i / n); Thread.Sleep(9); } }
  public static void Click(string button, int count) { uint d = button == "right" ? 8u : button == "middle" ? 32u : 2u; for (int i = 0; i < count; i++) { Send(new INPUT[] { Mouse(d, 0) }); Thread.Sleep(35); Send(new INPUT[] { Mouse(d * 2, 0) }); Thread.Sleep(60); } }
  public static void Drag(int x, int y) { Send(new INPUT[] { Mouse(2, 0) }); try { Thread.Sleep(90); Move(x, y); Thread.Sleep(90); } finally { Send(new INPUT[] { Mouse(4, 0) }); } }
  public static void Scroll(int dx, int dy) { if (dy != 0) Send(new INPUT[] { Mouse(0x800, -dy * 120) }); if (dx != 0) Send(new INPUT[] { Mouse(0x1000, dx * 120) }); }
  public static void Type(string t) { foreach (char c in t) { if (c == '\r') continue; if (c == '\n') { Send(new INPUT[] { Key(13, 0, 0), Key(13, 0, 2) }); } else Send(new INPUT[] { Key(0, c, 4), Key(0, c, 6) }); Thread.Sleep(6); } }
  static uint Ext(ushort k) { return (k >= 33 && k <= 40) || k == 45 || k == 46 || k == 91 ? 1u : 0u; }
  public static void Combo(ushort[] keys) { int down = 0; try { foreach (ushort k in keys) { Send(new INPUT[] { Key(k, 0, Ext(k)) }); down++; Thread.Sleep(12); } } finally { for (int i = down - 1; i >= 0; i--) Send(new INPUT[] { Key(keys[i], 0, 2 | Ext(keys[i])) }); } }
}
'@
[void][Hands]::SetProcessDPIAware()
$frame = $null
function WindowInfo($h) { $p = ''; try { $p = (Get-Process -Id ([Hands]::Pid($h))).ProcessName } catch { }; @{ process = $p; title = [Hands]::Title($h); class = [Hands]::Class($h) } }
function ElementInfo($e) { if (-not $e) { return @{ name = ''; kind = ''; password = $false; known = $false } }; $c = $e.Current; $n = [string]$c.Name; if ($n.Length -gt 200) { $n = $n.Substring(0, 200) }; @{ name = $n; kind = ([string]$c.ControlType.ProgrammaticName).Replace('ControlType.', ''); password = [bool]$c.IsPassword; known = $true } }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $id = $null
  try {
    $q = $line | ConvertFrom-Json; $id = $q.id; $r = @{}
    switch ($q.op) {
      'look' {
        $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $w = [Math]::Min(1280, $b.Width); $h = [int]($b.Height * $w / $b.Width)
        $full = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($full); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size); $g.Dispose()
        $small = New-Object System.Drawing.Bitmap $w, $h; $g = [System.Drawing.Graphics]::FromImage($small); $g.InterpolationMode = 'HighQualityBilinear'; $g.DrawImage($full, 0, 0, $w, $h); $g.Dispose(); $full.Dispose()
        $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }; $ps = New-Object System.Drawing.Imaging.EncoderParameters 1; $ps.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]62)
        $m = New-Object System.IO.MemoryStream; $small.Save($m, $enc, $ps); $small.Dispose(); $p = New-Object Hands+POINT; [void][Hands]::GetCursorPos([ref]$p)
        $r = @{ base64 = [Convert]::ToBase64String($m.ToArray()); width = $b.Width; height = $b.Height; x = $p.X; y = $p.Y; window = (WindowInfo ([Hands]::GetForegroundWindow())) }; $m.Dispose()
      }
      'window' { $r = @{ window = (WindowInfo ([Hands]::GetForegroundWindow())) } }
      'at' { $e = $null; try { $e = [System.Windows.Automation.AutomationElement]::FromPoint((New-Object System.Windows.Point ([double]$q.x), ([double]$q.y))) } catch { }; $r = @{ window = (WindowInfo ([Hands]::RootAt([int]$q.x, [int]$q.y))); element = (ElementInfo $e) }; if ([Hands]::PasswordAt([int]$q.x, [int]$q.y)) { $r.element.password = $true } }
      'focus' { $e = $null; try { $e = [System.Windows.Automation.AutomationElement]::FocusedElement } catch { }; $r = @{ window = (WindowInfo ([Hands]::GetForegroundWindow())); element = (ElementInfo $e) }; if ([Hands]::PasswordFocused()) { $r.element.password = $true } }
      'cursor' { $p = New-Object Hands+POINT; [void][Hands]::GetCursorPos([ref]$p); $r = @{ x = $p.X; y = $p.Y; input = [Hands]::LastInput() } }
      'move' { [Hands]::Move([int]$q.x, [int]$q.y) }
      'click' { [Hands]::Move([int]$q.x, [int]$q.y); Start-Sleep -Milliseconds 40; [Hands]::Click([string]$q.button, [int]$q.count) }
      'drag' { [Hands]::Move([int]$q.x, [int]$q.y); [Hands]::Drag([int]$q.x2, [int]$q.y2) }
      'scroll' { [Hands]::Move([int]$q.x, [int]$q.y); [Hands]::Scroll([int]$q.dx, [int]$q.dy) }
      'type' { [Hands]::Type([string]$q.text) }
      'keys' { [Hands]::Combo([uint16[]]@($q.codes)) }
      default { throw "Unknown request $($q.op)" }
    }
    if ('move', 'click', 'drag', 'scroll', 'type', 'keys' -contains $q.op) { Start-Sleep -Milliseconds 60; $r.input = [Hands]::LastInput() }
    $r.id = $id; $r.ok = $true
  } catch { $r = @{ id = $id; ok = $false; error = [string]$_.Exception.Message } }
  [Console]::Out.WriteLine(($r | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush()
}
