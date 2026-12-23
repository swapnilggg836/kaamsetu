param(
  [switch]$Watch
)

if ($Watch) {
  node "$PSScriptRoot\check-otp.mjs" --watch
} else {
  node "$PSScriptRoot\check-otp.mjs"
}
