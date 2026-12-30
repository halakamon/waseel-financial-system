param(
  [decimal]$Amount = 1000000,
  [string]$Api = "http://localhost:3000/api/v1"
)
$ErrorActionPreference = "Stop"

$email = Read-Host "Admin email"
$password = Read-Host "Password"
$login = Invoke-RestMethod "$Api/auth/login" -Method Post -ContentType "application/json" `
  -Body (@{ email = $email; password = $password } | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($login.data.accessToken)" }

$preview = Invoke-RestMethod "$Api/cash-counts/preview" -Headers $headers
$items = @($preview.data.items | ForEach-Object {
  @{
    currencyId   = $_.currencyId
    actualAmount = [Math]::Max([decimal]0, [decimal]$_.expectedAmount + $Amount)
  }
})

$body = @{ items = $items; approveImmediately = $true; notes = "TEST top-up" } | ConvertTo-Json -Depth 4
$count = Invoke-RestMethod "$Api/cash-counts" -Method Post -Headers $headers -ContentType "application/json" -Body $body

Write-Host "Done: $($count.data.referenceNo)"