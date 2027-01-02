// Focus-free background control for Windows programs via UI Automation + PrintWindow.
// Lets the user keep working in another app while an AI reads, clicks, or types in a target window.
// Starts lazily on first call and exits after 5 minutes idle. Zero extra packages needed on Windows.
const { spawn } = require('node:child_process'), { powershell } = require('./proc');

const IDLE = 5 * 60000;
const TOOL = {
  name: 'window_bg',
  description: 'Control a Windows program in the background without stealing focus or moving the user\'s mouse. Prefer this over foreground Click/Type so the user can keep using other apps. "list" shows windows; "inspect" lists controls in one window (pass query to filter); "act" invokes a control by id or name (click/set/toggle/select/expand/scroll/read); "capture" screenshots only that window even behind others. Falls back to foreground Windows programs only if a control lacks UIA.',
  inputSchema: {
    type: 'object',
    properties: {
      do: { type: 'string', enum: ['list', 'inspect', 'act', 'capture'] },
      window: { type: 'string', description: 'Window title substring or hwnd from list' },
      query: { type: 'string', description: 'For inspect: filter controls by name or type' },
      id: { type: 'integer', description: 'For act: control #id from last inspect' },
      name: { type: 'string', description: 'For act: control name substring if id omitted' },
      action: { type: 'string', enum: ['click', 'set', 'toggle', 'select', 'expand', 'scroll', 'read'] },
      value: { type: 'string', description: 'For act set: text to put; for scroll: up/down/left/right' },
    },
    required: ['do'],
  },
};

// Resident PowerShell script reading one JSON command per line and replying with one JSON line.
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class PlaitBgWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
"@

$root = [System.Windows.Automation.AutomationElement]::RootElement
$cache = @{}

function Find-Win($spec) {
  if (-not $spec) { throw "Pass window title or hwnd." }
  $s = [string]$spec
  if ($s -match '^\d+$') {
    $el = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr][int64]$s)
    if ($el) { return $el }
  }
  $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  $low = $s.ToLowerInvariant()
  foreach ($w in $wins) {
    try {
      $n = $w.Current.Name
      if ($n -and $n.ToLowerInvariant().Contains($low)) { return $w }
    } catch {}
  }
  throw "Window not found: $s"
}

function List-Wins {
  $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($w in $wins) {
    try {
      $n = $w.Current.Name
      $h = $w.Current.NativeWindowHandle
      $iconic = [PlaitBgWin]::IsIconic([IntPtr]$h)
      if (-not $n -or $h -eq 0 -or ($w.Current.IsOffscreen -and -not $iconic)) { continue }
      if ($n -eq 'Program Manager' -or $n -eq 'Plait') { continue }
      $pid0 = [uint32]0
      [void][PlaitBgWin]::GetWindowThreadProcessId([IntPtr]$h, [ref]$pid0)
      $pn = try { (Get-Process -Id $pid0 -ErrorAction Stop).ProcessName } catch { '' }
      $min = if ($iconic) { ' [minimized]' } else { '' }
      $out.Add("$h | $pn | $n$min")
    } catch {}
  }
  return ($out -join [char]10)
}

function Patterns-Of($el) {
  $p = New-Object System.Collections.Generic.List[string]
  $o = $null
  if ($el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$o)) { $p.Add('click') }
  if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$o)) { $p.Add('set') }
  if ($el.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$o)) { $p.Add('toggle') }
  if ($el.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$o)) { $p.Add('select') }
  if ($el.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$o)) { $p.Add('expand') }
  if ($el.TryGetCurrentPattern([System.Windows.Automation.ScrollPattern]::Pattern, [ref]$o)) { $p.Add('scroll') }
  return ,$p
}

function Inspect-Win($spec, $query) {
  $w = Find-Win $spec
  $wh = $w.Current.NativeWindowHandle
  $cache.Clear()
  $q = if ($query) { ([string]$query).ToLowerInvariant() } else { '' }
  $lines = New-Object System.Collections.Generic.List[string]
  $lines.Add("Window $($wh): $($w.Current.Name)")
  $all = $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Automation]::ControlViewCondition)
  $id = 0; $limit = [Math]::Min($all.Count, 800)
  for ($i = 0; $i -lt $limit -and $lines.Count -lt 85; $i++) {
    $el = $all[$i]
    try {
      if (-not $el.Current.IsEnabled) { continue }
      $ct = $el.Current.ControlType.ProgrammaticName -replace '^ControlType\.', ''
      $nm = ($el.Current.Name -replace '\s+', ' ').Trim()
      if ($nm.Length -gt 70) { $nm = $nm.Substring(0, 69) + '…' }
      $pats = Patterns-Of $el
      $val = ''
      $vp = $null
      if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
        $v = ($vp.Current.Value -replace '\s+', ' ').Trim()
        if ($v.Length -gt 60) { $v = $v.Substring(0, 59) + '…' }
        if ($v) { $val = ' val="' + $v + '"' }
      }
      $keep = ($pats.Count -gt 0) -or ($ct -in @('Edit','Document','Text','DataItem') -and $nm)
      if ($keep -and (-not $q -or $nm.ToLowerInvariant().Contains($q) -or $ct.ToLowerInvariant().Contains($q) -or $val.ToLowerInvariant().Contains($q))) {
        $id++; $cache[$id] = $el
        $ps = if ($pats.Count -gt 0) { ' [' + ($pats -join ',') + ']' } else { '' }
        $lines.Add("#$id $ct ""$nm""$val$ps")
      }
    } catch {}
  }
  if ($id -eq 0) { $lines.Add("(No background UIA controls found; this app may need foreground Click/Type.)") }
  return ($lines -join [char]10)
}

function Act-Win($cmd) {
  $el = $null
  if ($cmd.id -ne $null -and $cache.ContainsKey([int]$cmd.id)) { $el = $cache[[int]$cmd.id] }
  elseif ($cmd.name) {
    [void](Inspect-Win $cmd.window $cmd.name)
    if ($cache.ContainsKey(1)) { $el = $cache[1] }
  }
  if (-not $el) { throw "Control not found. Call inspect first or check id/name." }
  $act = [string]$cmd.action
  $o = $null
  if ($act -eq 'read') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$o)) { return [string]$o.Current.Value }
    if ($el.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$o)) { $t = $o.DocumentRange.GetText(4000); return [string]$t }
    return [string]$el.Current.Name
  }
  if ($act -eq 'set') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$o)) {
      if ($o.Current.IsReadOnly) { throw "Control is read-only." }
      $o.SetValue([string]$cmd.value)
      return "Set ""$($el.Current.Name)"" in background."
    }
    throw "Control does not support background set (ValuePattern); use foreground Windows programs Type."
  }
  if ($act -eq 'click') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$o)) { $o.Invoke(); return "Clicked ""$($el.Current.Name)"" in background." }
    if ($el.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$o)) { $o.Toggle(); return "Toggled ""$($el.Current.Name)"" in background." }
    if ($el.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$o)) { $o.Select(); return "Selected ""$($el.Current.Name)"" in background." }
    if ($el.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$o)) {
      if ($o.Current.ExpandCollapseState -eq [System.Windows.Automation.ExpandCollapseState]::Collapsed) { $o.Expand() } else { $o.Collapse() }
      return "Toggled expand on ""$($el.Current.Name)"" in background."
    }
    throw "Control does not support background click (no UIA Invoke/Toggle/Select); use foreground Windows programs Click."
  }
  if ($act -eq 'toggle') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$o)) { $o.Toggle(); return "Toggled ""$($el.Current.Name)"" -> $($o.Current.ToggleState)." }
    throw "Control does not support TogglePattern."
  }
  if ($act -eq 'select') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$o)) { $o.Select(); return "Selected ""$($el.Current.Name)""." }
    throw "Control does not support SelectionItemPattern."
  }
  if ($act -eq 'expand') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$o)) { $o.Expand(); return "Expanded ""$($el.Current.Name)""." }
    throw "Control does not support ExpandCollapsePattern."
  }
  if ($act -eq 'scroll') {
    if ($el.TryGetCurrentPattern([System.Windows.Automation.ScrollPattern]::Pattern, [ref]$o)) {
      $d = ([string]$cmd.value).ToLowerInvariant()
      $h = [System.Windows.Automation.ScrollAmount]::NoAmount; $v = $h
      if ($d -eq 'up') { $v = [System.Windows.Automation.ScrollAmount]::LargeDecrement }
      elseif ($d -eq 'left') { $h = [System.Windows.Automation.ScrollAmount]::LargeDecrement }
      elseif ($d -eq 'right') { $h = [System.Windows.Automation.ScrollAmount]::LargeIncrement }
      else { $v = [System.Windows.Automation.ScrollAmount]::LargeIncrement }
      $o.Scroll($h, $v)
      return "Scrolled ""$($el.Current.Name)"" $d."
    }
    throw "Control does not support ScrollPattern."
  }
  throw "Unknown action: $act"
}

function Capture-Win($spec) {
  $w = Find-Win $spec
  $h = [IntPtr]$w.Current.NativeWindowHandle
  if ([PlaitBgWin]::IsIconic($h)) { throw "Window is minimized; restore it first to capture." }
  $r = New-Object PlaitBgWin+RECT
  if (-not [PlaitBgWin]::GetWindowRect($h, [ref]$r)) { throw "Could not read window bounds." }
  $W = $r.Right - $r.Left; $H = $r.Bottom - $r.Top
  if ($W -le 0 -or $H -le 0) { throw "Window has empty bounds." }
  $bmp = New-Object System.Drawing.Bitmap($W, $H)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $hdc = $g.GetHdc()
    try { [void][PlaitBgWin]::PrintWindow($h, $hdc, 2) } finally { $g.ReleaseHdc($hdc) }
  } finally { $g.Dispose() }
  $maxW = 1024
  if ($W -gt $maxW) {
    $nH = [int][Math]::Round($H * ($maxW / $W))
    $scaled = New-Object System.Drawing.Bitmap($maxW, $nH)
    $g2 = [System.Drawing.Graphics]::FromImage($scaled)
    $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.DrawImage($bmp, 0, 0, $maxW, $nH)
    $g2.Dispose(); $bmp.Dispose(); $bmp = $scaled
  }
  $ms = New-Object System.IO.MemoryStream
  $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [int64]72)
  $bmp.Save($ms, $enc, $ep)
  $b64 = [Convert]::ToBase64String($ms.ToArray())
  $tw = $bmp.Width; $th = $bmp.Height
  $ms.Dispose(); $bmp.Dispose()
  return @{ text = "Captured ""$($w.Current.Name)"" ($($W)x$($H), shown $($tw)x$($th)) in background."; image = $b64 }
}

[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()
while (($line = [Console]::In.ReadLine()) -ne $null) {
  if (-not $line.Trim()) { continue }
  $id = 0
  try {
    $req = $line | ConvertFrom-Json
    $id = $req._req
    $res = switch ($req.do) {
      'list'    { @{ text = List-Wins } }
      'inspect' { @{ text = Inspect-Win $req.window $req.query } }
      'act'     { @{ text = Act-Win $req } }
      'capture' { Capture-Win $req.window }
      default   { throw "Unknown do: $($req.do)" }
    }
    $out = @{ _req = $id; ok = $true; text = $res.text; image = $res.image } | ConvertTo-Json -Compress
  } catch {
    $out = @{ _req = $id; ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
  }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
`;

function createBackgroundHands() {
  let child = null, ready = null, buf = '', seq = 0, timer = null;
  const wait = new Map();

  function stop() {
    clearTimeout(timer); timer = null;
    if (child) { try { child.kill(); } catch { /* gone */ } child = null; }
    ready = null; buf = '';
    for (const w of wait.values()) w.no(new Error('Background window helper stopped.'));
    wait.clear();
  }

  function start() {
    if (process.platform !== 'win32') return Promise.reject(new Error('Background window control is only available on Windows.'));
    if (ready) return ready;
    ready = new Promise((ok, no) => {
      const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64');
      child = spawn(powershell(), ['-NoProfile', '-NonInteractive', '-MTA', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      let err = ''; child.stdin.on('error', () => {}); // it closed; 'close' below tells it
      child.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-600); });
      child.on('error', e => { stop(); no(e); });
      child.on('close', () => { const msg = err.trim().split('\n').at(-1) || 'Background window helper exited.'; stop(); no(new Error(msg)); });
      child.stdout.setEncoding('utf8').on('data', d => {
        buf += d;
        for (let i; (i = buf.indexOf('\n')) >= 0;) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          let j; try { j = JSON.parse(line); } catch { continue; }
          if (j.ready) { ok(); continue; }
          const w = wait.get(j._req); wait.delete(j._req);
          if (!w) continue;
          j.ok ? w.ok(j) : w.no(new Error(j.error || 'Background window action failed.'));
        }
      });
    });
    return ready;
  }

  async function run(args) {
    clearTimeout(timer);
    await start();
    const id = ++seq;
    const p = new Promise((ok, no) => {
      const t = setTimeout(() => { wait.delete(id); no(new Error('Background window action timed out.')); }, 25000);
      wait.set(id, { ok: r => { clearTimeout(t); ok(r); }, no: e => { clearTimeout(t); no(e); } });
      child.stdin.write(JSON.stringify({ ...args, _req: id }) + '\n');
    });
    try {
      const r = await p;
      const content = [{ type: 'text', text: r.text || 'Done.' }];
      if (r.image) content.push({ type: 'image', data: r.image, mimeType: 'image/jpeg' });
      return { content };
    } finally {
      timer = setTimeout(stop, IDLE); timer.unref?.();
    }
  }

  return { run, close: stop };
}

module.exports = { TOOL, createBackgroundHands };
