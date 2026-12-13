# Safe Exam Browser (optional, per examination)

SEB is **off by default** and independent of the security preset. Turn it on only for exams that need device-level lockdown.

## How the portal verifies SEB
The portal uses SEB's official mechanisms — never the user-agent alone:
- `X-SafeExamBrowser-ConfigKeyHash` = SHA-256(absolute request URL + **Config Key**)
- `X-SafeExamBrowser-RequestHash` = SHA-256(absolute request URL + **Browser Exam Key**)
- For in-page requests the SEB JavaScript API values (`SafeExamBrowser.security.configKey` / `browserExamKey`) are also accepted.

## Teacher steps
1. Create the assessment → Security & Proctoring → **Require Safe Exam Browser (SEB)**.
2. Publish once, then on the assessment page click **SEB config** to download a starter `.seb` file (start URL, URL filter to your portal, reload allowed, quit link).
3. Open it in **SEB Config Tool** (Windows) / SEB Preferences (macOS), adjust if needed (e.g. allow camera when webcam monitoring is on), save, and copy the **Config Key** (Exam pane). Optionally note the Browser Exam Key.
4. Edit the assessment → paste the key(s) → publish/save.
5. Share the `.seb` file with students.

## Student steps
1. Install SEB (Windows or macOS; iPad via SEB for iOS) from the official site.
2. Open the `.seb` file → SEB starts on the portal → sign in → the code is pre-filled → join.
3. The system check shows **Safe Exam Browser: Passed**. An ordinary browser is refused.

## Compatibility notes (to verify during the AITR trial)
- Monaco code editor, compiler, navigation, autosave: expected to work.
- Full-screen: SEB already runs in kiosk mode; set the test's Mandatory Full-Screen off if SEB blocks the Fullscreen API on your SEB version.
- Camera / microphone: allow media capture in the SEB config when webcam/noise detection is on.
- Live screen sharing: generally not available inside SEB — keep it off for SEB exams.
- Status: implemented against the official specification; **not yet validated with a real SEB client** in this build environment.
