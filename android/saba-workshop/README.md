# Saba workshop Android app

Package: `ir.saba.workshop` · version 1.0.0 (version code 1) · Android 7.0 or later.

- One Persian RTL app: **materials calculator** uses the authorized workshop's current formulas; **daily production report** uses the existing scoped report form. Both modes share the same session and preserve the report draft when switching.
- Requires internet and an active workshop account or an existing valid workshop-specific link. The APK includes no workshop data, capability keys, passwords, or admin APIs. A report is accepted only after the existing server returns a receipt.
- An authenticated system administrator downloads the verified APK from `/api/admin/saba-workshop-apk` in the Meditoos management menu. No public APK release or public CI artifact is produced.
- The private build workflow compiles and verifies the debug/release packages. On main only, signing requires the dedicated GitHub Actions secret `SABA_WORKSHOP_ANDROID_SIGNING`; its actual signer must match the pinned public certificate. The private download is replaced only after the signed APK passes verification and the 256 KiB store limit; missing configuration leaves the prior version untouched.
- Never commit or print signing material. Keep the owner-controlled signing backup secure and use the same release certificate for updates.
