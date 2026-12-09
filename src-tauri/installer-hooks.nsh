VIAddVersionKey "CompanyName" "Glenn332"

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R9 SHCTX "${MANUPRODUCTKEY}" ""
  ${If} $R9 == ""
    ReadRegStr $R9 SHCTX "Software\RIRA\${PRODUCTNAME}" ""
    ${If} $R9 != ""
    ${AndIf} $INSTDIR == "$LOCALAPPDATA\${PRODUCTNAME}"
    ${AndIf} ${FileExists} "$R9\${MAINBINARYNAME}.exe"
      StrCpy $INSTDIR $R9
      SetOutPath $INSTDIR
    ${EndIf}
  ${EndIf}
  DeleteRegKey SHCTX "Software\RIRA\${PRODUCTNAME}"
  DeleteRegKey /ifempty SHCTX "Software\RIRA"
!macroend

; eawstarfighter:// invite links open the installed app (src/invite.rs reads them)
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\eawstarfighter" "" "URL:EaW Starfighter Playtest"
  WriteRegStr HKCU "Software\Classes\eawstarfighter" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\eawstarfighter\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr HKCU "Software\Classes\eawstarfighter\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegKey HKCU "Software\Classes\eawstarfighter"
  ${EndIf}
!macroend
