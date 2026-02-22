param(
  [string]$AppUrl = "http://localhost:3000",
  [string]$FhirUrl = "http://localhost:8080/fhir"
)

Write-Host "1) Saving app-level EMR settings..."
$settingsBody = @{
  fhirBaseUrl = $FhirUrl
  autoExport = $false
} | ConvertTo-Json

Invoke-RestMethod `
  -Method POST `
  -Uri "$AppUrl/api/emr/settings" `
  -ContentType "application/json" `
  -Body $settingsBody | ConvertTo-Json -Depth 10

Write-Host ""
Write-Host "2) Testing FHIR metadata connection..."
Invoke-RestMethod `
  -Method GET `
  -Uri "$AppUrl/api/emr/test" | ConvertTo-Json -Depth 10

Write-Host ""
Write-Host "3) Exporting sample Bundle..."
$exportBody = Get-Content -Raw -Path "$PSScriptRoot\sample-export-payload.json"

Invoke-RestMethod `
  -Method POST `
  -Uri "$AppUrl/api/emr/export" `
  -ContentType "application/json" `
  -Body $exportBody | ConvertTo-Json -Depth 10

Write-Host ""
Write-Host "Done. You can inspect resources at: $FhirUrl"
