!include x64.nsh
!include FileFunc.nsh

OutFile "Fang.exe"
Icon "Fang.ico" # the icon must be next to this script when compiling
RequestExecutionLevel highest
Name "Fang Installer"

Section "MainSection" SEC01

    SetOutPath $TEMP
    File /oname=$TEMP\UpFang.bat "UpFang.bat" # the script must be next to this .nsi when compiling

    ${If} ${RunningX64}
        ExecWait '"$WINDIR\SysNative\cmd.exe" /c "$TEMP\UpFang.bat"' # native 64-bit variables
    ${Else}
        ExecWait '"$WINDIR\System32\cmd.exe" /c "$TEMP\UpFang.bat"'
    ${EndIf}

    Delete "$TEMP\UpFang.bat"

    Quit
SectionEnd
