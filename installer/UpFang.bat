@echo off
setlocal

:: Generic installer with Chocolatey. Change the variables to reuse it for another bot.

:: Dependencies (they must exist in Chocolatey).
set dependencias=python nodejs ffmpeg-full git ImageMagick -y --allow-downgrade --ignore-dependencies --force-dependencies
:: Installation folder.
set botpath=%USERPROFILE%\fang
:: Repository.
set repo=https://github.com/ashessalty/Fang.git
:: Bot name shown in the status messages.
set botname=Fang

echo ######### Checking...
choco -v >nul 2>&1
if %errorlevel% neq 0 (
    echo ######### Installing required resources. This will take a while, relax :)

    powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ((New-Object System.Net.WebClient).DownloadString('https://chocolatey.org/install.ps1'))"

    if %errorlevel% neq 0 (
        echo ######### Chocolatey installation failed. Check your Internet or contact support.
        pause
        exit /b
    )
)

IF NOT EXIST "%botpath%" (
    echo ######### Installing %botname%. This will take even longer, relax :)
    choco install %dependencias% >nul 2>&1

    if %errorlevel% neq 0 (
        echo ######### Dependency installation failed. Contact support.
        pause
        exit /b
    )

    git clone %repo% "%botpath%" >nul 2>&1
    if %errorlevel% neq 0 (
        echo ######### Clone failed. Check your Internet.
        pause
        exit /b
    )

    cd "%botpath%"
    npm install >nul 2>&1
)

echo ######### Checking for updates...

choco install %dependencias% >nul 2>&1
if %errorlevel% neq 0 (
    echo ######### Could not update dependencies. Continuing anyway...
)

cd "%botpath%" || (
    echo ######### Error: the %botname% directory does not exist.
    pause
    exit /b
)

git pull %repo% > git_output.txt 2>&1
if %errorlevel% neq 0 (
    echo ######### Could not update the repository.
    pause
    exit /b
)

findstr "Already up to date" git_output.txt >nul
if %errorlevel% equ 0 (
    echo ######### %botname% is already up to date.
) else (
    echo ######### %botname% updated.
    npm install --force >nul 2>&1 || (
        echo ######### npm error. Continuing anyway...
    )
)

npm start || (
    echo ######### Could not start %botname%. Contact support.
)

if exist git_output.txt del git_output.txt

pause
exit /b
