# Claude Usage

A small macOS menu bar app that shows how much of your Claude plan you've used, styled like a native Control Center popover.

- **Menu bar ring:** fills up as your current 5-hour session is used, with the % next to it.
- **Click it:** a frosted-glass popover shows the current session (with a reset countdown), your weekly limits (All models, Opus, Sonnet) and extra usage if you have it on.
- **More than one Claude account?** Choose which one to watch in **⋯ → Account**.
- **Pin it:** turns the popover into a floating widget you can drag anywhere. It stays on top and remembers where you put it.
- Follows light/dark mode and refreshes every minute.

## Install (one line)

You need **macOS** and **[Node.js](https://nodejs.org)** (download the LTS version and run the installer).

Then open **Terminal** and paste:

```bash
curl -fsSL https://raw.githubusercontent.com/amialivewtf/claude-usage-widget/main/install.sh | bash
```

Look for the ring icon in your menu bar, click it, then click **Sign In…** and log in to claude.ai with the email code. Google sign-in doesn't work inside the app's window.

To start it again later (for example after a restart):

```bash
cd ~/.claude-usage-widget && npm start
```

Or turn on **⋯ → Open at Login** and it'll start by itself.

## Install manually

```bash
git clone https://github.com/amialivewtf/claude-usage-widget.git
cd claude-usage-widget
npm install
npm start
```

## Privacy

- You sign in to claude.ai yourself, in a separate browser session that belongs only to this app. Your login stays on your Mac.
- The app only talks to `claude.ai`, to read your organization and usage numbers. Nothing is sent anywhere else.
- **⋯ → Sign Out** clears the stored session.

## Good to know

- This is an unofficial hobby project, not affiliated with or endorsed by Anthropic.
- It reads usage from an undocumented claude.ai endpoint, so it may break if that changes.
- If the icon doesn't show up on a MacBook with a notch, it may be hidden behind the notch. Quit a few other menu bar apps to make room.

## Uninstall

Quit it from **⋯ → Quit Claude Usage**, then:

```bash
rm -rf ~/.claude-usage-widget ~/Library/LaunchAgents/com.claude-usage-widget.plist "$HOME/Library/Application Support/claude-usage-widget"
```
