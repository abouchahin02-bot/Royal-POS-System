---
name: Browser direct printing
description: Browser security limits raw printer access and determines the supported in-app transport choices.
---

Raw TCP sockets to a LAN printer are not available to browser JavaScript, and most port 9100 printers do not provide CORS or WebSocket access. Web Bluetooth requires a supported browser, a user-initiated pairing action, and printer-specific GATT UUIDs.

**Why:** A hosted web app cannot silently access arbitrary USB, Bluetooth, or LAN printer hardware; pretending otherwise creates a flow that works only on a narrow set of devices.

**How to apply:** Use Web Bluetooth for paired ESC/POS devices, a local server/native bridge for LAN TCP when it runs on the same network, and an in-page iframe print path for browser-controlled A4 output. Keep these transports explicit in the printer configuration.