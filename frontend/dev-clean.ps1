Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
Set-Location G:\pims\frontend
Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
npm run dev
