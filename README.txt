WASEEL - New Transfer screen update

This patch replaces the existing New Transfer screen and adds three focused UI components.
It uses the existing shared transfer schema, reference store, API endpoint, and useTransferPreview hook.

Apply from the repository root (D:\waseel-financial-system):
  Expand-Archive -Path "$env:USERPROFILE\Downloads\waseel-new-transfer-update.zip" -DestinationPath "D:\waseel-financial-system" -Force

Then from D:\waseel-financial-system\mobile run:
  yarn typecheck
  npx expo start --lan -c

Only the six listed files are included. No shared schema/API files are replaced.
