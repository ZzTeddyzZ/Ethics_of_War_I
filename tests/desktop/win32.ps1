# Windows helper for the packaged-app smoke test (tests/desktop/smoke.mjs).
#
# Each -Action prints one compact JSON object on stdout and throws on failure.
# Runs only on Windows. It performs real operations: silent NSIS install and
# uninstall, registry and Start Menu inspection, process launch, Win32 window
# maximize / restore / resize / close, and desktop screenshots.

param(
  [Parameter(Mandatory = $true)][string]$Action,
  [string]$Path = '',
  [int]$ProcessId = 0,
  [string]$Op = '',
  [int]$OtherPid = 0,
  [int]$Width = 0,
  [int]$Height = 0,
  [string]$OutFile = '',
  [string]$ProductName = 'Ethics of War I',
  [string]$Identifier = 'com.confluencefoundry.ethicsofwar1',
  [string]$DebugPort = '9222'
)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class EowWin32 {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  // Process.MainWindowHandle returned a 16x16 window of the game process after the focus steps
  // (run 51693782968), so the game's main window is chosen here: the largest visible, titled
  // top-level window owned by the process.
  public static IntPtr FindMainWindow(uint pid) {
    IntPtr best = IntPtr.Zero;
    long bestArea = 0;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner != pid || !IsWindowVisible(h) || GetWindowTextLength(h) == 0) return true;
      RECT r;
      GetWindowRect(h, out r);
      long area = (long)(r.Right - r.Left) * (long)(r.Bottom - r.Top);
      if (area > bestArea) { bestArea = area; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
'@

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

function Emit($value) {
  $value | ConvertTo-Json -Compress -Depth 6
}

# Registry values for Windows Installer metadata can carry quotes and stray separators
# (for example `.\"C:\...\"`). Keep only the drive-rooted path, without trailing separators.
function ConvertTo-CleanPath([string]$raw) {
  if (-not $raw) { return '' }
  $match = [regex]::Match($raw, '[A-Za-z]:\\[^"]*')
  if (-not $match.Success) { return '' }
  return $match.Value.TrimEnd('\')
}

function Get-ProductEntries {
  $keys = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  Get-ItemProperty -Path $keys -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -eq $ProductName } |
    ForEach-Object {
      $uninstallPath = ConvertTo-CleanPath $_.UninstallString
      $installDir = ConvertTo-CleanPath $_.InstallLocation
      if (-not $installDir -and $uninstallPath) { $installDir = Split-Path -Parent $uninstallPath }
      [pscustomobject]@{
        KeyName = $_.PSChildName
        DisplayName = $_.DisplayName
        DisplayVersion = $_.DisplayVersion
        InstallDir = $installDir
        UninstallPath = $uninstallPath
        RawInstallLocation = $_.InstallLocation
        RawUninstallString = $_.UninstallString
        Publisher = $_.Publisher
      }
    }
}

function Get-StartMenuShortcuts {
  $roots = @(
    (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),
    (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs')
  )
  $shell = New-Object -ComObject WScript.Shell
  foreach ($root in $roots) {
    if (-not (Test-Path $root)) { continue }
    Get-ChildItem -Path $root -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.BaseName -like "*$ProductName*" } |
      ForEach-Object {
        $link = $shell.CreateShortcut($_.FullName)
        [pscustomobject]@{ Path = $_.FullName; Target = $link.TargetPath; Arguments = $link.Arguments }
      }
  }
}

function Get-AppProcesses {
  $entries = @(Get-ProductEntries)
  $installDirs = @($entries | ForEach-Object { $_.InstallDir } | Where-Object { $_ })
  Get-CimInstance Win32_Process | Where-Object {
    $exe = $_.ExecutablePath
    $inInstallDir = $false
    if ($exe) {
      foreach ($dir in $installDirs) {
        if ($exe.StartsWith($dir, [StringComparison]::OrdinalIgnoreCase)) { $inInstallDir = $true }
      }
    }
    # WebView2 helper processes use a data folder named after the identifier.
    $inDataDir = [bool]($_.CommandLine -and $_.CommandLine.Contains($Identifier))
    $inInstallDir -or $inDataDir
  } | ForEach-Object {
    [pscustomobject]@{ ProcessId = $_.ProcessId; Name = $_.Name; ExecutablePath = $_.ExecutablePath }
  }
}

function Get-ForegroundPid {
  $handle = [EowWin32]::GetForegroundWindow()
  if ($handle -eq [IntPtr]::Zero) { return 0 }
  [uint32]$owner = 0
  [void][EowWin32]::GetWindowThreadProcessId($handle, [ref]$owner)
  return [int]$owner
}

function Get-WindowInfo([int]$TargetPid) {
  $proc = Get-Process -Id $TargetPid
  $handle = [EowWin32]::FindMainWindow([uint32]$TargetPid)
  if ($handle -eq [IntPtr]::Zero) { throw "process $TargetPid has no main window yet" }
  $rect = New-Object EowWin32+RECT
  [void][EowWin32]::GetWindowRect($handle, [ref]$rect)
  [pscustomobject]@{
    Handle = [int64]$handle
    Title = $proc.MainWindowTitle
    Left = $rect.Left
    Top = $rect.Top
    Width = $rect.Right - $rect.Left
    Height = $rect.Bottom - $rect.Top
    Maximized = [EowWin32]::IsZoomed($handle)
  }
}

function Wait-ForMainWindow([int]$TargetPid, [int]$TimeoutSeconds = 60) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try { return Get-WindowInfo $TargetPid } catch { Start-Sleep -Milliseconds 500 }
  }
  throw "timed out waiting for a main window for process $TargetPid"
}

switch ($Action) {
  'version' {
    Emit @{ entries = @(Get-ProductEntries) }
  }

  'install' {
    if (-not (Test-Path $Path)) { throw "installer not found: $Path" }
    $proc = Start-Process -FilePath $Path -ArgumentList '/S' -PassThru -Wait
    Emit @{ exitCode = $proc.ExitCode }
  }

  'uninstall' {
    $entry = Get-ProductEntries | Select-Object -First 1
    if (-not $entry) { throw "no installed $ProductName entry to uninstall" }
    if (-not $entry.UninstallPath -or -not (Test-Path $entry.UninstallPath)) { throw "uninstaller not found: $($entry.RawUninstallString)" }
    $proc = Start-Process -FilePath $entry.UninstallPath -ArgumentList '/S' -PassThru -Wait
    Emit @{ exitCode = $proc.ExitCode; uninstaller = $entry.UninstallPath }
  }

  'startmenu' {
    Emit @{ shortcuts = @(Get-StartMenuShortcuts) }
  }

  'diagnose' {
    # Read-only evidence for a failed DevTools attach: which processes exist, whether the
    # WebView2 helpers received the remote-debugging flag, and what is listening on the port.
    $appProcs = @(Get-CimInstance Win32_Process | Where-Object {
      ($_.ExecutablePath -and $_.ExecutablePath -like '*Ethics of War I*') -or
      ($_.CommandLine -and $_.CommandLine.Contains($Identifier))
    } | ForEach-Object {
      $cmd = [string]$_.CommandLine
      [pscustomobject]@{
        ProcessId = $_.ProcessId
        Name = $_.Name
        HasRemoteDebugFlag = $cmd.Contains('remote-debugging-port')
        CommandLineStart = $cmd.Substring(0, [Math]::Min(160, $cmd.Length))
      }
    })
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort ([int]$DebugPort) -ErrorAction SilentlyContinue |
      ForEach-Object { [pscustomobject]@{ LocalAddress = $_.LocalAddress; OwningProcess = $_.OwningProcess } })
    Emit @{ processes = $appProcs; listeners = $listeners; debugPortListening = ($listeners.Count -gt 0) }
  }

  'processes' {
    Emit @{ processes = @(Get-AppProcesses) }
  }

  'launch' {
    if (-not (Test-Path $Path)) { throw "executable not found: $Path" }
    # The DevTools endpoint comes from the test-only build's window arguments
    # (tests/desktop/make-test-config.mjs), not from the environment.
    $proc = Start-Process -FilePath $Path -PassThru
    Emit @{ pid = $proc.Id }
  }

  'launch-from-start-menu' {
    # Launches the Start Menu shortcut exactly as a user would (ShellExecute on the .lnk).
    # The environment is inherited from Explorer, so no DevTools flags are set here.
    $shortcut = Get-StartMenuShortcuts | Select-Object -First 1
    if (-not $shortcut) { throw "no Start Menu shortcut for $ProductName" }
    Start-Process -FilePath $shortcut.Path
    $deadline = (Get-Date).AddSeconds(60)
    $found = $null
    while (-not $found -and (Get-Date) -lt $deadline) {
      Start-Sleep -Milliseconds 500
      $found = Get-AppProcesses | Where-Object { $_.ExecutablePath -and $_.ExecutablePath -eq $shortcut.Target } | Select-Object -First 1
    }
    if (-not $found) { throw "Start Menu shortcut did not launch $($shortcut.Target)" }
    $window = Wait-ForMainWindow $found.ProcessId
    Emit @{ pid = $found.ProcessId; shortcut = $shortcut.Path; target = $shortcut.Target; title = $window.Title }
  }

  'window' {
    $info = Wait-ForMainWindow $ProcessId
    $handle = [IntPtr]$info.Handle
    switch ($Op) {
      'state' { }
      'maximize' { [void][EowWin32]::ShowWindow($handle, 3); Start-Sleep -Milliseconds 800 }
      'restore' { [void][EowWin32]::ShowWindow($handle, 9); Start-Sleep -Milliseconds 800 }
      'size' {
        # SWP_NOMOVE (0x0002) | SWP_NOZORDER (0x0004)
        [void][EowWin32]::SetWindowPos($handle, [IntPtr]::Zero, 0, 0, $Width, $Height, 0x0006)
        Start-Sleep -Milliseconds 800
      }
      'close' {
        # Ask the window to close, as the title-bar close button does (WM_CLOSE to the main window).
        $handle = [EowWin32]::FindMainWindow([uint32]$ProcessId)
        if ($handle -eq [IntPtr]::Zero) { throw "no main window to close for process $ProcessId" }
        [void][EowWin32]::PostMessage($handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
      }
      default { throw "unknown window op: $Op" }
    }
    if ($Op -ne 'close') {
      $info = Get-WindowInfo $ProcessId
      $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $info | Add-Member -NotePropertyName ScreenWidth -NotePropertyValue $screen.Width -Force
      $info | Add-Member -NotePropertyName ScreenHeight -NotePropertyValue $screen.Height -Force
    }
    Emit $info
  }

  'screenshot' {
    $info = Wait-ForMainWindow $ProcessId
    $bitmap = New-Object System.Drawing.Bitmap $info.Width, $info.Height
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.CopyFromScreen($info.Left, $info.Top, 0, 0, $bitmap.Size)
    $bitmap.Save($OutFile, [System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose(); $bitmap.Dispose()
    Emit @{ file = $OutFile; width = $info.Width; height = $info.Height }
  }

  'focus-away' {
    # Deactivates the game window. A second top-level window must exist for activation to move
    # to. A plain powershell.exe process is used, because its PID is the window's owner (a Store
    # app launcher such as notepad.exe may exit and leave a window owned by another PID). After
    # the game window is minimised, the system activates the topmost remaining window.
    # Verified: the foreground window must change. AppActivate is not used; on a non-interactive
    # session Windows' foreground lock prevents it from moving focus.
    $helper = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile', '-NoLogo', '-Command', 'Start-Sleep -Seconds 300' -PassThru
    $helperDeadline = (Get-Date).AddSeconds(15)
    while ($helper.MainWindowHandle -eq [IntPtr]::Zero -and (Get-Date) -lt $helperDeadline) {
      Start-Sleep -Milliseconds 300
      $helper.Refresh()
    }
    Start-Sleep -Seconds 1
    $info = Wait-ForMainWindow $ProcessId
    $handle = [IntPtr]$info.Handle
    [void][EowWin32]::ShowWindow($handle, 6)  # SW_MINIMIZE
    $deadline = (Get-Date).AddSeconds(8)
    $foreground = Get-ForegroundPid
    while ($foreground -eq $ProcessId -and (Get-Date) -lt $deadline) {
      Start-Sleep -Milliseconds 300
      $foreground = Get-ForegroundPid
    }
    Emit @{
      method = 'minimize'
      helperPid = $helper.Id
      helperHasWindow = ($helper.MainWindowHandle -ne [IntPtr]::Zero)
      foregroundAfter = $foreground
      focusMoved = ($foreground -ne $ProcessId)
    }
  }

  'focus-back' {
    # Restores the game window, closes the helper window, and makes the game the foreground window.
    # Two routes, each verified: (1) attach this thread to the foreground thread and bring the game
    # forward; (2) click the game's title bar. The title bar is non-client area, so the click never
    # reaches the game. Plain SetForegroundWindow is blocked by the foreground lock on this session.
    $info = Wait-ForMainWindow $ProcessId
    $handle = [IntPtr]$info.Handle
    [void][EowWin32]::ShowWindow($handle, 9)  # SW_RESTORE
    if ($OtherPid -gt 0) { Stop-Process -Id $OtherPid -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 800

    $foreground = Get-ForegroundPid
    if ($foreground -ne $ProcessId) {
      $fg = [EowWin32]::GetForegroundWindow()
      [uint32]$ignored = 0
      $fgThread = [EowWin32]::GetWindowThreadProcessId($fg, [ref]$ignored)
      $me = [EowWin32]::GetCurrentThreadId()
      if ($fgThread -ne $me) { [void][EowWin32]::AttachThreadInput($me, $fgThread, $true) }
      [void][EowWin32]::BringWindowToTop($handle)
      [void][EowWin32]::SetForegroundWindow($handle)
      if ($fgThread -ne $me) { [void][EowWin32]::AttachThreadInput($me, $fgThread, $false) }
      Start-Sleep -Milliseconds 800
      $foreground = Get-ForegroundPid
    }
    $clicked = $false
    if ($foreground -ne $ProcessId) {
      $rect = New-Object EowWin32+RECT
      [void][EowWin32]::GetWindowRect($handle, [ref]$rect)
      $x = [int](($rect.Left + $rect.Right) / 2)
      $y = [int]($rect.Top + 12)
      [void][EowWin32]::SetCursorPos($x, $y)
      Start-Sleep -Milliseconds 200
      [EowWin32]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)  # LEFTDOWN
      Start-Sleep -Milliseconds 80
      [EowWin32]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)  # LEFTUP
      $clicked = $true
      Start-Sleep -Milliseconds 800
      $foreground = Get-ForegroundPid
    }
    Emit @{ activated = $ProcessId; titleBarClick = $clicked; foregroundAfter = $foreground; focusReturned = ($foreground -eq $ProcessId) }
  }

  'kill' {
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
    Emit @{ killed = $ProcessId }
  }

  default { throw "unknown action: $Action" }
}
