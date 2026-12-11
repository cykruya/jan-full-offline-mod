; Installs the Visual C++ runtime Jan and the llama.cpp engine link against,
; and the WebView2 runtime its window renders with, from the copies
; `yarn download:bin` puts in resources. Nothing is downloaded at install time.
!define VCREDIST "${__FILEDIR__}\resources\vc_redist.x64.exe"
!define WEBVIEW2 "${__FILEDIR__}\resources\MicrosoftEdgeWebView2RuntimeInstaller.exe"

!macro NSIS_HOOK_PREINSTALL
  ; Visual Studio 2015-2022 runtime, 14.0 or later.
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Version"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Version"
  ${EndIf}
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\Classes\Installer\Dependencies\Microsoft.VS.VC_RuntimeMinimumVSU_amd64,v14" "Version"
  ${EndIf}

  ${If} $0 == ""
    DetailPrint "Installing Visual C++ Redistributable..."
    File "/oname=$TEMP\vc_redist.x64.exe" "${VCREDIST}"
    ExecWait '"$TEMP\vc_redist.x64.exe" /quiet /norestart' $2
    Delete "$TEMP\vc_redist.x64.exe"
    ; 1638: a newer version is already installed. 3010: installed, restart pending.
    ${If} $2 != 0
    ${AndIf} $2 != 1638
    ${AndIf} $2 != 3010
      MessageBox MB_ICONEXCLAMATION|MB_YESNO "Visual C++ Redistributable installation failed. Continue anyway?" IDYES vcredist_done
      Abort "Installation cancelled due to Visual C++ Redistributable failure"
      vcredist_done:
    ${EndIf}
  ${Else}
    DetailPrint "Visual C++ Redistributable already installed (version: $0)"
  ${EndIf}

  ; WebView2 96, unless any version is installed: the bundler's own WebView2
  ; step is off (webviewInstallMode skip), as it can only ship the latest.
  ; The same registry check as that step.
  ${If} ${RunningX64}
    ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${Else}
    ReadRegStr $0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $0 == ""
    ReadRegStr $0 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}

  ${If} $0 == ""
    DetailPrint "Installing the WebView2 runtime..."
    File "/oname=$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe" "${WEBVIEW2}"
    ExecWait '"$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe" /silent /install' $2
    Delete "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
    ${If} $2 != 0
      MessageBox MB_ICONSTOP "The WebView2 runtime could not be installed (error $2). Jan cannot run without it."
      Abort "Installation cancelled due to WebView2 runtime failure"
    ${EndIf}
  ${Else}
    DetailPrint "WebView2 runtime already installed (version: $0)"
  ${EndIf}
!macroend
