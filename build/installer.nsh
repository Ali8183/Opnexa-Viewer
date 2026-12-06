; İsteğe bağlı Windows "Birlikte Aç" kaydı (kurulumda varsayılan olarak seçili değildir)
!ifndef BUILD_UNINSTALLER
  !include "nsDialogs.nsh"

  Var RegisterOpenWith
  Var OpenWithCheckbox

  !macro customPageAfterChangeDir
    Page custom fnc_OpenWithPageCreate fnc_OpenWithPageLeave
  !macroend

  Function fnc_OpenWithPageCreate
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}

    ${NSD_CreateCheckbox} 0 12u 100% 20u "Windows 'Birlikte Ac' menüsüne ekle (istege bagli)"
    Pop $OpenWithCheckbox
    ; Varsayılan olarak işaretli değil; kullanıcının varsayılan uygulamalarını değiştirmez
    ${If} $RegisterOpenWith == ${BST_CHECKED}
      ${NSD_Check} $OpenWithCheckbox
    ${EndIf}

    ${NSD_CreateLabel} 0 36u 100% 36u "Bu secenek yalnizca sag tik -> Birlikte Ac listesine Opnexa Viewer uygulamasini ekler. Mevcut dosya iliskilendirmelerinizi degistirmez."
    Pop $1

    nsDialogs::Show
  FunctionEnd

  Function fnc_OpenWithPageLeave
    ${NSD_GetState} $OpenWithCheckbox $RegisterOpenWith
  FunctionEnd
!endif

!macro customInstall
  ${If} $RegisterOpenWith == ${BST_CHECKED}
    WriteRegStr HKCU "Software\Classes\Applications\OpnexaViewer.exe\shell\open\command" "" '"$INSTDIR\OpnexaViewer.exe" "%1"'
    WriteRegStr HKCU "Software\Classes\Applications\OpnexaViewer.exe" "FriendlyAppName" "Opnexa Viewer"
  ${EndIf}
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\Applications\OpnexaViewer.exe"
!macroend
